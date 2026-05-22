import { OauthHandler } from "../handlers/OauthHandler.js";
import { router } from "./router";

router.get("/oauth/spotify/config", OauthHandler.getSpotifyConfiguration);
router.get("/oauth/spotify/login", OauthHandler.startSpotifyOauth);
router.get("/oauth/spotify/callback", OauthHandler.handleSpotifyCallback);
router.get("/oauth/google/login", OauthHandler.startGoogleOauth);
router.get("/oauth/google/callback", OauthHandler.handleGoogleCallback);
