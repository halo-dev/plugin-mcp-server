package run.halo.mcpserver;

import io.modelcontextprotocol.spec.McpSchema;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.util.StringUtils;
import tools.jackson.databind.json.JsonMapper;

final class McpCallPayloadCapture {

    static final int MAX_PAYLOAD_CHARS = 16_384;
    static final int MAX_STRING_FIELD_CHARS = 2_048;
    static final int MAX_ERROR_MESSAGE_CHARS = 1_024;
    static final int MAX_RESULT_SUMMARY_CHARS = 512;
    static final int MAX_HEADER_CHARS = 256;
    static final int MAX_REQUEST_ID_CHARS = 128;
    static final int MAX_PROTOCOL_VERSION_CHARS = 64;

    private static final int MAX_DEPTH = 12;
    private static final int MAX_COLLECTION_ENTRIES = 100;
    private static final JsonMapper JSON_MAPPER = JsonMapper.shared();

    private McpCallPayloadCapture() {}

    static CapturedPayload captureArguments(Map<String, Object> arguments) {
        if (arguments == null || arguments.isEmpty()) {
            return CapturedPayload.empty();
        }
        return serializeValue(arguments);
    }

    static ResponseCapture captureResponse(McpSchema.JSONRPCResponse response) {
        if (response == null) {
            return new ResponseCapture(null, null, false, null);
        }
        if (response.error() != null) {
            var preview = truncateText(response.error().message(), MAX_PAYLOAD_CHARS);
            Long bytes = response.error().message() == null
                    ? null
                    : (long) response.error().message().getBytes(StandardCharsets.UTF_8).length;
            return new ResponseCapture(null, preview.text(), preview.truncated(), bytes);
        }
        if (response.result() instanceof McpSchema.CallToolResult toolResult) {
            var summary = extractResultSummary(toolResult);
            var structured = toolResult.structuredContent();
            if (structured != null) {
                var rawBytes = measureBytes(structured);
                var sanitized = serializeValue(structured);
                return new ResponseCapture(summary, sanitized.text(), sanitized.truncated(), rawBytes);
            }
            var joinedText = joinTextContents(toolResult.content());
            if (joinedText != null) {
                var rawBytes = (long) joinedText.getBytes(StandardCharsets.UTF_8).length;
                var preview = truncateText(joinedText, MAX_PAYLOAD_CHARS);
                return new ResponseCapture(summary, preview.text(), preview.truncated(), rawBytes);
            }
            return new ResponseCapture(summary, null, false, null);
        }
        if (response.result() != null) {
            var rawBytes = measureBytes(response.result());
            var sanitized = serializeValue(response.result());
            return new ResponseCapture(null, sanitized.text(), sanitized.truncated(), rawBytes);
        }
        return new ResponseCapture(null, null, false, null);
    }

    static String extractErrorMessage(McpSchema.JSONRPCResponse response) {
        if (response == null) {
            return "MCP handler returned no response";
        }
        if (response.error() != null) {
            return truncateInline(response.error().message(), MAX_ERROR_MESSAGE_CHARS);
        }
        if (response.result() instanceof McpSchema.CallToolResult toolResult
                && Boolean.TRUE.equals(toolResult.isError())) {
            if (toolResult.structuredContent() instanceof Map<?, ?> content
                    && content.get("error") instanceof Map<?, ?> error
                    && error.get("message") != null) {
                return truncateInline(String.valueOf(error.get("message")), MAX_ERROR_MESSAGE_CHARS);
            }
            var joined = joinTextContents(toolResult.content());
            if (StringUtils.hasText(joined)) {
                return truncateInline(joined, MAX_ERROR_MESSAGE_CHARS);
            }
        }
        return null;
    }

    static String extractErrorMessage(Throwable error) {
        if (error == null) {
            return "Internal error";
        }
        var type = error.getClass().getSimpleName();
        var message = error.getMessage();
        var combined = StringUtils.hasText(message) ? type + ": " + message : type;
        return truncateInline(combined, MAX_ERROR_MESSAGE_CHARS);
    }

    static String normalizeRequestId(Object id) {
        if (id == null) {
            return null;
        }
        return truncateInline(String.valueOf(id), MAX_REQUEST_ID_CHARS);
    }

    static String normalizeHeader(String value, int maxLength) {
        return truncateInline(value, maxLength);
    }

    private static String extractResultSummary(McpSchema.CallToolResult toolResult) {
        if (Boolean.TRUE.equals(toolResult.isError())) {
            return null;
        }
        var texts = textContents(toolResult.content());
        if (texts.isEmpty()) {
            return null;
        }
        // Built-in Halo tools emit structured JSON first and a concise human summary second.
        if (texts.size() >= 2) {
            var last = texts.getLast();
            if (StringUtils.hasText(last)) {
                return truncateInline(last, MAX_RESULT_SUMMARY_CHARS);
            }
        }
        var first = texts.getFirst();
        if (StringUtils.hasText(first)) {
            var trimmed = first.trim();
            if (!(trimmed.startsWith("{") && trimmed.endsWith("}"))
                    && !(trimmed.startsWith("[") && trimmed.endsWith("]"))) {
                return truncateInline(trimmed, MAX_RESULT_SUMMARY_CHARS);
            }
        }
        return null;
    }

    private static List<String> textContents(List<McpSchema.Content> contents) {
        if (contents == null || contents.isEmpty()) {
            return List.of();
        }
        var texts = new ArrayList<String>(contents.size());
        for (var item : contents) {
            if (item instanceof McpSchema.TextContent text && StringUtils.hasText(text.text())) {
                texts.add(text.text());
            }
        }
        return texts;
    }

    private static String joinTextContents(List<McpSchema.Content> contents) {
        var texts = textContents(contents);
        return texts.isEmpty() ? null : String.join("\n", texts);
    }

    private static CapturedPayload serializeValue(Object value) {
        var state = new TruncationState();
        var bounded = boundValue(value, 0, state);
        String json;
        try {
            json = JSON_MAPPER.writeValueAsString(bounded);
        } catch (RuntimeException error) {
            json = String.valueOf(bounded);
        }
        if (json.length() > MAX_PAYLOAD_CHARS) {
            return new CapturedPayload(json.substring(0, MAX_PAYLOAD_CHARS) + "…", true);
        }
        return new CapturedPayload(json, state.truncated);
    }

    private static Object boundValue(Object value, int depth, TruncationState state) {
        if (value == null) {
            return null;
        }
        if (value instanceof String text) {
            if (text.length() > MAX_STRING_FIELD_CHARS) {
                state.truncated = true;
                return text.substring(0, MAX_STRING_FIELD_CHARS) + "… [truncated, total " + text.length() + " chars]";
            }
            return text;
        }
        if (value instanceof Number || value instanceof Boolean) {
            return value;
        }
        if (depth >= MAX_DEPTH) {
            state.truncated = true;
            return "[max depth reached]";
        }
        if (value instanceof Map<?, ?> map) {
            var result = new LinkedHashMap<String, Object>();
            int count = 0;
            for (var entry : map.entrySet()) {
                if (count >= MAX_COLLECTION_ENTRIES) {
                    state.truncated = true;
                    result.put("_truncatedEntries", map.size() - count);
                    break;
                }
                var entryKey = entry.getKey() == null ? "null" : String.valueOf(entry.getKey());
                result.put(entryKey, boundValue(entry.getValue(), depth + 1, state));
                count++;
            }
            return result;
        }
        if (value instanceof List<?> list) {
            var result = new ArrayList<Object>(Math.min(list.size(), MAX_COLLECTION_ENTRIES + 1));
            int count = 0;
            for (var item : list) {
                if (count >= MAX_COLLECTION_ENTRIES) {
                    state.truncated = true;
                    result.add("[+" + (list.size() - count) + " more items]");
                    break;
                }
                result.add(boundValue(item, depth + 1, state));
                count++;
            }
            return result;
        }
        var text = String.valueOf(value);
        if (text.length() > MAX_STRING_FIELD_CHARS) {
            state.truncated = true;
            return text.substring(0, MAX_STRING_FIELD_CHARS) + "…";
        }
        return text;
    }

    private static Long measureBytes(Object value) {
        try {
            return (long) JSON_MAPPER.writeValueAsBytes(value).length;
        } catch (RuntimeException error) {
            return null;
        }
    }

    private static CapturedPayload truncateText(String value, int maxLength) {
        if (!StringUtils.hasText(value)) {
            return CapturedPayload.empty();
        }
        if (value.length() <= maxLength) {
            return new CapturedPayload(value, false);
        }
        return new CapturedPayload(value.substring(0, maxLength) + "…", true);
    }

    private static String truncateInline(String value, int maxLength) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        var cleaned = value.trim().replaceAll("[\\r\\n\\t]+", " ");
        if (cleaned.length() <= maxLength) {
            return cleaned;
        }
        return cleaned.substring(0, maxLength) + "…";
    }

    private static final class TruncationState {
        boolean truncated;
    }

    record CapturedPayload(String text, boolean truncated) {
        static CapturedPayload empty() {
            return new CapturedPayload(null, false);
        }
    }

    record ResponseCapture(String summary, String preview, boolean truncated, Long bytes) {}
}
