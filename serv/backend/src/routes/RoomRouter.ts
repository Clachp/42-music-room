import { RoomHandler } from "../handlers/RoomHandler.js";

export const handleRoomRoutes = async (req: Request, url: URL) => {
  if (req.method === "POST" && url.pathname === "/room") {
    return RoomHandler.createRoom(req);
  }

  if (req.method === "GET" && url.pathname === "/rooms") {
    return RoomHandler.getRooms(url);
  }

  if (req.method === "GET" && url.pathname === "/room") {
    return RoomHandler.getRoom(url);
  }

  if (req.method === "POST" && url.pathname === "/queue") {
    return RoomHandler.addTrackToQueue(req);
  }

  if (req.method === "GET" && url.pathname === "/queue") {
    return RoomHandler.getQueue(url);
  }

  if (req.method === "GET" && url.pathname === "/playback") {
    return RoomHandler.getRoomPlayback(url);
  }

  if (req.method === "POST" && url.pathname === "/playback/play") {
    return RoomHandler.startRoomPlayback(req);
  }

  if (req.method === "POST" && url.pathname === "/playback/next") {
    return RoomHandler.playNextRoomTrack(req);
  }

  if (req.method === "POST" && url.pathname === "/queue/remove") {
    return RoomHandler.removeQueueItem(req);
  }

  if (req.method === "POST" && url.pathname === "/vote") {
    return RoomHandler.voteOnQueueItem(req);
  }

  return null;
};
