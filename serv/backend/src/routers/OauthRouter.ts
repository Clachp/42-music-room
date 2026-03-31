import { OauthController } from "../controllers/OauthController.js";

export const handleOauthRoutes = async (req: Request, url: URL) => {
  if (req.method === "GET" && url.pathname === "/oauth/spotify/config") {
    return OauthController.getSpotifyConfiguration();
  }

  if (req.method === "GET" && url.pathname === "/oauth/spotify/login") {
    return OauthController.startSpotifyOauth(url);
  }

  if (req.method === "GET" && url.pathname === "/oauth/spotify/callback") {
    return OauthController.handleSpotifyCallback(url);
  }

  return null;
};
