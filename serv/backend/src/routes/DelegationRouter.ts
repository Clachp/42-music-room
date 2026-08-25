import { DelegationHandler } from "../handlers/DelegationHandler.js";
import { router } from "./router";
import { withAuth, withStreamAuth } from "@middlewares/auth.middleware";

router.post("/delegation", withAuth(DelegationHandler.create));
router.get("/delegations", withAuth(DelegationHandler.list));
router.get("/delegation/:id", withAuth(DelegationHandler.get));
router.post("/delegation/:id/respond", withAuth(DelegationHandler.respond));
router.post("/delegation/:id/revoke", withAuth(DelegationHandler.revoke));
router.patch("/delegation/:id/role", withAuth(DelegationHandler.updateRole));
router.post("/delegation/:id/action", withAuth(DelegationHandler.action));
router.get("/delegation/:id/stream", withStreamAuth(DelegationHandler.stream));
router.get("/room/:roomId/members", withAuth(DelegationHandler.getRoomMembers));
