package run.halo.mcpserver;

import static org.assertj.core.api.Assertions.assertThat;

import io.modelcontextprotocol.spec.McpSchema;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import reactor.core.publisher.Mono;

class McpRecentCallHistoryTest {

    private static final Instant STARTED_AT = Instant.parse("2026-08-21T08:00:00Z");

    @TempDir
    Path tempDir;

    Path dbPath;
    AtomicLong nanoTime;
    AtomicReference<Instant> currentInstant;
    McpRecentCallHistory history;
    McpKeyAuthenticationToken authentication;

    @BeforeEach
    void setUp() {
        dbPath = tempDir.resolve("mcp-server/mcp-server.sqlite");
        nanoTime = new AtomicLong();
        currentInstant = new AtomicReference<>(STARTED_AT);
        history = openHistory();
        authentication = new McpKeyAuthenticationToken(
                "key-1",
                "Automation",
                "hmcp_key",
                "admin",
                Set.of("halo_get_post", "demo__private", "demo__broken", "demo__slow", "demo__read"));
    }

    @AfterEach
    void tearDown() {
        if (history != null) {
            history.shutdown();
        }
    }

    private McpRecentCallHistory openHistory() {
        Clock clock = new Clock() {
            @Override
            public java.time.ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return currentInstant.get();
            }
        };
        return McpRecentCallHistory.forTest(dbPath, clock, nanoTime::get);
    }

    @Test
    void persistsCallDetailsWithTruncationAndSurvivesRestart() {
        nanoTime.set(1_000_000);
        var args = new LinkedHashMap<String, Object>();
        args.put("name", "post-hello-world");
        args.put("apiToken", "super-secret-token");
        args.put("contentBase64", "A".repeat(2_500));

        history.observe(authentication, "halo_get_post", 42, args, () -> {
                    nanoTime.set(13_000_000);
                    return Mono.just(McpSchema.JSONRPCResponse.result(
                            42,
                            McpSchema.CallToolResult.builder()
                                    .addTextContent("{\"name\":\"post-hello-world\"}")
                                    .addTextContent("Loaded post post-hello-world")
                                    .structuredContent(Map.of(
                                            "name", "post-hello-world",
                                            "accessSecret", "must-stay-visible"))
                                    .build()));
                })
                .contextWrite(McpRequestContext.withContext(
                        new McpRequestContext("203.0.113.10", "Claude-Code/2.0", "2025-11-25")))
                .block();

        history.shutdown();
        history = openHistory();

        var page = history.list(new McpCallQuery(1, 20, null, null, null, null, null, null))
                .block();

        assertThat(page).isNotNull();
        assertThat(page.storageHealthy()).isTrue();
        assertThat(page.retentionDays()).isEqualTo(McpRecentCallHistory.RETENTION_DAYS);
        assertThat(page.total()).isEqualTo(1);
        var summary = page.items().getFirst();
        assertThat(summary)
                .extracting(
                        McpCallSummary::startedAt,
                        McpCallSummary::durationMillis,
                        McpCallSummary::keyDisplayName,
                        McpCallSummary::keyPrefix,
                        McpCallSummary::toolName,
                        McpCallSummary::sourceType,
                        McpCallSummary::sourcePlugin,
                        McpCallSummary::outcome,
                        McpCallSummary::errorCode,
                        McpCallSummary::clientIp,
                        McpCallSummary::userAgent,
                        McpCallSummary::resultSummary,
                        McpCallSummary::hasArguments,
                        McpCallSummary::hasResponse)
                .containsExactly(
                        STARTED_AT,
                        12L,
                        "Automation",
                        "hmcp_key",
                        "halo_get_post",
                        McpToolSourceType.BUILT_IN,
                        "mcp-server",
                        McpCallOutcome.SUCCESS,
                        null,
                        "203.0.113.10",
                        "Claude-Code/2.0",
                        "Loaded post post-hello-world",
                        true,
                        true);

        var detail = history.get(summary.id()).block();
        assertThat(detail).isNotNull();
        assertThat(detail.requestId()).isEqualTo("42");
        assertThat(detail.protocolVersion()).isEqualTo("2025-11-25");
        assertThat(detail.argumentsJson())
                .contains("post-hello-world")
                .contains("super-secret-token")
                .contains("[truncated, total 2500 chars]");
        assertThat(detail.argumentsTruncated()).isTrue();
        assertThat(detail.responsePreview()).contains("post-hello-world").contains("must-stay-visible");
        assertThat(detail.responseBytes()).isGreaterThan(0L);
    }

    @Test
    void classifiesToolProtocolInternalAndCancelledResultsWithErrorMessages() {
        var toolError = McpSchema.CallToolResult.builder()
                .isError(true)
                .structuredContent(
                        Map.of("error", Map.of("code", "FORBIDDEN", "message", "Key cannot call demo__private")))
                .build();
        history.observe(
                        authentication,
                        "demo__private",
                        1,
                        Map.of("target", "x"),
                        () -> Mono.just(McpSchema.JSONRPCResponse.result(1, toolError)))
                .block();
        history.observe(
                        authentication,
                        "",
                        2,
                        null,
                        () -> Mono.just(McpSchema.JSONRPCResponse.error(
                                2, new McpSchema.JSONRPCResponse.JSONRPCError(-32602, "Invalid params"))))
                .block();
        history.observe(authentication, "demo__broken", 3, null, () -> Mono.error(new IllegalStateException("boom")))
                .onErrorResume(error -> Mono.empty())
                .block();
        var cancelled = history.observe(authentication, "demo__slow", 4, null, Mono::never)
                .subscribe();
        cancelled.dispose();
        history.flush();

        var calls = history.list(new McpCallQuery(1, 20, null, null, null, null, null, null))
                .block()
                .items();

        assertThat(calls)
                .extracting(McpCallSummary::outcome, McpCallSummary::errorCode, McpCallSummary::errorMessage)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(
                                McpCallOutcome.CANCELLED, null, "Request cancelled before completion"),
                        org.assertj.core.groups.Tuple.tuple(
                                McpCallOutcome.INTERNAL_ERROR, "INTERNAL", "IllegalStateException: boom"),
                        org.assertj.core.groups.Tuple.tuple(McpCallOutcome.PROTOCOL_ERROR, "-32602", "Invalid params"),
                        org.assertj.core.groups.Tuple.tuple(
                                McpCallOutcome.TOOL_ERROR, "FORBIDDEN", "Key cannot call demo__private"));
    }

    @Test
    void sanitizesMalformedToolNamesAndErrorCodesWhilePreservingValidUnauthorizedNames() {
        var toolError = McpSchema.CallToolResult.builder()
                .isError(true)
                .structuredContent(Map.of("error", Map.of("code", "invalid error code with spaces")))
                .build();
        history.observe(
                        authentication,
                        "halo_delete_post",
                        1,
                        null,
                        () -> Mono.just(McpSchema.JSONRPCResponse.result(1, toolError)))
                .block();
        history.observe(
                        authentication,
                        "a".repeat(129),
                        2,
                        null,
                        () -> Mono.just(McpSchema.JSONRPCResponse.result(2, Map.of())))
                .block();
        history.observe(
                        authentication,
                        "bad tool name!",
                        3,
                        null,
                        () -> Mono.just(McpSchema.JSONRPCResponse.result(3, Map.of())))
                .block();
        history.flush();

        var calls = history.list(new McpCallQuery(1, 20, null, null, null, null, null, null))
                .block()
                .items();

        assertThat(calls)
                .extracting(
                        McpCallSummary::toolName,
                        McpCallSummary::sourceType,
                        McpCallSummary::sourcePlugin,
                        McpCallSummary::errorCode)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("<invalid>", McpToolSourceType.UNKNOWN, null, null),
                        org.assertj.core.groups.Tuple.tuple("<invalid>", McpToolSourceType.UNKNOWN, null, null),
                        org.assertj.core.groups.Tuple.tuple(
                                "halo_delete_post", McpToolSourceType.BUILT_IN, "mcp-server", null));
    }

    @Test
    void supportsKeywordTimeRangePaginationRetentionAndClear() {
        for (int index = 0; index < 15; index++) {
            final int requestId = index;
            currentInstant.set(STARTED_AT.plus(Duration.ofDays(index)));
            var toolName = index % 2 == 0 ? "halo_get_post" : "demo__read";
            var argSlug = "post-" + index;
            history.observe(
                            authentication,
                            toolName,
                            requestId,
                            Map.of("slug", argSlug),
                            () -> Mono.just(McpSchema.JSONRPCResponse.result(
                                    requestId,
                                    McpSchema.CallToolResult.builder()
                                            .structuredContent(Map.of("slug", argSlug))
                                            .build())))
                    .block();
        }
        history.flush();

        var keywordMatches = history.list(new McpCallQuery(1, 20, null, null, null, "post-12", null, null))
                .block();
        assertThat(keywordMatches.total()).isEqualTo(1);
        assertThat(keywordMatches.items().getFirst().toolName()).isEqualTo("halo_get_post");

        var rangeMatches = history.list(new McpCallQuery(
                        1,
                        20,
                        null,
                        null,
                        null,
                        null,
                        STARTED_AT.plus(Duration.ofDays(10)),
                        STARTED_AT.plus(Duration.ofDays(12))))
                .block();
        assertThat(rangeMatches.total()).isEqualTo(3);

        var paged = history.list(new McpCallQuery(2, 3, null, "demo__read", McpCallOutcome.SUCCESS, null, null, null))
                .block();
        assertThat(paged.total()).isEqualTo(7);
        assertThat(paged.totalPages()).isEqualTo(3);
        assertThat(paged.hasNext()).isTrue();
        assertThat(paged.items()).hasSize(3).allMatch(item -> item.toolName().equals("demo__read"));

        // Advance clock so the oldest 5 records fall past the 90-day retention window.
        currentInstant.set(STARTED_AT.plus(Duration.ofDays(McpRecentCallHistory.RETENTION_DAYS + 5)));
        int deleted = history.runRetentionCleanup();
        assertThat(deleted).isEqualTo(5);
        assertThat(history.list(new McpCallQuery(1, 20, null, null, null, null, null, null))
                        .block()
                        .total())
                .isEqualTo(10);

        history.clear().block();
        assertThat(history.list(new McpCallQuery(1, 20, null, null, null, null, null, null))
                        .block()
                        .total())
                .isZero();
    }

    @Test
    void degradesGracefullyWhenSqliteInitializationFails() throws Exception {
        var blockingFile = tempDir.resolve("not-a-directory");
        Files.writeString(blockingFile, "file");
        var brokenDbPath = blockingFile.resolve("mcp-server.sqlite");
        var degraded = McpRecentCallHistory.forTest(brokenDbPath);
        try {
            assertThat(degraded.isAvailable()).isFalse();
            var page = degraded.list(new McpCallQuery(1, 20, null, null, null, null, null, null))
                    .block();
            assertThat(page.storageHealthy()).isFalse();
            assertThat(page.storageError()).isNotBlank();
            assertThat(page.items()).isEmpty();

            // Tool invocation still succeeds even though persistence is unavailable.
            var response = degraded.observe(
                            authentication,
                            "halo_get_post",
                            1,
                            Map.of(),
                            () -> Mono.just(McpSchema.JSONRPCResponse.result(1, Map.of("ok", true))))
                    .block();
            assertThat(response).isNotNull();
            assertThat(degraded.get(1L).block()).isNull();
        } finally {
            degraded.shutdown();
        }
    }

    @Test
    void degradesReadsAtRuntimeAndRecoversWhenStorageReturns() {
        var database = new McpCallDatabase(tempDir.resolve("runtime-read/mcp-server.sqlite"));
        var store = new FailingStore(database);
        var localHistory = new McpRecentCallHistory(store, Clock.systemUTC(), System::nanoTime);
        var query = new McpCallQuery(1, 20, null, null, null, null, null, null);
        try {
            localHistory.initialize();
            recordSuccessfulCall(localHistory, 1);
            localHistory.flush();

            store.failReads = true;
            var degraded = localHistory.list(query).block();
            assertThat(degraded).isNotNull();
            assertThat(degraded.storageHealthy()).isFalse();
            assertThat(degraded.storageError()).contains("读取调用记录失败");
            assertThat(degraded.items()).isEmpty();
            assertThat(degraded.total()).isZero();

            store.failReads = false;
            var recovered = localHistory.list(query).block();
            assertThat(recovered).isNotNull();
            assertThat(recovered.storageHealthy()).isTrue();
            assertThat(recovered.storageError()).isNull();
            assertThat(recovered.total()).isEqualTo(1);
        } finally {
            localHistory.shutdown();
        }
    }

    @Test
    void retainsFailedWritesAndReportsDegradedStorageUntilRecovery() {
        var database = new McpCallDatabase(tempDir.resolve("runtime-write/mcp-server.sqlite"));
        var store = new FailingStore(database);
        var localHistory = new McpRecentCallHistory(store, Clock.systemUTC(), System::nanoTime);
        var query = new McpCallQuery(1, 20, null, null, null, null, null, null);
        try {
            localHistory.initialize();
            recordSuccessfulCall(localHistory, 1);
            localHistory.flush();

            store.failWrites = true;
            recordSuccessfulCall(localHistory, 2);
            localHistory.flush();

            var degraded = localHistory.list(query).block();
            assertThat(degraded).isNotNull();
            assertThat(degraded.storageHealthy()).isFalse();
            assertThat(degraded.storageError()).contains("保存调用记录失败");
            assertThat(degraded.total()).isEqualTo(1);

            store.failWrites = false;
            recordSuccessfulCall(localHistory, 3);
            localHistory.flush();

            var recovered = localHistory.list(query).block();
            assertThat(recovered).isNotNull();
            assertThat(recovered.storageHealthy()).isTrue();
            assertThat(recovered.storageError()).isNull();
            assertThat(recovered.total()).isEqualTo(3);
        } finally {
            localHistory.shutdown();
        }
    }

    @Test
    void runsRetentionCleanupImmediatelyAfterInitialization() throws Exception {
        var cleanupStarted = new CountDownLatch(1);
        var database = new McpCallDatabase(tempDir.resolve("retention-startup/mcp-server.sqlite"));
        var store = new McpCallRecordStore(database) {
            @Override
            int deleteOlderThan(Instant cutoff, int batchSize) {
                cleanupStarted.countDown();
                return super.deleteOlderThan(cutoff, batchSize);
            }
        };
        var localHistory = new McpRecentCallHistory(store, Clock.systemUTC(), System::nanoTime);
        try {
            localHistory.initialize();
            assertThat(cleanupStarted.await(2, TimeUnit.SECONDS)).isTrue();
        } finally {
            localHistory.shutdown();
        }
    }

    private void recordSuccessfulCall(McpRecentCallHistory target, long requestId) {
        var response = target.observe(
                        authentication,
                        "halo_get_post",
                        requestId,
                        Map.of("name", "hello"),
                        () -> Mono.just(McpSchema.JSONRPCResponse.result(
                                requestId,
                                McpSchema.CallToolResult.builder()
                                        .addTextContent("ok")
                                        .build())))
                .block();
        assertThat(response).isNotNull();
    }

    static class FailingStore extends McpCallRecordStore {
        volatile boolean failReads;
        volatile boolean failWrites;

        FailingStore(McpCallDatabase database) {
            super(database);
        }

        @Override
        void insertBatch(List<McpCallRecordInsert> records) {
            if (failWrites) {
                throw new IllegalStateException("simulated disk I/O error");
            }
            super.insertBatch(records);
        }

        @Override
        McpCallPageResult list(McpCallQuery query) {
            if (failReads) {
                throw new IllegalStateException("simulated disk I/O error");
            }
            return super.list(query);
        }
    }
}
