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

export function getUserIdFromRequestCookie(request: Request): string | undefined {
  const header = request.headers.get("Cookie") ?? "";
  const cookie = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("accessToken="));

  if (!cookie) return undefined;

  const token = cookie.slice("accessToken=".length);

  try {
    const payload = jwt.verify(token, authConfig.secret) as JwtPayload;
    return payload["userId"];
  } catch {
    return undefined;
  }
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
