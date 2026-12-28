package run.halo.mcpserver;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Driver;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.sqlite.JDBC;
import org.sqlite.SQLiteConnection;
import run.halo.app.plugin.PluginsRootGetter;

@Component
class McpCallDatabase implements AutoCloseable {

    static final int BUSY_TIMEOUT_MILLIS = 5_000;
    static final int WRITER_LOCK_TIMEOUT_MILLIS = 5_000;
    static final int MAX_CONCURRENT_READERS = 4;
    static final long WAL_SIZE_LIMIT_BYTES = 16L * 1024 * 1024;

    private static final Logger log = LoggerFactory.getLogger(McpCallDatabase.class);
    private static final AtomicInteger LIVE_DATABASES = new AtomicInteger();

    private final Path dbPath;
    private final String jdbcUrl;
    private final ReentrantLock writerLock = new ReentrantLock(true);
    private final Semaphore readerPermits = new Semaphore(MAX_CONCURRENT_READERS, true);
    private final Set<Connection> activeReaders = ConcurrentHashMap.newKeySet();
    private final Object readerLifecycle = new Object();
    private final ArrayDeque<Connection> idleReaders = new ArrayDeque<>();
    private final AtomicBoolean closed = new AtomicBoolean();
    private volatile boolean initialized;
    private Connection writerConnection;

    @Autowired
    McpCallDatabase(PluginsRootGetter pluginsRootGetter) {
        this(resolveDbPath(pluginsRootGetter));
    }

    McpCallDatabase(Path dbPath) {
        this.dbPath = dbPath.toAbsolutePath().normalize();
        this.jdbcUrl = "jdbc:sqlite:" + this.dbPath;
    }

    synchronized void initialize() {
        if (closed.get()) {
            throw new IllegalStateException("MCP call SQLite database is closed: " + dbPath);
        }
        if (initialized) {
            return;
        }
        Connection connection = null;
        try {
            Files.createDirectories(dbPath.getParent());
            ensureDriverRegistered();
            boolean newDatabase = validateExistingDatabase();
            connection = openConfiguredConnection();
            configureWal(connection);
            if (newDatabase) {
                McpCallSchema.initialize(connection);
            }
            this.writerConnection = connection;
            this.initialized = true;
            LIVE_DATABASES.incrementAndGet();
        } catch (Exception | LinkageError error) {
            closeQuietly(connection);
            if (LIVE_DATABASES.get() == 0) {
                deregisterPluginDrivers();
            }
            throw new IllegalStateException("Failed to initialize MCP call SQLite database at " + dbPath, error);
        }
    }

    Path dbPath() {
        return dbPath;
    }

    boolean isInitialized() {
        return initialized && !closed.get();
    }

    <T> T read(SqlWork<T> work) {
        requireOpen();
        boolean acquired = false;
        Connection connection = null;
        try {
            readerPermits.acquire();
            acquired = true;
            requireOpen();
            synchronized (readerLifecycle) {
                connection = idleReaders.pollFirst();
            }
            if (connection == null) {
                connection = openConfiguredConnection();
            }
            synchronized (readerLifecycle) {
                requireOpen();
                activeReaders.add(connection);
            }
            return inTransaction(connection, work);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for an MCP call SQLite reader", error);
        } catch (SQLException error) {
            throw new IllegalStateException("MCP call SQLite read failed", error);
        } finally {
            releaseReader(connection);
            if (acquired) {
                readerPermits.release();
            }
        }
    }

    <T> T writeTransaction(SqlWork<T> work) {
        requireOpen();
        boolean acquired = false;
        try {
            acquired = writerLock.tryLock(WRITER_LOCK_TIMEOUT_MILLIS, TimeUnit.MILLISECONDS);
            if (!acquired) {
                throw new IllegalStateException("Timed out waiting for the MCP call SQLite writer at " + dbPath);
            }
            requireOpen();
            return inTransaction(writerConnection, work);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for the MCP call SQLite writer", error);
        } catch (SQLException error) {
            throw new IllegalStateException("MCP call SQLite write failed", error);
        } finally {
            if (acquired) {
                writerLock.unlock();
            }
        }
    }

    @Override
    public void close() {
        if (!closed.compareAndSet(false, true)) {
            return;
        }
        boolean wasInitialized = initialized;
        initialized = false;
        final List<Connection> readers;
        synchronized (readerLifecycle) {
            var connections = new ArrayList<>(activeReaders);
            connections.addAll(idleReaders);
            idleReaders.clear();
            readers = List.copyOf(connections);
        }
        readers.forEach(McpCallDatabase::interrupt);
        interrupt(writerConnection);
        readers.forEach(McpCallDatabase::closeQuietly);

        boolean acquiredReaders = false;
        try {
            acquiredReaders =
                    readerPermits.tryAcquire(MAX_CONCURRENT_READERS, BUSY_TIMEOUT_MILLIS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
        }
        if (!acquiredReaders) {
            log.warn("Timed out waiting for MCP call SQLite readers to finish while closing {}", dbPath);
        }
        writerLock.lock();
        try {
            closeQuietly(writerConnection);
            writerConnection = null;
        } finally {
            writerLock.unlock();
        }
        if (acquiredReaders) {
            readerPermits.release(MAX_CONCURRENT_READERS);
        }
        if (wasInitialized && LIVE_DATABASES.decrementAndGet() == 0) {
            deregisterPluginDrivers();
        }
    }

    private boolean validateExistingDatabase() throws IOException, SQLException {
        var files = List.of(
                dbPath,
                dbPath.resolveSibling(dbPath.getFileName() + "-wal"),
                dbPath.resolveSibling(dbPath.getFileName() + "-shm"));
        if (files.stream().allMatch(path -> Files.notExists(path, LinkOption.NOFOLLOW_LINKS))) {
            return true;
        }
        if (!Files.isRegularFile(dbPath, LinkOption.NOFOLLOW_LINKS) || Files.size(dbPath) == 0) {
            throw new IllegalStateException(
                    "MCP call SQLite sidecar files exist without a non-empty database at " + dbPath);
        }
        try (var connection = DriverManager.getConnection("jdbc:sqlite:" + dbPath.toUri() + "?mode=ro")) {
            McpCallSchema.validateRecognized(connection);
        }
        return false;
    }

    private Connection openConfiguredConnection() throws SQLException {
        var connection = DriverManager.getConnection(jdbcUrl);
        try (var statement = connection.createStatement()) {
            statement.execute("PRAGMA foreign_keys = ON");
            statement.execute("PRAGMA synchronous = NORMAL");
            statement.execute("PRAGMA busy_timeout = " + BUSY_TIMEOUT_MILLIS);
            statement.execute("PRAGMA wal_autocheckpoint = 1000");
            statement.execute("PRAGMA journal_size_limit = " + WAL_SIZE_LIMIT_BYTES);
        } catch (SQLException error) {
            closeQuietly(connection);
            throw error;
        }
        return connection;
    }

    private static void configureWal(Connection connection) throws SQLException {
        try (var statement = connection.createStatement();
                var result = statement.executeQuery("PRAGMA journal_mode = WAL")) {
            if (!result.next() || !"wal".equalsIgnoreCase(result.getString(1))) {
                throw new SQLException("SQLite did not enter WAL journal mode");
            }
        }
    }

    private static <T> T inTransaction(Connection connection, SqlWork<T> work) throws SQLException {
        boolean previousAutoCommit = connection.getAutoCommit();
        connection.setAutoCommit(false);
        try {
            T result = work.apply(connection);
            connection.commit();
            return result;
        } catch (SQLException | RuntimeException | Error error) {
            try {
                connection.rollback();
            } catch (SQLException rollbackError) {
                error.addSuppressed(rollbackError);
            }
            throw error;
        } finally {
            try {
                connection.setAutoCommit(previousAutoCommit);
            } catch (SQLException error) {
                log.warn("Failed to restore auto-commit on MCP call SQLite connection", error);
            }
        }
    }

    private void releaseReader(Connection connection) {
        if (connection == null) {
            return;
        }
        synchronized (readerLifecycle) {
            activeReaders.remove(connection);
            try {
                if (initialized && !closed.get() && !connection.isClosed() && connection.getAutoCommit()) {
                    idleReaders.addLast(connection);
                    return;
                }
            } catch (SQLException ignored) {
                // Do not reuse a broken connection.
            }
        }
        closeQuietly(connection);
    }

    private void requireOpen() {
        if (!initialized || closed.get()) {
            throw new IllegalStateException("MCP call SQLite database is not available: " + dbPath);
        }
    }

    private static Path resolveDbPath(PluginsRootGetter pluginsRootGetter) {
        return pluginsRootGetter
                .get()
                .toAbsolutePath()
                .normalize()
                .resolve("mcp-server")
                .resolve("mcp-server.sqlite");
    }

    private static synchronized void ensureDriverRegistered() throws SQLException {
        try {
            DriverManager.getDriver("jdbc:sqlite::memory:");
        } catch (SQLException ignored) {
            DriverManager.registerDriver(new JDBC());
        }
    }

    private static void deregisterPluginDrivers() {
        var pluginClassLoader = McpCallDatabase.class.getClassLoader();
        Enumeration<Driver> drivers = DriverManager.getDrivers();
        while (drivers.hasMoreElements()) {
            var driver = drivers.nextElement();
            if (driver.getClass().getClassLoader() != pluginClassLoader) {
                continue;
            }
            try {
                DriverManager.deregisterDriver(driver);
            } catch (SQLException error) {
                log.warn(
                        "Failed to deregister JDBC driver {}", driver.getClass().getName(), error);
            }
        }
    }

    private static void interrupt(Connection connection) {
        if (connection instanceof SQLiteConnection sqlite) {
            try {
                sqlite.getDatabase().interrupt();
            } catch (SQLException error) {
                log.debug("Failed to interrupt SQLite connection during shutdown", error);
            }
        }
    }

    private static void closeQuietly(Connection connection) {
        if (connection == null) {
            return;
        }
        try {
            connection.close();
        } catch (SQLException ignored) {
            // Best effort during shutdown.
        }
    }

    @FunctionalInterface
    interface SqlWork<T> {
        T apply(Connection connection) throws SQLException;
    }
}
