import { RouteController } from "../controllers/RoomController.js";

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

  if (req.method === "POST" && url.pathname === "/queue") {
    return RouteController.addTrackToQueue(req);
  }

  if (req.method === "GET" && url.pathname === "/queue") {
    return RouteController.getQueue(url);
  }

  if (req.method === "GET" && url.pathname === "/playback") {
    return RouteController.getRoomPlayback(url);
  }

  if (req.method === "POST" && url.pathname === "/playback/play") {
    return RouteController.startRoomPlayback(req);
  }

  if (req.method === "POST" && url.pathname === "/playback/next") {
    return RouteController.playNextRoomTrack(req);
  }

  if (req.method === "POST" && url.pathname === "/playback/previous") {
    return RouteController.playPreviousRoomTrack(req);
  }

  if (req.method === "POST" && url.pathname === "/queue/remove") {
    return RouteController.removeQueueItem(req);
  }

  if (req.method === "POST" && url.pathname === "/vote") {
    return RouteController.voteOnQueueItem(req);
  }

  return null;
};
