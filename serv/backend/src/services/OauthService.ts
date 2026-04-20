const SPOTIFY_AUTHORIZE_URL = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_PROFILE_URL = "https://api.spotify.com/v1/me";
const DEFAULT_SCOPES = [
  "user-read-email",
  "user-read-private",
  "playlist-read-private",
  "playlist-modify-private",
  "playlist-modify-public", 
  "user-read-currently-playing",
  "user-read-playback-state",
  "user-modify-playback-state"
].join(" ");
const DEFAULT_FRONTEND_REDIRECT_URI = "http://localhost:5173/home?modal=user-settings";

type SpotifyStatePayload = {
  redirectTo: string;
};

type SpotifyTokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
};

type SpotifyProfileResponse = {
  display_name?: string | null;
  email?: string;
  id: string;
};

export class OauthService {
  static getSpotifyConfiguration() {
    const clientId = Bun.env.SPOTIFY_CLIENT_ID ?? "";
    const clientSecret = Bun.env.SPOTIFY_CLIENT_SECRET ?? "";
    const redirectUri =
      Bun.env.SPOTIFY_REDIRECT_URI ?? "http://localhost:4000/oauth/spotify/callback";
    const scopes = Bun.env.SPOTIFY_SCOPES ?? DEFAULT_SCOPES;

    return {
      clientId,
      clientSecret,
      redirectUri,
      scopes,
      isConfigured: !!clientId && !!clientSecret
    };
  }

  static getSpotifyPublicConfiguration() {
    const { isConfigured, redirectUri, scopes } = this.getSpotifyConfiguration();

    return {
      isConfigured,
      provider: "spotify",
      redirectUri,
      scopes: scopes.split(" ").filter(Boolean)
    };
  }

  static buildSpotifyAuthorizationUrl(redirectTo?: string) {
    const { clientId, redirectUri, scopes, isConfigured } = this.getSpotifyConfiguration();

    if (!isConfigured) {
      throw new Error("Spotify OAuth is not configured on the server.");
    }

    const destination = redirectTo?.trim() || Bun.env.SPOTIFY_FRONTEND_REDIRECT_URI || DEFAULT_FRONTEND_REDIRECT_URI;
    const state = this.encodeState({ redirectTo: destination });
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      scope: scopes,
      state,
      show_dialog: "true"
    });

    return `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}`;
  }

  static async exchangeSpotifyCodeForTokens(code: string) {
    const { clientId, clientSecret, redirectUri, isConfigured } = this.getSpotifyConfiguration();

    if (!isConfigured) {
      throw new Error("Spotify OAuth is not configured on the server.");
    }

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri
    });

    const response = await fetch(SPOTIFY_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: body.toString()
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Spotify token exchange failed: ${errorText}`);
    }

    return response.json() as Promise<SpotifyTokenResponse>;
  }

  static async fetchSpotifyProfile(accessToken: string) {
    const response = await fetch(SPOTIFY_PROFILE_URL, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Spotify profile fetch failed: ${errorText}`);
    }

    return response.json() as Promise<SpotifyProfileResponse>;
  }

  static decodeState(state: string | null) {
    if (!state) {
      return {
        redirectTo: Bun.env.SPOTIFY_FRONTEND_REDIRECT_URI || DEFAULT_FRONTEND_REDIRECT_URI
      };
    }

    const decoded = Buffer.from(state, "base64url").toString("utf-8");
    const parsed = JSON.parse(decoded) as Partial<SpotifyStatePayload>;

    return {
      redirectTo:
        typeof parsed.redirectTo === "string" && parsed.redirectTo.trim()
          ? parsed.redirectTo
          : Bun.env.SPOTIFY_FRONTEND_REDIRECT_URI || DEFAULT_FRONTEND_REDIRECT_URI
    };
  }

  static buildSpotifySuccessRedirect(
    redirectTo: string,
    tokens: SpotifyTokenResponse,
    profile: SpotifyProfileResponse
  ) {
    const url = new URL(redirectTo);
    url.searchParams.set("spotify", "success");

    const hashParams = new URLSearchParams({
      access_token: tokens.access_token,
      expires_in: String(tokens.expires_in),
      scope: tokens.scope,
      token_type: tokens.token_type,
      spotify_user: profile.display_name || profile.id
    });

    if (tokens.refresh_token) {
      hashParams.set("refresh_token", tokens.refresh_token);
    }

    if (profile.email) {
      hashParams.set("spotify_email", profile.email);
    }

    url.hash = hashParams.toString();
    return url.toString();
  }

  static buildSpotifyErrorRedirect(redirectTo: string, reason: string) {
    const url = new URL(redirectTo);
    url.searchParams.set("spotify", "error");
    url.searchParams.set("reason", reason);
    return url.toString();
  }

  private static encodeState(payload: SpotifyStatePayload) {
    return Buffer.from(JSON.stringify(payload)).toString("base64url");
  }
}
