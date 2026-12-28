package run.halo.mcpserver;

import io.modelcontextprotocol.spec.McpSchema;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.LongSupplier;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Scheduler;
import reactor.core.scheduler.Schedulers;

@Component
class McpRecentCallHistory {

    static final int RETENTION_DAYS = 90;
    static final int WRITE_QUEUE_CAPACITY = 4_096;
    static final int WRITE_BATCH_SIZE = 128;
    static final int CLEANUP_BATCH_SIZE = 1_000;
    private static final int MAX_CLEANUP_BATCHES_PER_RUN = 100;
    private static final Duration SHUTDOWN_TIMEOUT = Duration.ofSeconds(5);

    private static final Logger log = LoggerFactory.getLogger(McpRecentCallHistory.class);
    private static final Pattern TOOL_NAME_PATTERN = Pattern.compile("[A-Za-z0-9_-]{1,128}");
    private static final Pattern ERROR_CODE_PATTERN = Pattern.compile("(?:[A-Z][A-Z0-9_]{0,63}|-?[0-9]{1,10})");

    private final McpCallRecordStore store;
    private final Clock clock;
    private final LongSupplier nanoTime;
    private final ArrayBlockingQueue<McpCallRecordInsert> pendingWrites =
            new ArrayBlockingQueue<>(WRITE_QUEUE_CAPACITY);
    private final List<McpCallRecordInsert> retryBatch = new ArrayList<>(WRITE_BATCH_SIZE);
    private final AtomicBoolean draining = new AtomicBoolean();
    private final AtomicBoolean closing = new AtomicBoolean();
    private final AtomicLong droppedRecords = new AtomicLong();
    private final AtomicReference<String> storageError = new AtomicReference<>();
    private final ExecutorService writerExecutor;
    private final ScheduledExecutorService maintenanceExecutor;
    private final Scheduler readerScheduler;
    private volatile boolean available;
    private volatile boolean accepting;

    @Autowired
    McpRecentCallHistory(McpCallRecordStore store) {
        this(store, Clock.systemUTC(), System::nanoTime);
    }

    McpRecentCallHistory(McpCallRecordStore store, Clock clock, LongSupplier nanoTime) {
        this.store = store;
        this.clock = clock;
        this.nanoTime = nanoTime;
        this.writerExecutor = Executors.newSingleThreadExecutor(threadFactory("mcp-call-writer-"));
        this.maintenanceExecutor = Executors.newSingleThreadScheduledExecutor(threadFactory("mcp-call-maintenance-"));
        this.readerScheduler = Schedulers.newBoundedElastic(2, 128, "mcp-call-reader");
    }

    static McpRecentCallHistory forTest(Path dbPath, Clock clock, LongSupplier nanoTime) {
        var database = new McpCallDatabase(dbPath);
        var store = new McpCallRecordStore(database);
        var history = new McpRecentCallHistory(store, clock, nanoTime);
        history.initialize();
        return history;
    }

    static McpRecentCallHistory forTest(Path dbPath) {
        return forTest(dbPath, Clock.systemUTC(), System::nanoTime);
    }

    @PostConstruct
    void initialize() {
        if (closing.get() || available) {
            return;
        }
        try {
            store.initialize();
            storageError.set(null);
            available = true;
            accepting = true;
            maintenanceExecutor.scheduleWithFixedDelay(this::runRetentionCleanupSafely, 0, 24, TimeUnit.HOURS);
        } catch (RuntimeException | LinkageError error) {
            available = false;
            accepting = false;
            var message = safeMessage(error);
            storageError.set(message);
            log.error("MCP call history SQLite storage is unavailable ({})", message, error);
        }
    }

    Mono<McpSchema.JSONRPCResponse> observe(
            McpKeyAuthenticationToken authentication,
            String toolName,
            Object requestId,
            Map<String, Object> arguments,
            Supplier<Mono<McpSchema.JSONRPCResponse>> action) {
        return Mono.deferContextual(contextView -> {
            var requestContext = McpRequestContext.fromContextView(contextView);
            var startedAt = clock.instant();
            var startedNanos = nanoTime.getAsLong();
            var recorded = new AtomicBoolean();
            return Mono.defer(action)
                    .doOnSuccess(response -> recordOnce(
                            recorded,
                            authentication,
                            toolName,
                            requestId,
                            arguments,
                            requestContext,
                            startedAt,
                            startedNanos,
                            response == null
                                    ? new CallResult(
                                            McpCallOutcome.INTERNAL_ERROR,
                                            "INTERNAL",
                                            "MCP handler returned no response")
                                    : result(response),
                            McpCallPayloadCapture.captureResponse(response)))
                    .doOnError(error -> recordOnce(
                            recorded,
                            authentication,
                            toolName,
                            requestId,
                            arguments,
                            requestContext,
                            startedAt,
                            startedNanos,
                            new CallResult(
                                    McpCallOutcome.INTERNAL_ERROR,
                                    "INTERNAL",
                                    McpCallPayloadCapture.extractErrorMessage(error)),
                            new McpCallPayloadCapture.ResponseCapture(null, null, false, null)))
                    .doOnCancel(() -> recordOnce(
                            recorded,
                            authentication,
                            toolName,
                            requestId,
                            arguments,
                            requestContext,
                            startedAt,
                            startedNanos,
                            new CallResult(McpCallOutcome.CANCELLED, null, "Request cancelled before completion"),
                            new McpCallPayloadCapture.ResponseCapture(null, null, false, null)));
        });
    }

    Mono<McpCallPage> list(McpCallQuery query) {
        if (!available) {
            return Mono.just(new McpCallPage(
                    List.of(), query.page(), query.size(), 0L, 0, false, RETENTION_DAYS, false, storageError.get()));
        }
        return Mono.fromCallable(() -> {
                    try {
                        var result = store.list(query);
                        var total = result.total();
                        var totalPages = total == 0
                                ? 0
                                : (int) Math.min(Integer.MAX_VALUE, (total + query.size() - 1) / query.size());
                        var error = storageError.get();
                        return new McpCallPage(
                                result.items(),
                                query.page(),
                                query.size(),
                                total,
                                totalPages,
                                query.page() < totalPages,
                                RETENTION_DAYS,
                                error == null,
                                error);
                    } catch (RuntimeException error) {
                        log.warn("Failed to read MCP call records", error);
                        return new McpCallPage(
                                List.of(),
                                query.page(),
                                query.size(),
                                0L,
                                0,
                                false,
                                RETENTION_DAYS,
                                false,
                                storageFailureMessage("读取调用记录失败", error));
                    }
                })
                .subscribeOn(readerScheduler);
    }

    Mono<McpCallDetail> get(long id) {
        if (!available) {
            return Mono.empty();
        }
        return Mono.fromCallable(() -> store.findById(id))
                .onErrorMap(RuntimeException.class, error -> {
                    log.warn("Failed to read MCP call detail {}", id, error);
                    return new IllegalStateException(storageFailureMessage("读取调用记录失败", error), error);
                })
                .subscribeOn(readerScheduler)
                .flatMap(Mono::justOrEmpty);
    }

    Mono<Void> clear() {
        if (!available) {
            return Mono.empty();
        }
        return Mono.<Void>create(sink -> {
                    pendingWrites.clear();
                    try {
                        writerExecutor.execute(() -> {
                            try {
                                pendingWrites.clear();
                                retryBatch.clear();
                                store.clearAll();
                                storageError.set(null);
                                sink.success();
                            } catch (RuntimeException error) {
                                log.warn("Failed to clear MCP call records", error);
                                sink.error(error);
                            }
                        });
                    } catch (RuntimeException error) {
                        sink.error(error);
                    }
                })
                .subscribeOn(readerScheduler);
    }

    int runRetentionCleanup() {
        if (!available) {
            return 0;
        }
        var cutoff = clock.instant().minus(Duration.ofDays(RETENTION_DAYS));
        var latch = new CountDownLatch(1);
        var deletedTotal = new AtomicLong();
        writerExecutor.execute(() -> {
            try {
                for (int batch = 0; batch < MAX_CLEANUP_BATCHES_PER_RUN && available && !closing.get(); batch++) {
                    int deleted = store.deleteOlderThan(cutoff, CLEANUP_BATCH_SIZE);
                    deletedTotal.addAndGet(deleted);
                    if (deleted < CLEANUP_BATCH_SIZE) {
                        break;
                    }
                }
            } catch (RuntimeException error) {
                log.warn("Failed to clean up expired MCP call records", error);
            } finally {
                latch.countDown();
            }
        });
        try {
            latch.await(SHUTDOWN_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
        }
        return (int) deletedTotal.get();
    }

    void flush() {
        if (!available || closing.get()) {
            return;
        }
        scheduleDrain();
        var latch = new CountDownLatch(1);
        writerExecutor.execute(() -> {
            drainAllNow();
            latch.countDown();
        });
        try {
            latch.await(SHUTDOWN_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
        }
    }

    long droppedCount() {
        return droppedRecords.get();
    }

    boolean isAvailable() {
        return available;
    }

    @PreDestroy
    void shutdown() {
        if (!closing.compareAndSet(false, true)) {
            return;
        }
        accepting = false;
        maintenanceExecutor.shutdownNow();
        if (available) {
            var drained = new CountDownLatch(1);
            try {
                writerExecutor.execute(() -> {
                    try {
                        drainAllNow();
                    } finally {
                        drained.countDown();
                    }
                });
                drained.await(SHUTDOWN_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS);
            } catch (RuntimeException error) {
                log.debug("Failed to flush pending MCP call records on shutdown", error);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
            }
        }
        available = false;
        writerExecutor.shutdown();
        try {
            if (!writerExecutor.awaitTermination(SHUTDOWN_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS)) {
                writerExecutor.shutdownNow();
            }
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            writerExecutor.shutdownNow();
        }
        readerScheduler.dispose();
        store.close();
    }

    private void recordOnce(
            AtomicBoolean recorded,
            McpKeyAuthenticationToken authentication,
            String toolName,
            Object requestId,
            Map<String, Object> arguments,
            McpRequestContext requestContext,
            Instant startedAt,
            long startedNanos,
            CallResult result,
            McpCallPayloadCapture.ResponseCapture response) {
        if (!recorded.compareAndSet(false, true) || !accepting || !available) {
            return;
        }
        try {
            var normalizedToolName = normalizedToolName(toolName);
            var capturedArguments = McpCallPayloadCapture.captureArguments(arguments);
            var record = new McpCallRecordInsert(
                    startedAt,
                    elapsedMillis(startedNanos),
                    authentication.keyId(),
                    authentication.keyDisplayName(),
                    authentication.keyPrefix(),
                    authentication.getName(),
                    normalizedToolName,
                    sourceType(normalizedToolName),
                    sourcePlugin(normalizedToolName),
                    result.outcome(),
                    result.errorCode(),
                    result.errorMessage(),
                    McpCallPayloadCapture.normalizeRequestId(requestId),
                    requestContext.clientIp(),
                    requestContext.userAgent(),
                    requestContext.protocolVersion(),
                    capturedArguments.text(),
                    capturedArguments.truncated(),
                    response.summary(),
                    response.preview(),
                    response.truncated(),
                    response.bytes());
            enqueue(record);
        } catch (RuntimeException ignored) {
            // Call recording is best-effort and must never change a tool response.
        }
    }

    private void enqueue(McpCallRecordInsert record) {
        if (!pendingWrites.offer(record)) {
            long dropped = droppedRecords.incrementAndGet();
            storageError.set("保存调用记录失败：部分调用记录未能保存（累计 " + dropped + " 条）。");
            if (dropped == 1 || dropped % 100 == 0) {
                log.warn("MCP call history write queue is full; dropped {} record(s)", dropped);
            }
            return;
        }
        scheduleDrain();
    }

    private void scheduleDrain() {
        if (!available || !draining.compareAndSet(false, true)) {
            return;
        }
        try {
            writerExecutor.execute(this::drainLoop);
        } catch (RuntimeException error) {
            draining.set(false);
        }
    }

    private void drainLoop() {
        var completed = false;
        try {
            completed = drainAllNow();
        } finally {
            draining.set(false);
            if (completed && !pendingWrites.isEmpty() && available && !closing.get()) {
                scheduleDrain();
            }
        }
    }

    private boolean drainAllNow() {
        if (!retryBatch.isEmpty()) {
            if (!persistBatch(retryBatch)) {
                return false;
            }
            retryBatch.clear();
        }
        var batch = new ArrayList<McpCallRecordInsert>(WRITE_BATCH_SIZE);
        while (true) {
            batch.clear();
            pendingWrites.drainTo(batch, WRITE_BATCH_SIZE);
            if (batch.isEmpty()) {
                return true;
            }
            if (!persistBatch(batch)) {
                retryBatch.addAll(batch);
                return false;
            }
        }
    }

    private boolean persistBatch(List<McpCallRecordInsert> batch) {
        try {
            store.insertBatch(batch);
            storageError.set(null);
            return true;
        } catch (RuntimeException error) {
            storageError.set(storageFailureMessage("保存调用记录失败", error));
            log.warn("Failed to persist {} MCP call record(s) to SQLite", batch.size(), error);
            return false;
        }
    }

    private void runRetentionCleanupSafely() {
        if (!available || closing.get()) {
            return;
        }
        runRetentionCleanup();
    }

    private long elapsedMillis(long startedNanos) {
        return Math.max(0, (nanoTime.getAsLong() - startedNanos) / 1_000_000);
    }

    private static CallResult result(McpSchema.JSONRPCResponse response) {
        if (response.error() != null) {
            var outcome = Integer.valueOf(-32603).equals(response.error().code())
                    ? McpCallOutcome.INTERNAL_ERROR
                    : McpCallOutcome.PROTOCOL_ERROR;
            return new CallResult(
                    outcome,
                    String.valueOf(response.error().code()),
                    McpCallPayloadCapture.extractErrorMessage(response));
        }
        if (response.result() instanceof McpSchema.CallToolResult toolResult
                && Boolean.TRUE.equals(toolResult.isError())) {
            return new CallResult(
                    McpCallOutcome.TOOL_ERROR,
                    errorCode(toolResult.structuredContent()),
                    McpCallPayloadCapture.extractErrorMessage(response));
        }
        return new CallResult(McpCallOutcome.SUCCESS, null, null);
    }

    private static String errorCode(Object structuredContent) {
        if (!(structuredContent instanceof Map<?, ?> content) || !(content.get("error") instanceof Map<?, ?> error)) {
            return null;
        }
        var code = error.get("code");
        return code instanceof String || code instanceof Number ? normalizedErrorCode(String.valueOf(code)) : null;
    }

    private static String normalizedToolName(String toolName) {
        return toolName != null && TOOL_NAME_PATTERN.matcher(toolName).matches() ? toolName : "<invalid>";
    }

    private static String normalizedErrorCode(String errorCode) {
        return errorCode != null && ERROR_CODE_PATTERN.matcher(errorCode).matches() ? errorCode : null;
    }

    private static McpToolSourceType sourceType(String toolName) {
        if ("<invalid>".equals(toolName)) {
            return McpToolSourceType.UNKNOWN;
        }
        return McpToolNames.pluginName(toolName).isPresent() ? McpToolSourceType.PLUGIN : McpToolSourceType.BUILT_IN;
    }

    private static String sourcePlugin(String toolName) {
        if ("<invalid>".equals(toolName)) {
            return null;
        }
        return McpToolNames.pluginName(toolName).orElse("mcp-server");
    }

    private static String safeMessage(Throwable error) {
        var root = error;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        var message = root.getMessage();
        return message == null || message.isBlank() ? root.getClass().getSimpleName() : message;
    }

    private static String storageFailureMessage(String action, Throwable error) {
        return action + "：" + safeMessage(error);
    }

    private static ThreadFactory threadFactory(String prefix) {
        var counter = new AtomicLong();
        return runnable -> {
            var thread = new Thread(runnable, prefix + counter.incrementAndGet());
            thread.setDaemon(true);
            return thread;
        };
    }

    private record CallResult(McpCallOutcome outcome, String errorCode, String errorMessage) {}
}

record McpCallQuery(
        int page,
        int size,
        String keyId,
        String toolName,
        McpCallOutcome outcome,
        String keyword,
        Instant from,
        Instant to) {}

@Schema(name = "McpCall")
record McpCallSummary(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long id,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) Instant startedAt,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long durationMillis,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String keyId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String keyDisplayName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String keyPrefix,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String ownerName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String toolName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) McpToolSourceType sourceType,
        String sourcePlugin,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) McpCallOutcome outcome,
        String errorCode,
        String errorMessage,
        String clientIp,
        String userAgent,
        String resultSummary,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean hasArguments,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean hasResponse) {}

@Schema(name = "McpCallDetail")
record McpCallDetail(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long id,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) Instant startedAt,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long durationMillis,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String keyId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String keyDisplayName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String keyPrefix,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String ownerName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String toolName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) McpToolSourceType sourceType,
        String sourcePlugin,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) McpCallOutcome outcome,
        String errorCode,
        String errorMessage,
        String requestId,
        String clientIp,
        String userAgent,
        String protocolVersion,
        String argumentsJson,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean argumentsTruncated,
        String resultSummary,
        String responsePreview,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean responseTruncated,
        Long responseBytes) {}

@Schema(name = "McpCallPage")
record McpCallPage(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<McpCallSummary> items,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int page,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int size,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long total,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int totalPages,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean hasNext,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int retentionDays,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean storageHealthy,
        String storageError) {}

enum McpCallOutcome {
    SUCCESS,
    TOOL_ERROR,
    PROTOCOL_ERROR,
    INTERNAL_ERROR,
    CANCELLED
}

enum McpToolSourceType {
    BUILT_IN,
    PLUGIN,
    UNKNOWN
}
