import { FriendshipHandler } from "../handlers/FriendshipHandler.js";
import { router } from "./router";
import { withAuth, withStreamAuth } from "@middlewares/auth.middleware";

router.post("/api/friends/request", withAuth(FriendshipHandler.sendRequest));
router.get("/api/friends", withAuth(FriendshipHandler.list));
router.post("/api/friends/:id/respond", withAuth(FriendshipHandler.respond));
router.delete("/api/friends/:id", withAuth(FriendshipHandler.remove));
router.get("/api/friends/stream", withStreamAuth(FriendshipHandler.stream));
