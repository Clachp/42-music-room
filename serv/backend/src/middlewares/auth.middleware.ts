import type { MiddlewareHandler } from "./middleware.chain";
import type { RouteHandler } from "@routes/router";
import jwt, { type JwtPayload } from 'jsonwebtoken';
import authConfig from '@lib/auth.config';

interface AuthUser {
  id: string;
}

const requestUserMap = new WeakMap<Request, AuthUser>();

export function getUser(request: Request): AuthUser | undefined {
  return requestUserMap.get(request);
}

export function withAuth(handler: RouteHandler): RouteHandler {
  return (request, params) => authMiddleware(request, async () => handler(request, params));
}

function getCookieValue(request: Request, name: string): string | undefined {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key?.trim() === name) return rest.join('=').trim();
  }
  return undefined;
}

function getBearerToken(request: Request): string | undefined {
  const header = request.headers.get('Authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1];
}

export const authMiddleware: MiddlewareHandler = async (request, next): Promise<Response> => {
  // Web clients authenticate via the HttpOnly accessToken cookie. Native
  // (Capacitor) clients can't rely on that cookie across the WebView's
  // origin, so they send the token as a Bearer header instead.
  const token = getCookieValue(request, 'accessToken') ?? getBearerToken(request);

  if (!token) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const payload = jwt.verify(token, authConfig.secret) as JwtPayload;
    requestUserMap.set(request, { id: payload['userId'] });
    return await next();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid token" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
};
