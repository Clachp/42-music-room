import { GeoHandler } from "../handlers/GeoHandler.js";
import { router } from "./router";
import { withAuth } from "@middlewares/auth.middleware";

router.get("/api/geo/reverse", withAuth(GeoHandler.reverse));
