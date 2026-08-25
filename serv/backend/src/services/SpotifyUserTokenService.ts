import jwt, { type JwtPayload } from "jsonwebtoken";
import authConfig from "@lib/auth.config";
import { prisma } from "@lib/prisma";

type SpotifyTokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
};

function getUserIdFromAccessToken(token: string): string | undefined {
  try {
    const payload = jwt.verify(token, authConfig.secret) as JwtPayload;
    return payload["userId"];
  } catch {
    return undefined;
  }
}

export function getUserIdFromRequestCookie(request: Request): string | undefined {
  const header = request.headers.get("Cookie") ?? "";
  const cookie = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("accessToken="));

  if (!cookie) return undefined;

  return getUserIdFromAccessToken(cookie.slice("accessToken=".length));
}

// Native (Capacitor) callers don't have the accessToken cookie, and starting
// this flow is a full-page navigation (window.location.assign), so it can't
// carry an Authorization header either. The app instead passes its own
// short-lived access token as a query param, verified the same way as the
// cookie above.
export function getUserIdFromRequest(request: Request): string | undefined {
  const cookieUserId = getUserIdFromRequestCookie(request);
  if (cookieUserId) return cookieUserId;

  const token = new URL(request.url).searchParams.get("token");
  return token ? getUserIdFromAccessToken(token) : undefined;
}

export class SpotifyUserTokenService {
  static async persistTokens(userId: string, tokens: SpotifyTokenResponse): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: {
        spotifyAccessToken: tokens.access_token,
        spotifyTokenType: tokens.token_type,
        spotifyScope: tokens.scope,
        spotifyExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
        ...(tokens.refresh_token ? { spotifyRefreshToken: tokens.refresh_token } : {})
      }
    });
  }

  static async clearTokens(userId: string): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: {
        spotifyAccessToken: null,
        spotifyRefreshToken: null,
        spotifyTokenType: null,
        spotifyScope: null,
        spotifyExpiresAt: null
      }
    });
  }
}
