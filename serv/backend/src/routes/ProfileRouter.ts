import { ProfileHandler } from "../handlers/ProfileHandler.js";
import { router } from "./router";
import { withAuth } from "@middlewares/auth.middleware";
import { withBody } from "@middlewares/validate.body.middleware";
import profileSchemas from "@shared/validations/profile.schema";

router.get("/api/users/:id/profile", withAuth(ProfileHandler.get));
router.put("/api/users/:id/profile", withAuth(withBody(profileSchemas.updateProfile, ProfileHandler.update)));
router.get("/api/spotify/top-artists", withAuth(ProfileHandler.getTopArtists));
