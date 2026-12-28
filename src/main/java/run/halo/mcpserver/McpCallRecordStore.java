package run.halo.mcpserver;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

@Component
class McpCallRecordStore {

    private static final String INSERT_SQL = """
            INSERT INTO mcp_calls (
                started_at_ms, duration_ms, key_id, key_display_name, key_prefix, owner_name,
                tool_name, source_type, source_plugin, outcome, error_code, error_message,
                request_id, client_ip, user_agent, protocol_version,
                arguments_json, arguments_truncated, result_summary,
                response_preview, response_truncated, response_bytes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private final McpCallDatabase database;

    McpCallRecordStore(McpCallDatabase database) {
        this.database = database;
    }

    void initialize() {
        database.initialize();
    }

    boolean isInitialized() {
        return database.isInitialized();
    }

    void close() {
        database.close();
    }

    void insertBatch(List<McpCallRecordInsert> records) {
        if (records.isEmpty()) {
            return;
        }
        database.writeTransaction(connection -> {
            try (var statement = connection.prepareStatement(INSERT_SQL)) {
                for (var record : records) {
                    bindInsert(statement, record);
                    statement.addBatch();
                }
                statement.executeBatch();
            }
            return null;
        });
    }

    McpCallPageResult list(McpCallQuery query) {
        var filter = buildFilter(query);
        return database.read(connection -> {
            long total = count(connection, filter);
            var sql = """
                    SELECT
                        id, started_at_ms, duration_ms, key_id, key_display_name, key_prefix, owner_name,
                        tool_name, source_type, source_plugin, outcome, error_code, error_message,
                        client_ip, user_agent, result_summary,
                        arguments_json IS NOT NULL AS has_arguments,
                        response_preview IS NOT NULL AS has_response
                    FROM mcp_calls
                    """ + filter.clause() + " ORDER BY started_at_ms DESC, id DESC LIMIT ? OFFSET ?";
            var items = new ArrayList<McpCallSummary>(query.size());
            try (var statement = connection.prepareStatement(sql)) {
                int index = filter.bind(statement, 1);
                statement.setInt(index++, query.size());
                statement.setLong(index, (long) (query.page() - 1) * query.size());
                try (var rows = statement.executeQuery()) {
                    while (rows.next()) {
                        items.add(readSummary(rows));
                    }
                }
            }
            return new McpCallPageResult(items, total);
        });
    }

    Optional<McpCallDetail> findById(long id) {
        return database.read(connection -> {
            try (var statement = connection.prepareStatement("SELECT * FROM mcp_calls WHERE id = ?")) {
                statement.setLong(1, id);
                try (var rows = statement.executeQuery()) {
                    return rows.next() ? Optional.of(readDetail(rows)) : Optional.empty();
                }
            }
        });
    }

    int deleteOlderThan(Instant cutoff, int batchSize) {
        return database.writeTransaction(connection -> {
            try (var statement = connection.prepareStatement("""
                    DELETE FROM mcp_calls WHERE id IN (
                        SELECT id FROM mcp_calls
                        WHERE started_at_ms < ?
                        ORDER BY started_at_ms ASC, id ASC
                        LIMIT ?
                    )
                    """)) {
                statement.setLong(1, cutoff.toEpochMilli());
                statement.setInt(2, batchSize);
                return statement.executeUpdate();
            }
        });
    }

    void clearAll() {
        database.writeTransaction(connection -> {
            try (var statement = connection.createStatement()) {
                statement.executeUpdate("DELETE FROM mcp_calls");
            }
            return null;
        });
    }

    private static long count(Connection connection, SqlFilter filter) throws SQLException {
        try (var statement = connection.prepareStatement("SELECT COUNT(*) FROM mcp_calls" + filter.clause())) {
            filter.bind(statement, 1);
            try (var rows = statement.executeQuery()) {
                return rows.next() ? rows.getLong(1) : 0L;
            }
        }
    }

    private static void bindInsert(PreparedStatement statement, McpCallRecordInsert record) throws SQLException {
        int i = 1;
        statement.setLong(i++, record.startedAt().toEpochMilli());
        statement.setLong(i++, record.durationMillis());
        statement.setString(i++, record.keyId());
        statement.setString(i++, record.keyDisplayName());
        statement.setString(i++, record.keyPrefix());
        statement.setString(i++, record.ownerName());
        statement.setString(i++, record.toolName());
        statement.setString(i++, record.sourceType().name());
        setNullableString(statement, i++, record.sourcePlugin());
        statement.setString(i++, record.outcome().name());
        setNullableString(statement, i++, record.errorCode());
        setNullableString(statement, i++, record.errorMessage());
        setNullableString(statement, i++, record.requestId());
        setNullableString(statement, i++, record.clientIp());
        setNullableString(statement, i++, record.userAgent());
        setNullableString(statement, i++, record.protocolVersion());
        setNullableString(statement, i++, record.argumentsJson());
        statement.setInt(i++, record.argumentsTruncated() ? 1 : 0);
        setNullableString(statement, i++, record.resultSummary());
        setNullableString(statement, i++, record.responsePreview());
        statement.setInt(i++, record.responseTruncated() ? 1 : 0);
        if (record.responseBytes() == null) {
            statement.setNull(i, Types.INTEGER);
        } else {
            statement.setLong(i, record.responseBytes());
        }
    }

    private static McpCallSummary readSummary(ResultSet row) throws SQLException {
        return new McpCallSummary(
                row.getLong("id"),
                Instant.ofEpochMilli(row.getLong("started_at_ms")),
                row.getLong("duration_ms"),
                row.getString("key_id"),
                row.getString("key_display_name"),
                row.getString("key_prefix"),
                row.getString("owner_name"),
                row.getString("tool_name"),
                McpToolSourceType.valueOf(row.getString("source_type")),
                row.getString("source_plugin"),
                McpCallOutcome.valueOf(row.getString("outcome")),
                row.getString("error_code"),
                row.getString("error_message"),
                row.getString("client_ip"),
                row.getString("user_agent"),
                row.getString("result_summary"),
                row.getInt("has_arguments") != 0,
                row.getInt("has_response") != 0);
    }

    private static McpCallDetail readDetail(ResultSet row) throws SQLException {
        long responseBytesRaw = row.getLong("response_bytes");
        Long responseBytes = row.wasNull() ? null : responseBytesRaw;
        return new McpCallDetail(
                row.getLong("id"),
                Instant.ofEpochMilli(row.getLong("started_at_ms")),
                row.getLong("duration_ms"),
                row.getString("key_id"),
                row.getString("key_display_name"),
                row.getString("key_prefix"),
                row.getString("owner_name"),
                row.getString("tool_name"),
                McpToolSourceType.valueOf(row.getString("source_type")),
                row.getString("source_plugin"),
                McpCallOutcome.valueOf(row.getString("outcome")),
                row.getString("error_code"),
                row.getString("error_message"),
                row.getString("request_id"),
                row.getString("client_ip"),
                row.getString("user_agent"),
                row.getString("protocol_version"),
                row.getString("arguments_json"),
                row.getInt("arguments_truncated") != 0,
                row.getString("result_summary"),
                row.getString("response_preview"),
                row.getInt("response_truncated") != 0,
                responseBytes);
    }

    private static SqlFilter buildFilter(McpCallQuery query) {
        var clauses = new ArrayList<String>();
        var params = new ArrayList<Object>();
        if (StringUtils.hasText(query.keyId())) {
            clauses.add("key_id = ?");
            params.add(query.keyId());
        }
        if (StringUtils.hasText(query.toolName())) {
            clauses.add("tool_name = ?");
            params.add(query.toolName());
        }
        if (query.outcome() != null) {
            clauses.add("outcome = ?");
            params.add(query.outcome().name());
        }
        if (query.from() != null) {
            clauses.add("started_at_ms >= ?");
            params.add(query.from().toEpochMilli());
        }
        if (query.to() != null) {
            clauses.add("started_at_ms <= ?");
            params.add(query.to().toEpochMilli());
        }
        if (StringUtils.hasText(query.keyword())) {
            var pattern = "%" + escapeLike(query.keyword().trim()) + "%";
            clauses.add("""
                    (
                        LOWER(tool_name) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(key_display_name) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(key_prefix) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(owner_name) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(source_plugin, '')) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(error_code, '')) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(error_message, '')) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(client_ip, '')) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(user_agent, '')) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(request_id, '')) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(result_summary, '')) LIKE LOWER(?) ESCAPE '\\'
                        OR LOWER(COALESCE(arguments_json, '')) LIKE LOWER(?) ESCAPE '\\'
                    )
                    """);
            for (int count = 0; count < 12; count++) {
                params.add(pattern);
            }
        }
        if (clauses.isEmpty()) {
            return new SqlFilter("", List.of());
        }
        return new SqlFilter(" WHERE " + String.join(" AND ", clauses), params);
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static void setNullableString(PreparedStatement statement, int index, String value) throws SQLException {
        if (value == null) {
            statement.setNull(index, Types.VARCHAR);
        } else {
            statement.setString(index, value);
        }
    }

    record McpCallPageResult(List<McpCallSummary> items, long total) {}

    private record SqlFilter(String clause, List<Object> params) {
        int bind(PreparedStatement statement, int startIndex) throws SQLException {
            int index = startIndex;
            for (var param : params) {
                statement.setObject(index++, param);
            }
            return index;
        }
    }
}

record McpCallRecordInsert(
        Instant startedAt,
        long durationMillis,
        String keyId,
        String keyDisplayName,
        String keyPrefix,
        String ownerName,
        String toolName,
        McpToolSourceType sourceType,
        String sourcePlugin,
        McpCallOutcome outcome,
        String errorCode,
        String errorMessage,
        String requestId,
        String clientIp,
        String userAgent,
        String protocolVersion,
        String argumentsJson,
        boolean argumentsTruncated,
        String resultSummary,
        String responsePreview,
        boolean responseTruncated,
        Long responseBytes) {}
