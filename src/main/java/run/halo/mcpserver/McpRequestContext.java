package run.halo.mcpserver;

import java.net.InetSocketAddress;
import org.springframework.http.HttpHeaders;
import org.springframework.web.server.ServerWebExchange;
import reactor.util.context.Context;
import reactor.util.context.ContextView;

record McpRequestContext(String clientIp, String userAgent, String protocolVersion) {

    static final McpRequestContext EMPTY = new McpRequestContext(null, null, null);
    private static final Class<McpRequestContext> CONTEXT_KEY = McpRequestContext.class;

    static McpRequestContext fromExchange(ServerWebExchange exchange) {
        var request = exchange.getRequest();
        var clientIp = extractClientIp(request.getRemoteAddress());
        var userAgent = McpCallPayloadCapture.normalizeHeader(
                request.getHeaders().getFirst(HttpHeaders.USER_AGENT), McpCallPayloadCapture.MAX_HEADER_CHARS);
        var protocolVersion = McpCallPayloadCapture.normalizeHeader(
                request.getHeaders().getFirst(io.modelcontextprotocol.spec.HttpHeaders.PROTOCOL_VERSION),
                McpCallPayloadCapture.MAX_PROTOCOL_VERSION_CHARS);
        return new McpRequestContext(clientIp, userAgent, protocolVersion);
    }

    static Context withContext(McpRequestContext context) {
        return Context.of(CONTEXT_KEY, context == null ? EMPTY : context);
    }

    static McpRequestContext fromContextView(ContextView contextView) {
        return contextView.getOrDefault(CONTEXT_KEY, EMPTY);
    }

    private static String extractClientIp(InetSocketAddress remoteAddress) {
        if (remoteAddress == null) {
            return null;
        }
        var address = remoteAddress.getAddress();
        if (address != null) {
            return address.getHostAddress();
        }
        return McpCallPayloadCapture.normalizeHeader(
                remoteAddress.getHostString(), McpCallPayloadCapture.MAX_HEADER_CHARS);
    }
}
