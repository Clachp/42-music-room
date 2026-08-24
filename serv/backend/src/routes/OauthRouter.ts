import { OauthHandler } from "../handlers/OauthHandler.js";
import { router } from "./router";
import { withAuth } from "../middlewares/auth.middleware.js";

router.get("/oauth/spotify/config", OauthHandler.getSpotifyConfiguration);
router.get("/oauth/spotify/login", OauthHandler.startSpotifyOauth);
router.get("/oauth/spotify/callback", OauthHandler.handleSpotifyCallback);
router.post("/oauth/spotify/disconnect", withAuth(OauthHandler.disconnectSpotify));
router.get("/oauth/spotify/verify", withAuth(OauthHandler.verifySpotifyConnection));
router.get("/oauth/google/login", OauthHandler.startGoogleOauth);
router.get("/oauth/google/callback", OauthHandler.handleGoogleCallback);
