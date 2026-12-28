package run.halo.mcpserver;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class McpCallDatabaseTest {

    @TempDir
    Path tempDir;

    @Test
    void initializesWalDatabaseAndValidatesOnReopen() throws Exception {
        var dbPath = tempDir.resolve("mcp-server/mcp-server.sqlite");
        try (var database = new McpCallDatabase(dbPath)) {
            database.initialize();
            assertThat(database.isInitialized()).isTrue();
            var journalMode = database.read(connection -> {
                try (var statement = connection.createStatement();
                        var rows = statement.executeQuery("PRAGMA journal_mode")) {
                    return rows.next() ? rows.getString(1) : null;
                }
            });
            assertThat(journalMode).isEqualToIgnoringCase("wal");
            var userVersion = database.read(connection -> {
                try (var statement = connection.createStatement();
                        var rows = statement.executeQuery("PRAGMA user_version")) {
                    return rows.next() ? rows.getInt(1) : 0;
                }
            });
            assertThat(userVersion).isEqualTo(McpCallSchema.CURRENT_VERSION);
        }

        assertThat(Files.isRegularFile(dbPath)).isTrue();
        try (var reopened = new McpCallDatabase(dbPath)) {
            reopened.initialize();
            assertThat(reopened.isInitialized()).isTrue();
        }
    }

    @Test
    void rejectsOrphanWalSidecarWithoutDatabaseFile() throws Exception {
        var dbPath = tempDir.resolve("mcp-server/mcp-server.sqlite");
        Files.createDirectories(dbPath.getParent());
        Files.writeString(dbPath.resolveSibling("mcp-server.sqlite-wal"), "orphan wal bytes");

        try (var database = new McpCallDatabase(dbPath)) {
            assertThatThrownBy(database::initialize)
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("Failed to initialize MCP call SQLite database");
        }
    }

    @Test
    void rejectsUnsupportedSchemaVersion() {
        var dbPath = tempDir.resolve("mcp-server/mcp-server.sqlite");
        try (var database = new McpCallDatabase(dbPath)) {
            database.initialize();
            database.writeTransaction(connection -> {
                try (var statement = connection.createStatement()) {
                    statement.execute("PRAGMA user_version = 99");
                }
                return null;
            });
        }

        try (var database = new McpCallDatabase(dbPath)) {
            assertThatThrownBy(database::initialize)
                    .isInstanceOf(IllegalStateException.class)
                    .hasRootCauseMessage("Unsupported MCP call log schema user_version: 99");
        }
    }
}
