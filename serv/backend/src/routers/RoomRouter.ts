import { RouteController } from "../controllers/RouteController.js";

export const handleRoomRoutes = async (req: Request, url: URL) => {
  if (req.method === "POST" && url.pathname === "/room") {
    return RouteController.createRoom(req);
  }

  if (req.method === "GET" && url.pathname === "/rooms") {
    return RouteController.getRooms(url);
  }

  if (req.method === "GET" && url.pathname === "/room") {
    return RouteController.getRoom(url);
  }

  return null;
};
