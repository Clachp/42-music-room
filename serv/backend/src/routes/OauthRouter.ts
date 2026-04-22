import { OauthHandler } from "../handlers/OauthHandler.js";

export const handleOauthRoutes = async (req: Request, url: URL) => {
  if (req.method === "GET" && url.pathname === "/oauth/spotify/config") {
    return OauthHandler.getSpotifyConfiguration();
  }

  if (req.method === "GET" && url.pathname === "/oauth/spotify/login") {
    return OauthHandler.startSpotifyOauth(url);
  }

  if (req.method === "GET" && url.pathname === "/oauth/spotify/callback") {
    return OauthHandler.handleSpotifyCallback(url);
  }

  return null;
};
