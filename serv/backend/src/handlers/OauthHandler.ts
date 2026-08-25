import { OauthService } from "@services/OauthService";
import AuthService from "@services/AuthService";
import { SpotifyService } from "@services/SpotifyService";
import { SpotifyUserTokenService, getUserIdFromRequestCookie } from "@services/SpotifyUserTokenService";
import { prisma } from "@lib/prisma";
import authSchema from "@shared/validations/auth.schema";
import { getUser } from "@middlewares/auth.middleware";
import { handleError, AuthenticationError } from "@lib/errors";
import { json } from "@lib/response";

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
      const userId = getUserIdFromRequestCookie(request);
      const authorizationUrl = OauthService.buildSpotifyAuthorizationUrl(redirectTo, userId);

      return Response.redirect(authorizationUrl, 302);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to start Spotify OAuth flow" }, { status: 500 });
    }
  };

  static verifySpotifyConnection = async (request: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(request);
      if (!user) throw new AuthenticationError();

      const connected = await SpotifyService.verifyConnection(user.id);

      if (!connected) {
        await SpotifyUserTokenService.clearTokens(user.id);
      }

      return json({ connected });
    } catch (error) {
      console.error(error);
      return handleError(error);
    }
  };

  static disconnectSpotify = async (request: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(request);
      if (!user) throw new AuthenticationError();

      await SpotifyUserTokenService.clearTokens(user.id);
      return json({ ok: true });
    } catch (error) {
      console.error(error);
      return handleError(error);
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



static sanitizeUsername(raw: string, emailLocalPart: string): string {
  const base = raw
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")   // strip accents
    .replace(/[^a-zA-Z0-9_-]/g, "_")                     // spaces/punct -> "_"
    .replace(/_+/g, "_")
    .slice(0, 20);

  const candidate = base.length >= 4 && !/^\d+$/.test(base) ? base : `user_${emailLocalPart}`.slice(0, 20);

  return authSchema.register.shape.username.safeParse(candidate).success
    ? candidate
    : `user_${crypto.randomUUID().slice(0, 8)}`;
}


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

      const emailLocalPart = profile.email.split("@")[0] ?? "";
      const name = OauthHandler.sanitizeUsername(profile.name || profile.given_name || profile.email.split("@")[0] || "", emailLocalPart);
      const user = existingUser
        ? (!existingUser.emailVerified && profile.email_verified
          ? await prisma.user.update({ where: { id: existingUser.id }, data: { emailVerified: true } })
          : existingUser)
        : await prisma.user.create({
          data: {
            email: profile.email,
            name,
            emailVerified: profile.email_verified ?? true,
            passwordHash: await Bun.password.hash(crypto.randomUUID())
          }
        });

      const accessToken = authService.createAccessToken(user.id);
      const refreshToken = await authService.createRefreshToken(user.id);

      // Web redirects (http/https) keep using HttpOnly cookies. A native
      // app's custom-scheme redirect (e.g. musicroom://oauth-callback) can't
      // receive those cookies in its WebView, so it gets the tokens embedded
      // in the redirect URL instead - see buildGoogleSuccessRedirect.
      const redirectProtocol = new URL(redirectTo).protocol;
      if (redirectProtocol === "http:" || redirectProtocol === "https:") {
        return sessionRedirect(redirectTo, accessToken, refreshToken);
      }

      return Response.redirect(
        OauthService.buildGoogleSuccessRedirect(redirectTo, accessToken, refreshToken),
        302
      );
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
    const { redirectTo, userId } = OauthService.decodeState(url.searchParams.get("state"));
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

      if (userId) {
        try {
          await SpotifyUserTokenService.persistTokens(userId, tokens);
        } catch (persistError) {
          console.error(persistError);
        }
      }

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
