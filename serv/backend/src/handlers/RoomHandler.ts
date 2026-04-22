import { RoomService } from "../services/RoomService.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

const jsonResponse = (data: unknown, init?: ResponseInit) =>
  Response.json(data, {
    ...init,
    headers: {
      ...corsHeaders,
      ...(init?.headers ?? {})
    }
  });

export class RoomHandler {
  static createRoom = async (req: Request, _params: Record<string, string>) => {
    try {
      const body = await req.json() as Record<string, unknown>;
      const name = typeof body.name === "string" ? body.name : "";
      const ownerId = Number(body.ownerId);
      const isPublic = typeof body.isPublic === "boolean" ? body.isPublic : true;

      if (!name || !ownerId) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      const room = await RoomService.createRoom({ name, ownerId, isPublic });
      return jsonResponse(room);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to create room" }, { status: 500 });
    }
  };

  static getRooms = async (req: Request, _params: Record<string, string>) => {
    try {
      const url = new URL(req.url);
      const userId = Number(url.searchParams.get("userId"));

      if (!userId) {
        return jsonResponse({ error: "Missing userId" }, { status: 400 });
      }

      const rooms = await RoomService.getRoomsForUser(userId);
      return jsonResponse(rooms);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to fetch rooms" }, { status: 500 });
    }
  };

  static getRoom = async (req: Request, _params: Record<string, string>) => {
    try {
      const url = new URL(req.url);
      const userId = Number(url.searchParams.get("userId"));
      const rawRoomId = url.searchParams.get("roomId");
      const roomId = rawRoomId ? Number(rawRoomId) : undefined;

      if (!userId) {
        return jsonResponse({ error: "Missing userId" }, { status: 400 });
      }

      const room = await RoomService.getRoomDetails(userId, roomId);

      if (!room) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      return jsonResponse(room);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to fetch room" }, { status: 500 });
    }
  };

  static addTrackToQueue = async (req: Request, _params: Record<string, string>) => {
    try {
      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      const userId = Number(body.userId);
      const track = body.track as Record<string, unknown> | undefined;

      if (
        !roomId ||
        !userId ||
        !track ||
        typeof track.name !== "string" ||
        typeof track.artist !== "string" ||
        typeof track.album !== "string" ||
        typeof track.path !== "string"
      ) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      const queueItem = await RoomService.addTrackToQueue({
        roomId,
        track: {
          album: track.album,
          artist: track.artist,
          name: track.name,
          path: track.path
        },
        userId
      });

      return jsonResponse(queueItem, { status: 201 });
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to add track to queue" }, { status: 500 });
    }
  };

  static getQueue = async (req: Request, _params: Record<string, string>) => {
    try {
      const url = new URL(req.url);
      const roomId = Number(url.searchParams.get("roomId"));
      const userId = Number(url.searchParams.get("userId"));

      if (!roomId || !userId) {
        return jsonResponse({ error: "Missing roomId or userId" }, { status: 400 });
      }

      const queue = await RoomService.getQueue(roomId, userId);

      if (!queue) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      return jsonResponse(queue);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to fetch queue" }, { status: 500 });
    }
  };

  static getRoomPlayback = async (req: Request, _params: Record<string, string>) => {
    try {
      const url = new URL(req.url);
      const roomId = Number(url.searchParams.get("roomId"));
      const userId = Number(url.searchParams.get("userId"));

      if (!roomId || !userId) {
        return jsonResponse({ error: "Missing roomId or userId" }, { status: 400 });
      }

      const playback = await RoomService.getRoomPlayback({
        roomId,
        userId
      });

      if (!playback) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      return jsonResponse(playback);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to fetch room playback" }, { status: 500 });
    }
  };

  static startRoomPlayback = async (req: Request, _params: Record<string, string>) => {
    try {
      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      const userId = Number(body.userId);

      if (!roomId || !userId) {
        return jsonResponse({ error: "Missing roomId or userId" }, { status: 400 });
      }

      const playback = await RoomService.startRoomPlayback({
        roomId,
        userId
      });

      if (!playback) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      return jsonResponse(playback);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to start room playback" }, { status: 500 });
    }
  };

  static playNextRoomTrack = async (req: Request, _params: Record<string, string>) => {
    try {
      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      const userId = Number(body.userId);

      if (!roomId || !userId) {
        return jsonResponse({ error: "Missing roomId or userId" }, { status: 400 });
      }

      const playback = await RoomService.playNextRoomTrack({
        roomId,
        userId
      });

      if (!playback) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      return jsonResponse(playback);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to advance room playback" }, { status: 500 });
    }
  };

  static voteOnQueueItem = async (req: Request, _params: Record<string, string>) => {
    try {
      const body = await req.json() as Record<string, unknown>;
      const queueItemId = Number(body.queueItemId);
      const userId = Number(body.userId);
      const voteStatus = body.voteStatus;

      if (!queueItemId || !userId || (voteStatus !== "upvote" && voteStatus !== "downvote")) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      const queue = await RoomService.voteOnQueueItem({
        queueItemId,
        userId,
        voteStatus
      });

      if (!queue) {
        return jsonResponse({ error: "Queue item not found" }, { status: 404 });
      }

      return jsonResponse(queue);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to vote on queue item" }, { status: 500 });
    }
  };

  static removeQueueItem = async (req: Request, _params: Record<string, string>) => {
    try {
      const body = await req.json() as Record<string, unknown>;
      const queueItemId = Number(body.queueItemId);
      const userId = Number(body.userId);

      if (!queueItemId || !userId) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      const queue = await RoomService.removeQueueItem({
        queueItemId,
        userId
      });

      if (!queue) {
        return jsonResponse({ error: "Queue item not found" }, { status: 404 });
      }

      return jsonResponse(queue);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to remove queue item" }, { status: 500 });
    }
  };
}
