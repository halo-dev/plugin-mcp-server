package run.halo.mcpserver;

import static org.springdoc.core.fn.builders.apiresponse.Builder.responseBuilder;
import static org.springdoc.core.fn.builders.parameter.Builder.parameterBuilder;
import static org.springdoc.core.fn.builders.requestbody.Builder.requestBodyBuilder;
import static org.springdoc.webflux.core.fn.SpringdocRouteBuilder.route;

import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import java.net.URI;
import java.security.Principal;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebInputException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.extension.GroupVersion;

@Component
class McpAccessKeyEndpoint implements CustomEndpoint {

    private static final GroupVersion GROUP_VERSION = new GroupVersion("console.api.mcp.halo.run", "v1alpha1");

    private final McpAccessKeyService accessKeyService;
    private final McpToolCatalog toolCatalog;
    private final McpRecentCallHistory recentCallHistory;

    McpAccessKeyEndpoint(
            McpAccessKeyService accessKeyService, McpToolCatalog toolCatalog, McpRecentCallHistory recentCallHistory) {
        this.accessKeyService = accessKeyService;
        this.toolCatalog = toolCatalog;
        this.recentCallHistory = recentCallHistory;
    }

    @Override
    public RouterFunction<ServerResponse> endpoint() {
        final var tag = "console.api.mcp.halo.run/v1alpha1/McpAccessKey";
        return route().GET(
                        "/keys",
                        this::list,
                        builder -> builder.operationId("listMcpAccessKeys")
                                .description("List MCP access keys.")
                                .tag(tag)
                                .response(responseBuilder().responseCode("200").implementation(AccessKeyView[].class)))
                .POST(
                        "/keys",
                        this::create,
                        builder -> builder.operationId("createMcpAccessKey")
                                .description("Create an MCP access key.")
                                .tag(tag)
                                .requestBody(requestBodyBuilder().required(true).implementation(CreateKeyRequest.class))
                                .response(
                                        responseBuilder().responseCode("201").implementation(CreatedKeyResponse.class)))
                .PUT(
                        "/keys/{name}",
                        this::update,
                        builder -> builder.operationId("updateMcpAccessKey")
                                .description("Update an MCP access key.")
                                .tag(tag)
                                .parameter(nameParameter())
                                .requestBody(requestBodyBuilder().required(true).implementation(UpdateKeyRequest.class))
                                .response(responseBuilder().responseCode("200").implementation(AccessKeyView.class)))
                .POST(
                        "/keys/{name}/rotate",
                        this::rotate,
                        builder -> builder.operationId("rotateMcpAccessKey")
                                .description("Rotate an MCP access key.")
                                .tag(tag)
                                .parameter(nameParameter())
                                .response(
                                        responseBuilder().responseCode("200").implementation(CreatedKeyResponse.class)))
                .DELETE(
                        "/keys/{name}",
                        this::delete,
                        builder -> builder.operationId("deleteMcpAccessKey")
                                .description("Delete an MCP access key.")
                                .tag(tag)
                                .parameter(nameParameter())
                                .response(responseBuilder().responseCode("204")))
                .GET(
                        "/tools",
                        this::tools,
                        builder -> builder.operationId("listMcpTools")
                                .description("List MCP tools available for access keys.")
                                .tag(tag)
                                .response(responseBuilder()
                                        .responseCode("200")
                                        .implementation(McpToolCatalog.ToolDescriptor[].class)))
                .GET(
                        "/calls",
                        this::calls,
                        builder -> builder.operationId("listMcpCalls")
                                .description("List persisted MCP tool call records.")
                                .tag(tag)
                                .parameter(queryParameter("page", "One-based page number.", Integer.class))
                                .parameter(queryParameter("size", "Page size, up to 100.", Integer.class))
                                .parameter(queryParameter("keyId", "Exact MCP access key ID.", String.class))
                                .parameter(queryParameter("toolName", "Exact MCP tool name.", String.class))
                                .parameter(queryParameter("outcome", "Exact call outcome.", McpCallOutcome.class))
                                .parameter(queryParameter(
                                        "keyword",
                                        "Case-insensitive substring match against tool, error, IP, user agent, arguments, or summary.",
                                        String.class))
                                .parameter(queryParameter(
                                        "from", "Inclusive ISO-8601 start timestamp filter.", Instant.class))
                                .parameter(
                                        queryParameter("to", "Inclusive ISO-8601 end timestamp filter.", Instant.class))
                                .response(responseBuilder().responseCode("200").implementation(McpCallPage.class)))
                .GET(
                        "/calls/{id}",
                        this::callDetail,
                        builder -> builder.operationId("getMcpCall")
                                .description("Get full details of a persisted MCP tool call record.")
                                .tag(tag)
                                .parameter(parameterBuilder()
                                        .name("id")
                                        .in(ParameterIn.PATH)
                                        .description("MCP call record ID.")
                                        .required(true)
                                        .implementation(Long.class))
                                .response(responseBuilder().responseCode("200").implementation(McpCallDetail.class)))
                .DELETE(
                        "/calls",
                        this::clearCalls,
                        builder -> builder.operationId("clearMcpCalls")
                                .description("Clear all persisted MCP tool call records.")
                                .tag(tag)
                                .response(responseBuilder().responseCode("204")))
                .build();
    }

    private static org.springdoc.core.fn.builders.parameter.Builder nameParameter() {
        return parameterBuilder()
                .name("name")
                .in(ParameterIn.PATH)
                .description("MCP access key metadata name.")
                .required(true)
                .implementation(String.class);
    }

    private static org.springdoc.core.fn.builders.parameter.Builder queryParameter(
            String name, String description, Class<?> implementation) {
        return parameterBuilder()
                .name(name)
                .in(ParameterIn.QUERY)
                .description(description)
                .required(false)
                .implementation(implementation);
    }

    private Mono<ServerResponse> list(ServerRequest request) {
        return accessKeyService
                .list()
                .map(McpAccessKeyEndpoint::view)
                .collectList()
                .flatMap(keys -> ServerResponse.ok().bodyValue(keys));
    }

    private Mono<ServerResponse> create(ServerRequest request) {
        return request.bodyToMono(CreateKeyRequest.class)
                .switchIfEmpty(Mono.error(new ServerWebInputException("Request body is required")))
                .flatMap(body -> validateTools(body.allowedTools()).thenReturn(body))
                .zipWith(currentUsername())
                .flatMap(tuple -> accessKeyService.create(
                        tuple.getT1().displayName(),
                        tuple.getT2(),
                        tools(tuple.getT1().allowedTools()),
                        tuple.getT1().allowedIpRanges(),
                        tuple.getT1().expiresAt()))
                .flatMap(created -> ServerResponse.created(URI.create(
                                "keys/" + created.accessKey().getMetadata().getName()))
                        .bodyValue(new CreatedKeyResponse(view(created.accessKey()), created.token())))
                .onErrorMap(
                        IllegalArgumentException.class,
                        error -> new ServerWebInputException(error.getMessage(), null, error));
    }

    private Mono<ServerResponse> update(ServerRequest request) {
        var name = request.pathVariable("name");
        return request.bodyToMono(UpdateKeyRequest.class)
                .switchIfEmpty(Mono.error(new ServerWebInputException("Request body is required")))
                .flatMap(body -> accessKeyService
                        .allowedTools(name)
                        .flatMap(existing -> validateTools(body.allowedTools(), existing))
                        .thenReturn(body))
                .flatMap(body -> accessKeyService.update(
                        name,
                        body.displayName(),
                        tools(body.allowedTools()),
                        body.allowedIpRanges(),
                        body.expiresAt(),
                        body.enabled()))
                .flatMap(key -> ServerResponse.ok().bodyValue(view(key)))
                .onErrorMap(
                        McpAccessKeyService.AccessKeyNotFoundException.class,
                        error -> new ResponseStatusException(HttpStatus.NOT_FOUND, error.getMessage(), error))
                .onErrorMap(
                        IllegalArgumentException.class,
                        error -> new ServerWebInputException(error.getMessage(), null, error));
    }

    private Mono<ServerResponse> rotate(ServerRequest request) {
        return accessKeyService
                .rotate(request.pathVariable("name"))
                .flatMap(created -> ServerResponse.ok()
                        .bodyValue(new CreatedKeyResponse(view(created.accessKey()), created.token())))
                .onErrorMap(
                        McpAccessKeyService.AccessKeyNotFoundException.class,
                        error -> new ResponseStatusException(HttpStatus.NOT_FOUND, error.getMessage(), error));
    }

    private Mono<ServerResponse> delete(ServerRequest request) {
        return accessKeyService
                .delete(request.pathVariable("name"))
                .then(ServerResponse.noContent().build())
                .onErrorMap(
                        McpAccessKeyService.AccessKeyNotFoundException.class,
                        error -> new ResponseStatusException(HttpStatus.NOT_FOUND, error.getMessage(), error));
    }

    private Mono<ServerResponse> tools(ServerRequest request) {
        return toolCatalog.tools().flatMap(tools -> ServerResponse.ok().bodyValue(tools));
    }

    private Mono<ServerResponse> calls(ServerRequest request) {
        final McpCallQuery query;
        try {
            var from = queryInstant(request, "from");
            var to = queryInstant(request, "to");
            if (from != null && to != null && from.isAfter(to)) {
                throw new IllegalArgumentException("from must be before or equal to to");
            }
            var keyword = queryText(request, "keyword");
            if (keyword != null && keyword.length() > 200) {
                throw new IllegalArgumentException("keyword must not exceed 200 characters");
            }
            query = new McpCallQuery(
                    boundedQueryInt(request, "page", 1, 1, Integer.MAX_VALUE),
                    boundedQueryInt(request, "size", 20, 1, 100),
                    queryText(request, "keyId"),
                    queryText(request, "toolName"),
                    queryOutcome(request),
                    keyword,
                    from,
                    to);
        } catch (IllegalArgumentException error) {
            return Mono.error(new ServerWebInputException(error.getMessage(), null, error));
        }
        return recentCallHistory.list(query).flatMap(page -> ServerResponse.ok().bodyValue(page));
    }

    private Mono<ServerResponse> callDetail(ServerRequest request) {
        final long id;
        try {
            id = Long.parseLong(request.pathVariable("id"));
            if (id < 1) {
                throw new IllegalArgumentException("id must be a positive integer");
            }
        } catch (IllegalArgumentException error) {
            return Mono.error(new ServerWebInputException("id must be a positive integer", null, error));
        }
        return recentCallHistory
                .get(id)
                .onErrorMap(
                        IllegalStateException.class,
                        error -> new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, error.getMessage(), error))
                .flatMap(detail -> ServerResponse.ok().bodyValue(detail))
                .switchIfEmpty(Mono.error(
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "MCP call record not found: " + id)));
    }

    private Mono<ServerResponse> clearCalls(ServerRequest request) {
        return recentCallHistory.clear().then(ServerResponse.noContent().build());
    }

    private static Instant queryInstant(ServerRequest request, String name) {
        var raw = queryText(request, name);
        if (raw == null) {
            return null;
        }
        try {
            return Instant.parse(raw);
        } catch (java.time.format.DateTimeParseException error) {
            throw new IllegalArgumentException(name + " must be a valid ISO-8601 instant", error);
        }
    }

    private static int boundedQueryInt(ServerRequest request, String name, int defaultValue, int minimum, int maximum) {
        var raw = request.queryParam(name).orElse(null);
        if (!StringUtils.hasText(raw)) {
            return defaultValue;
        }
        final int value;
        try {
            value = Integer.parseInt(raw);
        } catch (NumberFormatException error) {
            throw new IllegalArgumentException(name + " must be an integer", error);
        }
        if (value < minimum || value > maximum) {
            throw new IllegalArgumentException(name + " must be between " + minimum + " and " + maximum);
        }
        return value;
    }

    private static String queryText(ServerRequest request, String name) {
        return request.queryParam(name).filter(StringUtils::hasText).orElse(null);
    }

    private static McpCallOutcome queryOutcome(ServerRequest request) {
        var raw = queryText(request, "outcome");
        if (raw == null) {
            return null;
        }
        try {
            return McpCallOutcome.valueOf(raw);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("outcome is unsupported", error);
        }
    }

    private Mono<Void> validateTools(Set<String> requestedTools) {
        return validateTools(requestedTools, Set.of());
    }

    private Mono<Void> validateTools(Set<String> requestedTools, Set<String> allowedUnavailableTools) {
        var requested = tools(requestedTools);
        return toolCatalog.availableNames().flatMap(available -> {
            var unknown = new LinkedHashSet<>(requested);
            unknown.remove(McpKeyAuthenticationToken.ALL_TOOLS);
            unknown.removeAll(available);
            unknown.removeAll(allowedUnavailableTools);
            if (!unknown.isEmpty()) {
                return Mono.error(new ServerWebInputException("Unknown MCP tools: " + unknown));
            }
            return Mono.empty();
        });
    }

    private static Mono<String> currentUsername() {
        return ReactiveSecurityContextHolder.getContext()
                .map(context -> context.getAuthentication())
                .map(Principal::getName)
                .switchIfEmpty(
                        Mono.error(new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication is required")));
    }

    private static Set<String> tools(Set<String> tools) {
        return tools == null ? Set.of() : Set.copyOf(tools);
    }

    private static AccessKeyView view(McpAccessKey key) {
        var metadata = key.getMetadata();
        var spec = key.getSpec();
        var status = key.getStatus();
        return new AccessKeyView(
                metadata.getName(),
                spec.getDisplayName(),
                spec.getKeyPrefix(),
                spec.getOwnerName(),
                spec.isEnabled(),
                spec.getExpiresAt(),
                spec.getAllowedTools() == null ? Set.of() : Set.copyOf(spec.getAllowedTools()),
                spec.getAllowedIpRanges() == null ? Set.of() : Set.copyOf(spec.getAllowedIpRanges()),
                status == null ? null : status.getLastUsedAt(),
                metadata.getCreationTimestamp(),
                metadata.getDeletionTimestamp());
    }

    @Override
    public GroupVersion groupVersion() {
        return GROUP_VERSION;
    }

    @Schema(name = "CreateMcpAccessKeyRequest")
    record CreateKeyRequest(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            String displayName,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = McpAccessKey.ALLOWED_TOOLS_DESCRIPTION)
            Set<String> allowedTools,

            @Schema(
                    requiredMode = Schema.RequiredMode.REQUIRED,
                    description = "Allowed IPv4/IPv6 addresses or CIDR ranges. Empty means unrestricted.")
            Set<String> allowedIpRanges,

            Instant expiresAt) {}

    @Schema(name = "UpdateMcpAccessKeyRequest")
    record UpdateKeyRequest(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            String displayName,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = McpAccessKey.ALLOWED_TOOLS_DESCRIPTION)
            Set<String> allowedTools,

            @Schema(
                    requiredMode = Schema.RequiredMode.REQUIRED,
                    description = "Allowed IPv4/IPv6 addresses or CIDR ranges. Empty means unrestricted.")
            Set<String> allowedIpRanges,

            Instant expiresAt,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            boolean enabled) {}

    @Schema(name = "McpAccessKey")
    record AccessKeyView(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            String name,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            String displayName,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            String keyPrefix,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            String ownerName,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            boolean enabled,

            Instant expiresAt,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = McpAccessKey.ALLOWED_TOOLS_DESCRIPTION)
            Set<String> allowedTools,

            @Schema(
                    requiredMode = Schema.RequiredMode.REQUIRED,
                    description = "Allowed IPv4/IPv6 addresses or CIDR ranges. Empty means unrestricted.")
            Set<String> allowedIpRanges,

            Instant lastUsedAt,
            Instant creationTimestamp,
            Instant deletionTimestamp) {}

    @Schema(name = "CreatedMcpAccessKey")
    record CreatedKeyResponse(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            AccessKeyView key,

            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
            String token) {}
}
