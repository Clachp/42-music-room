import type  { MiddlewareHandler }  from "./middleware.chain";

interface CorsOptions {
  origins: string[];
  methods: string[];
  headers: string[];
}

export function createCorsMiddleware(options: CorsOptions): MiddlewareHandler {
  return async (request, next) => {
    const origin = request.headers.get("Origin");
    // Handle preflight requests
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": options.origins.includes(origin || "") 
            ? origin! 
            : options.origins[0],
          "Access-Control-Allow-Methods": options.methods.join(", "),
          "Access-Control-Allow-Headers": options.headers.join(", "),
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Max-Age": "86400"
        },
      });
    }

    const response = await next();
    
    // Clone response to add headers
    const newHeaders = new Headers(response.headers);
    newHeaders.set(
      "Access-Control-Allow-Origin",
      options.origins.includes(origin || "") ? origin! : options.origins[0]
    );
    newHeaders.set("Access-Control-Allow-Credentials", "true");

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  };
}