package run.halo.mcpserver;

import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.http.HttpHeaders.RETRY_AFTER;
import static org.springframework.http.HttpHeaders.WWW_AUTHENTICATE;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.server.HandlerStrategies;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilterChain;
import org.springframework.web.server.WebHandler;
import reactor.core.publisher.Mono;
import run.halo.app.security.BeforeSecurityWebFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class McpKeyAuthenticationFilter implements BeforeSecurityWebFilter {

    static final String MCP_PATH = "/mcp";
    static final java.time.Duration DEFAULT_REQUEST_TIMEOUT = java.time.Duration.ofSeconds(30);
    /**
     * The transport reads each request body into a String, so its codec limit must cover the 7 MiB attachment limit
     * once Base64-encoded (about 9.3 MiB) plus the JSON-RPC envelope. Halo allows 10 MB here as well; a bare
     * {@code toWebHandler(router)} would fall back to Spring's 256 KiB codec default.
     */
    static final int MAX_REQUEST_BYTES = 10 * 1024 * 1024;

    private static final String BEARER_SCHEME = "Bearer ";

    private final McpAccessKeyService accessKeyService;
    private final McpRequestRateLimiter rateLimiter;
    private final McpInFlightLimiter inFlightLimiter;
    private final WebHandler mcpHandler;
    private final java.util.Set<String> protocolVersions;
    private final java.time.Duration requestTimeout;

    @Autowired
    McpKeyAuthenticationFilter(
            McpAccessKeyService accessKeyService,
            McpRequestRateLimiter rateLimiter,
            McpInFlightLimiter inFlightLimiter,
            HaloMcpServer mcpServer) {
        this(accessKeyService, rateLimiter, inFlightLimiter, mcpServer, DEFAULT_REQUEST_TIMEOUT);
    }

    McpKeyAuthenticationFilter(
            McpAccessKeyService accessKeyService,
            McpRequestRateLimiter rateLimiter,
            McpInFlightLimiter inFlightLimiter,
            HaloMcpServer mcpServer,
            java.time.Duration requestTimeout) {
        this.accessKeyService = accessKeyService;
        this.rateLimiter = rateLimiter;
        this.inFlightLimiter = inFlightLimiter;
        this.mcpHandler = RouterFunctions.toWebHandler(
                mcpServer.routerFunction(),
                HandlerStrategies.builder()
                        .codecs(configurer -> configurer.defaultCodecs().maxInMemorySize(MAX_REQUEST_BYTES))
                        .build());
        this.protocolVersions = java.util.Set.copyOf(mcpServer.protocolVersions());
        this.requestTimeout = requestTimeout;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        var path = exchange.getRequest().getPath().value();
        var authorization = exchange.getRequest().getHeaders().getFirst(AUTHORIZATION);
        if (!isMcpPath(path)) {
            return chain.filter(exchange);
        }
        if (!hasMcpBearerToken(authorization)) {
            return unauthorized(exchange);
        }
        if (!rateLimiter.allowRequest(exchange.getRequest().getRemoteAddress())) {
            return tooManyRequests(exchange);
        }
        var rawToken = authorization.substring(BEARER_SCHEME.length());
        return Mono.defer(() -> {
                    var authenticationPermit = inFlightLimiter.tryAcquireAuthentication();
                    if (authenticationPermit == null) {
                        return tooManyRequests(exchange).thenReturn(true);
                    }
                    return Mono.defer(() -> accessKeyService.authenticate(
                                    rawToken, exchange.getRequest().getRemoteAddress()))
                            .doFinally(ignored -> authenticationPermit.close())
                            .flatMap(authentication -> {
                                if (!hasSupportedProtocolVersion(exchange)) {
                                    return badRequest(exchange).thenReturn(true);
                                }
                                var permit = inFlightLimiter.tryAcquire(authentication.keyId());
                                if (permit == null) {
                                    return tooManyRequests(exchange).thenReturn(true);
                                }
                                var requestContext = McpRequestContext.fromExchange(exchange);
                                var request = exchange.getRequest()
                                        .mutate()
                                        .headers(headers -> headers.remove(AUTHORIZATION))
                                        .build();
                                // Defer so a synchronously throwing handler assembly still flows through
                                // the error path and releases the permit.
                                return Mono.defer(() -> mcpHandler.handle(exchange.mutate()
                                                .request(request)
                                                .build()))
                                        .doFinally(ignored -> permit.close())
                                        .contextWrite(McpRequestContext.withContext(requestContext))
                                        .contextWrite(org.springframework.security.core.context
                                                .ReactiveSecurityContextHolder.withAuthentication(authentication))
                                        .thenReturn(true);
                            })
                            .defaultIfEmpty(false);
                })
                // The deadline covers the whole authenticate-and-handle chain so stalled
                // credential lookups cannot park requests either.
                .timeout(requestTimeout)
                .onErrorResume(
                        java.util.concurrent.TimeoutException.class,
                        error -> serviceUnavailable(exchange).thenReturn(true))
                .flatMap(handled -> handled ? Mono.empty() : unauthorized(exchange));
    }

    private static boolean isMcpPath(String path) {
        return MCP_PATH.equals(path) || (MCP_PATH + "/").equals(path);
    }

    private static boolean hasMcpBearerToken(String authorization) {
        return authorization != null
                && authorization.regionMatches(true, 0, BEARER_SCHEME, 0, BEARER_SCHEME.length())
                && authorization.regionMatches(false, BEARER_SCHEME.length(), "hmcp_", 0, "hmcp_".length());
    }

    private static Mono<Void> unauthorized(ServerWebExchange exchange) {
        exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
        exchange.getResponse().getHeaders().set(WWW_AUTHENTICATE, "Bearer realm=\"MCP\"");
        return exchange.getResponse().setComplete();
    }

    private boolean hasSupportedProtocolVersion(ServerWebExchange exchange) {
        var versions =
                exchange.getRequest().getHeaders().get(io.modelcontextprotocol.spec.HttpHeaders.PROTOCOL_VERSION);
        return versions == null
                || versions.isEmpty()
                || (versions.size() == 1 && protocolVersions.contains(versions.getFirst()));
    }

    private static Mono<Void> badRequest(ServerWebExchange exchange) {
        exchange.getResponse().setStatusCode(HttpStatus.BAD_REQUEST);
        return exchange.getResponse().setComplete();
    }

    private static Mono<Void> tooManyRequests(ServerWebExchange exchange) {
        exchange.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
        exchange.getResponse().getHeaders().set(RETRY_AFTER, String.valueOf(McpRequestRateLimiter.RETRY_AFTER_SECONDS));
        return exchange.getResponse().setComplete();
    }

    private static Mono<Void> serviceUnavailable(ServerWebExchange exchange) {
        if (exchange.getResponse().isCommitted()) {
            return Mono.empty();
        }
        exchange.getResponse().setStatusCode(HttpStatus.SERVICE_UNAVAILABLE);
        return exchange.getResponse().setComplete();
    }
}
