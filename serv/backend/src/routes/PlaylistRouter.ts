import { PlaylistHandler } from "../handlers/PlaylistHandler.js";
import { router } from "./router";
import { withAuth } from "../middlewares/auth.middleware.js";

router.post("/playlist", withAuth(PlaylistHandler.create));
router.get("/playlists", withAuth(PlaylistHandler.list));
router.get("/playlist/:id", withAuth(PlaylistHandler.get));
router.get("/playlist/:id/stream", withAuth(PlaylistHandler.stream));
router.patch("/playlist/:id", withAuth(PlaylistHandler.update));
router.delete("/playlist/:id", withAuth(PlaylistHandler.remove));
router.post("/playlist/:id/join", withAuth(PlaylistHandler.join));
router.delete("/playlist/:id/leave", withAuth(PlaylistHandler.leave));
router.post("/playlist/:id/members", withAuth(PlaylistHandler.addMember));
router.delete("/playlist/:id/members/:userId", withAuth(PlaylistHandler.removeMember));
router.patch("/playlist/:id/members/:userId", withAuth(PlaylistHandler.updateMemberRole));
router.get("/playlist/:id/tracks", withAuth(PlaylistHandler.getTracks));
router.get("/playlist/:id/tracks/search", withAuth(PlaylistHandler.searchTracks));
router.post("/playlist/:id/tracks", withAuth(PlaylistHandler.addTrack));
router.delete("/playlist/:id/tracks", withAuth(PlaylistHandler.removeTrack));
