const SPOTIFY_AUTHORIZE_URL = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_PROFILE_URL = "https://api.spotify.com/v1/me";
const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_PROFILE_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const DEFAULT_SCOPES = [
  "user-read-email",
  "user-read-private",
  "user-top-read",
  "playlist-read-private",
  "playlist-modify-private",
  "playlist-modify-public",
  "user-read-currently-playing",
  "user-read-playback-state",
  "user-modify-playback-state"
].join(" ");
const ACCESS_TOKEN_MAX_AGE = 15 * 60; // 15 minutes (seconds), mirrors AuthService/AuthHandler
const DEFAULT_FRONTEND_REDIRECT_URI = "http://localhost:5173/home?modal=user-settings";
const DEFAULT_GOOGLE_FRONTEND_REDIRECT_URI = "http://localhost:5173/home";
const DEFAULT_GOOGLE_SCOPES = "openid email profile";

type SpotifyStatePayload = {
  redirectTo: string;
  userId?: string;
};

type OauthStatePayload = {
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

type GoogleTokenResponse = {
  access_token: string;
  expires_in: number;
  id_token?: string;
  refresh_token?: string;
  scope: string;
  token_type: string;
};

type GoogleProfileResponse = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  given_name?: string;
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

  static getGoogleConfiguration() {
    const clientId = Bun.env.GOOGLE_CLIENT_ID ?? "";
    const clientSecret = Bun.env.GOOGLE_CLIENT_SECRET ?? "";
    const redirectUri =
      Bun.env.GOOGLE_REDIRECT_URI ?? "http://localhost:4000/oauth/google/callback";
    const scopes = Bun.env.GOOGLE_SCOPES ?? DEFAULT_GOOGLE_SCOPES;

    return {
      clientId,
      clientSecret,
      redirectUri,
      scopes,
      isConfigured: !!clientId && !!clientSecret
    };
  }

  static buildGoogleAuthorizationUrl(redirectTo?: string) {
    const { clientId, redirectUri, scopes, isConfigured } = this.getGoogleConfiguration();

    if (!isConfigured) {
      throw new Error("Google OAuth is not configured on the server.");
    }

    const destination =
      redirectTo?.trim() || Bun.env.GOOGLE_FRONTEND_REDIRECT_URI || DEFAULT_GOOGLE_FRONTEND_REDIRECT_URI;
    const state = this.encodeState({ redirectTo: destination });
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      scope: scopes,
      state,
      access_type: "offline",
      prompt: "select_account"
    });

    return `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`;
  }

  static async exchangeGoogleCodeForTokens(code: string) {
    const { clientId, clientSecret, redirectUri, isConfigured } = this.getGoogleConfiguration();

    if (!isConfigured) {
      throw new Error("Google OAuth is not configured on the server.");
    }

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri
    });

    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: body.toString()
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Google token exchange failed: ${errorText}`);
    }

    return response.json() as Promise<GoogleTokenResponse>;
  }

  static async fetchGoogleProfile(accessToken: string) {
    const response = await fetch(GOOGLE_PROFILE_URL, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Google profile fetch failed: ${errorText}`);
    }

    return response.json() as Promise<GoogleProfileResponse>;
  }

  static decodeGoogleState(state: string | null) {
    return this.decodeOauthState(
      state,
      Bun.env.GOOGLE_FRONTEND_REDIRECT_URI || DEFAULT_GOOGLE_FRONTEND_REDIRECT_URI
    );
  }

  static buildGoogleErrorRedirect(redirectTo: string, reason: string) {
    const url = new URL(redirectTo);
    url.searchParams.set("google", "error");
    url.searchParams.set("reason", reason);
    return url.toString();
  }

  // Used when redirectTo is the app's custom scheme (native/Capacitor) rather
  // than an http(s) origin: the session cookies set for the web flow can't
  // reach the app's WebView, so the tokens ride in the redirect URL hash
  // instead, mirroring buildSpotifySuccessRedirect.
  static buildGoogleSuccessRedirect(redirectTo: string, accessToken: string, refreshToken: string) {
    const url = new URL(redirectTo);
    url.searchParams.set("google", "success");

    const hashParams = new URLSearchParams({
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: String(ACCESS_TOKEN_MAX_AGE),
      token_type: "Bearer"
    });

    url.hash = hashParams.toString();
    return url.toString();
  }

  static buildSpotifyAuthorizationUrl(redirectTo?: string, userId?: string) {
    const { clientId, redirectUri, scopes, isConfigured } = this.getSpotifyConfiguration();

    if (!isConfigured) {
      throw new Error("Spotify OAuth is not configured on the server.");
    }

    const destination = redirectTo?.trim() || Bun.env.SPOTIFY_FRONTEND_REDIRECT_URI || DEFAULT_FRONTEND_REDIRECT_URI;
    const state = this.encodeState({ redirectTo: destination, ...(userId ? { userId } : {}) });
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

  static async refreshSpotifyAccessToken(refreshToken: string) {
    const { clientId, clientSecret, isConfigured } = this.getSpotifyConfiguration();

    if (!isConfigured) {
      throw new Error("Spotify OAuth is not configured on the server.");
    }

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken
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
      throw new Error(`Spotify token refresh failed: ${errorText}`);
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
        redirectTo: Bun.env.SPOTIFY_FRONTEND_REDIRECT_URI || DEFAULT_FRONTEND_REDIRECT_URI,
        userId: undefined as string | undefined
      };
    }

    const decoded = Buffer.from(state, "base64url").toString("utf-8");
    const parsed = JSON.parse(decoded) as Partial<SpotifyStatePayload>;

    return {
      redirectTo:
        typeof parsed.redirectTo === "string" && parsed.redirectTo.trim()
          ? parsed.redirectTo
          : Bun.env.SPOTIFY_FRONTEND_REDIRECT_URI || DEFAULT_FRONTEND_REDIRECT_URI,
      userId: typeof parsed.userId === "string" ? parsed.userId : undefined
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

  private static decodeOauthState(state: string | null, fallbackRedirectTo: string) {
    if (!state) {
      return {
        redirectTo: fallbackRedirectTo
      };
    }

    const decoded = Buffer.from(state, "base64url").toString("utf-8");
    const parsed = JSON.parse(decoded) as Partial<OauthStatePayload>;

    return {
      redirectTo:
        typeof parsed.redirectTo === "string" && parsed.redirectTo.trim()
          ? parsed.redirectTo
          : fallbackRedirectTo
    };
  }

  private static encodeState(payload: SpotifyStatePayload | OauthStatePayload) {
    return Buffer.from(JSON.stringify(payload)).toString("base64url");
  }
}
