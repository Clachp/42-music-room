import { RoomHandler } from "../handlers/RoomHandler.js";
import { router } from "./router";

router.post("/room", RoomHandler.createRoom);
router.get("/rooms", RoomHandler.getRooms);
router.get("/room", RoomHandler.getRoom);
router.post("/queue", RoomHandler.addTrackToQueue);
router.get("/queue", RoomHandler.getQueue);
router.get("/playback", RoomHandler.getRoomPlayback);
router.post("/playback/play", RoomHandler.startRoomPlayback);
router.post("/playback/next", RoomHandler.playNextRoomTrack);
router.post("/queue/remove", RoomHandler.removeQueueItem);
router.post("/vote", RoomHandler.voteOnQueueItem);
