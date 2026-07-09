import { OauthService } from "../services/OauthService.js";
import { AuthService } from "@services/AuthService";
import { prisma } from "@lib/prisma";

const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60;

const authService = new AuthService();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

const jsonResponse = (data: unknown, init?: ResponseInit) =>
  Response.json(data, {
    ...init,
    headers: {
      ...corsHeaders,
      ...(init?.headers ?? {})
    }
  });

const sessionRedirect = (redirectTo: string, accessToken: string, refreshToken: string) => {
  const headers = new Headers({ Location: redirectTo });

  headers.append('Set-Cookie', `accessToken=${accessToken}; HttpOnly; SameSite=Strict; Max-Age=${ACCESS_TOKEN_MAX_AGE}; Path=/`);
  headers.append('Set-Cookie', `refreshToken=${refreshToken}; HttpOnly; SameSite=Strict; Max-Age=${REFRESH_TOKEN_MAX_AGE}; Path=/`);

  return new Response(null, { status: 302, headers });
};

export class OauthHandler {
  static getSpotifyConfiguration = async (_request: Request, _params: Record<string, string>) => {
    try {
      return jsonResponse(OauthService.getSpotifyPublicConfiguration());
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to load Spotify OAuth configuration" }, { status: 500 });
    }
  };

  static startSpotifyOauth = async (request: Request, _params: Record<string, string>) => {
    try {
      const url = new URL(request.url);
      const redirectTo = url.searchParams.get("redirectTo") ?? undefined;
      const authorizationUrl = OauthService.buildSpotifyAuthorizationUrl(redirectTo);

      return Response.redirect(authorizationUrl, 302);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to start Spotify OAuth flow" }, { status: 500 });
    }
  };

  static startGoogleOauth = async (request: Request, _params: Record<string, string>) => {
    try {
      const url = new URL(request.url);
      const redirectTo = url.searchParams.get("redirectTo") ?? undefined;
      const authorizationUrl = OauthService.buildGoogleAuthorizationUrl(redirectTo);

      return Response.redirect(authorizationUrl, 302);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to start Google OAuth flow" }, { status: 500 });
    }
  };

  static handleGoogleCallback = async (request: Request, _params: Record<string, string>) => {
    const url = new URL(request.url);
    const { redirectTo } = OauthService.decodeGoogleState(url.searchParams.get("state"));
    const error = url.searchParams.get("error");
    const code = url.searchParams.get("code");

    if (error) {
      return Response.redirect(
        OauthService.buildGoogleErrorRedirect(redirectTo, error),
        302
      );
    }

    if (!code) {
      return Response.redirect(
        OauthService.buildGoogleErrorRedirect(redirectTo, "missing_code"),
        302
      );
    }

    try {
      const tokens = await OauthService.exchangeGoogleCodeForTokens(code);
      const profile = await OauthService.fetchGoogleProfile(tokens.access_token);

      if (!profile.email) {
        return Response.redirect(
          OauthService.buildGoogleErrorRedirect(redirectTo, "missing_email"),
          302
        );
      }

      const existingUser = await prisma.user.findUnique({
        where: { email: profile.email }
      });

      const name = profile.name || profile.given_name || profile.email.split("@")[0] || null;
      const user = existingUser ?? await prisma.user.create({
        data: {
          email: profile.email,
          name,
          emailVerified: profile.email_verified ?? true,
          passwordHash: await Bun.password.hash(crypto.randomUUID())
        }
      });

      const accessToken = authService.createAccessToken(user.id);
      const refreshToken = await authService.createRefreshToken(user.id);

      return sessionRedirect(redirectTo, accessToken, refreshToken);
    } catch (callbackError) {
      console.error(callbackError);
      return Response.redirect(
        OauthService.buildGoogleErrorRedirect(redirectTo, "token_exchange_failed"),
        302
      );
    }
  };

  static handleSpotifyCallback = async (request: Request, _params: Record<string, string>) => {
    const url = new URL(request.url);
    const { redirectTo } = OauthService.decodeState(url.searchParams.get("state"));
    const error = url.searchParams.get("error");
    const code = url.searchParams.get("code");

    if (error) {
      return Response.redirect(
        OauthService.buildSpotifyErrorRedirect(redirectTo, error),
        302
      );
    }

    if (!code) {
      return Response.redirect(
        OauthService.buildSpotifyErrorRedirect(redirectTo, "missing_code"),
        302
      );
    }

    try {
      const tokens = await OauthService.exchangeSpotifyCodeForTokens(code);
      const profile = await OauthService.fetchSpotifyProfile(tokens.access_token);

      return Response.redirect(
        OauthService.buildSpotifySuccessRedirect(redirectTo, tokens, profile),
        302
      );
    } catch (callbackError) {
      console.error(callbackError);
      return Response.redirect(
        OauthService.buildSpotifyErrorRedirect(redirectTo, "token_exchange_failed"),
        302
      );
    }
  };
}
