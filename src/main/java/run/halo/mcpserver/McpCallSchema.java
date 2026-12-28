package run.halo.mcpserver;

import java.sql.Connection;
import java.sql.SQLException;

final class McpCallSchema {

    static final int CURRENT_VERSION = 1;
    static final String SCHEMA_VERSION_KEY = "schema_version";

    private McpCallSchema() {}

    static void initialize(Connection connection) throws SQLException {
        boolean previousAutoCommit = connection.getAutoCommit();
        connection.setAutoCommit(false);
        try (var statement = connection.createStatement()) {
            statement.execute("""
                    CREATE TABLE mcp_call_meta (
                        key TEXT PRIMARY KEY,
                        value TEXT NOT NULL
                    ) STRICT
                    """);
            statement.execute("""
                    CREATE TABLE mcp_calls (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        started_at_ms INTEGER NOT NULL,
                        duration_ms INTEGER NOT NULL,
                        key_id TEXT NOT NULL,
                        key_display_name TEXT NOT NULL,
                        key_prefix TEXT NOT NULL,
                        owner_name TEXT NOT NULL,
                        tool_name TEXT NOT NULL,
                        source_type TEXT NOT NULL,
                        source_plugin TEXT,
                        outcome TEXT NOT NULL,
                        error_code TEXT,
                        error_message TEXT,
                        request_id TEXT,
                        client_ip TEXT,
                        user_agent TEXT,
                        protocol_version TEXT,
                        arguments_json TEXT,
                        arguments_truncated INTEGER NOT NULL DEFAULT 0,
                        result_summary TEXT,
                        response_preview TEXT,
                        response_truncated INTEGER NOT NULL DEFAULT 0,
                        response_bytes INTEGER
                    ) STRICT
                    """);
            statement.execute("CREATE INDEX idx_mcp_calls_started ON mcp_calls(started_at_ms DESC, id DESC)");
            statement.execute(
                    "CREATE INDEX idx_mcp_calls_key_started ON mcp_calls(key_id, started_at_ms DESC, id DESC)");
            statement.execute(
                    "CREATE INDEX idx_mcp_calls_tool_started ON mcp_calls(tool_name, started_at_ms DESC, id DESC)");
            statement.execute(
                    "CREATE INDEX idx_mcp_calls_outcome_started ON mcp_calls(outcome, started_at_ms DESC, id DESC)");
            statement.execute("""
                    CREATE INDEX idx_mcp_calls_key_outcome_started
                    ON mcp_calls(key_id, outcome, started_at_ms DESC, id DESC)
                    """);
            statement.execute("""
                    CREATE INDEX idx_mcp_calls_tool_outcome_started
                    ON mcp_calls(tool_name, outcome, started_at_ms DESC, id DESC)
                    """);
            statement.execute("PRAGMA user_version = " + CURRENT_VERSION);
            try (var meta = connection.prepareStatement("INSERT INTO mcp_call_meta(key, value) VALUES (?, ?)")) {
                meta.setString(1, SCHEMA_VERSION_KEY);
                meta.setString(2, Integer.toString(CURRENT_VERSION));
                meta.executeUpdate();
            }
            connection.commit();
        } catch (SQLException | RuntimeException | Error error) {
            try {
                connection.rollback();
            } catch (SQLException rollbackError) {
                error.addSuppressed(rollbackError);
            }
            throw error;
        } finally {
            connection.setAutoCommit(previousAutoCommit);
        }
    }

    static void validateRecognized(Connection connection) throws SQLException {
        int userVersion;
        try (var statement = connection.createStatement();
                var rows = statement.executeQuery("PRAGMA user_version")) {
            userVersion = rows.next() ? rows.getInt(1) : 0;
        }
        if (userVersion != CURRENT_VERSION) {
            throw new SQLException("Unsupported MCP call log schema user_version: " + userVersion);
        }
        try (var statement = connection.prepareStatement("SELECT value FROM mcp_call_meta WHERE key = ?")) {
            statement.setString(1, SCHEMA_VERSION_KEY);
            try (var rows = statement.executeQuery()) {
                if (!rows.next() || !Integer.toString(CURRENT_VERSION).equals(rows.getString(1))) {
                    throw new SQLException("Missing or unsupported MCP call log schema_version metadata");
                }
            }
        }
        try (var statement = connection.createStatement();
                var rows = statement.executeQuery("PRAGMA quick_check")) {
            if (!rows.next() || !"ok".equalsIgnoreCase(rows.getString(1)) || rows.next()) {
                throw new SQLException("SQLite quick_check failed for MCP call log database");
            }
        }
    }
}
