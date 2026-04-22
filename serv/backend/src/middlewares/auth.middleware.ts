import type { MiddlewareHandler } from "./middleware.chain";
import type { RouteHandler } from "@routes/router";
import jwt, { type JwtPayload } from 'jsonwebtoken';
import authConfig from '@lib/auth.config';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

const requestUserMap = new WeakMap<Request, AuthUser>();

export function getUser(request: Request): AuthUser | undefined {
  return requestUserMap.get(request);
}

export function withAuth(handler: RouteHandler): RouteHandler {
  return (request, params) => authMiddleware(request, async () => handler(request, params));
}

export const authMiddleware: MiddlewareHandler = async (request, next): Promise<Response> => {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const token = authHeader.substring(7);

  try {
    jwt.verify(token, authConfig.secret) as JwtPayload;
    return await next();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid token" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
};
