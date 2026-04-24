import { OauthService } from "../services/OauthService.js";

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
