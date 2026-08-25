import { RoomService } from "@services/RoomService";
import { SpotifyService } from "@services/SpotifyService";
import { DelegationService } from "@services/DelegationService";
import { getUser } from "@middlewares/auth.middleware";
import { handleError } from "@lib/errors";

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
  private static async broadcastRoomState(roomId: number, delayMs = 0) {
    if (delayMs > 0) {
      setTimeout(() => {
        void RoomService.broadcastRoomState(roomId);
      }, delayMs);
      return;
    }

    await RoomService.broadcastRoomState(roomId);
  }

  private static broadcastPlaybackUpdate(roomId: number) {
    void this.broadcastRoomState(roomId, 0);
    void this.broadcastRoomState(roomId, 1000);
    void this.broadcastRoomState(roomId, 2500);
    void this.broadcastRoomState(roomId, 4000);
  }

  static createRoom = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const name = typeof body.name === "string" ? body.name : "";
      const ownerId = user.id;
      const isPublic = typeof body.isPublic === "boolean" ? body.isPublic : true;
      const votingMode = (body.votingMode === "EVERYONE" || body.votingMode === "INVITED" || body.votingMode === "PRESENT")
        ? body.votingMode
        : "EVERYONE";
      const eventLocation = typeof body.eventLocation === "string" ? body.eventLocation : null;
      const eventLatitude = typeof body.eventLatitude === "number" ? body.eventLatitude : null;
      const eventLongitude = typeof body.eventLongitude === "number" ? body.eventLongitude : null;
      const eventStartDate = typeof body.eventStartDate === "string" ? body.eventStartDate : null;
      const eventEndDate = typeof body.eventEndDate === "string" ? body.eventEndDate : null;

      const spotifySession =
        body.spotifySession && typeof body.spotifySession === "object"
          ? body.spotifySession as Record<string, unknown>
          : null;

      if (
        !name ||
        !spotifySession ||
        typeof spotifySession.accessToken !== "string" ||
        typeof spotifySession.expiresAt !== "number" ||
        typeof spotifySession.scope !== "string" ||
        typeof spotifySession.tokenType !== "string"
      ) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      const devices = await SpotifyService.getUserDevices(ownerId).catch(() => []);
      if (!devices || devices.length === 0) {
        return jsonResponse(
          { error: "You need to open a spotify player in order to create a room", code: "NO_CONNECTED_DEVICE" },
          { status: 400 }
        );
      }

      const room = await RoomService.createRoom({
        name,
        ownerId,
        isPublic,
        votingMode,
        eventLocation,
        eventLatitude,
        eventLongitude,
        eventStartDate,
        eventEndDate,
        spotifySession: {
          accessToken: spotifySession.accessToken,
          expiresAt: spotifySession.expiresAt,
          scope: spotifySession.scope,
          tokenType: spotifySession.tokenType,
          ...(typeof spotifySession.refreshToken === "string"
            ? { refreshToken: spotifySession.refreshToken }
            : {})
        }
      });
      return jsonResponse(room);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to create room" }, { status: 500 });
    }
  };

  static getSpotifyUserDevices = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const devices = await SpotifyService.getUserDevices(user.id);
      return jsonResponse({ devices });
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to fetch Spotify devices" },
        { status: 500 }
      );
    }
  };

  static getRooms = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const rooms = await RoomService.getRoomsForUser(user.id);
      return jsonResponse(rooms);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to fetch rooms" }, { status: 500 });
    }
  };

  static joinRoom = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      if (!roomId || Number.isNaN(roomId)) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      const result = await DelegationService.joinPublicRoom(user.id, roomId);
      await this.broadcastRoomState(roomId);
      return jsonResponse(result);
    } catch (error) {
      return handleError(error);
    }
  };

  static updateSettings = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      if (!roomId || Number.isNaN(roomId)) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      const isPublic = typeof body.isPublic === "boolean" ? body.isPublic : undefined;
      const votingMode = (body.votingMode === "EVERYONE" || body.votingMode === "INVITED" || body.votingMode === "PRESENT")
        ? body.votingMode
        : undefined;
      const eventLocation = typeof body.eventLocation === "string" || body.eventLocation === null ? body.eventLocation : undefined;
      const eventLatitude = typeof body.eventLatitude === "number" || body.eventLatitude === null ? body.eventLatitude : undefined;
      const eventLongitude = typeof body.eventLongitude === "number" || body.eventLongitude === null ? body.eventLongitude : undefined;
      const eventStartDate = typeof body.eventStartDate === "string" || body.eventStartDate === null ? body.eventStartDate : undefined;
      const eventEndDate = typeof body.eventEndDate === "string" || body.eventEndDate === null ? body.eventEndDate : undefined;

      const room = await RoomService.updateRoomSettings(user.id, roomId, {
        isPublic,
        votingMode,
        eventLocation,
        eventLatitude,
        eventLongitude,
        eventStartDate,
        eventEndDate
      });
      await this.broadcastRoomState(roomId);
      return jsonResponse(room);
    } catch (error) {
      return handleError(error);
    }
  };

  static updateVisibility = async (req: Request, params: Record<string, string>) => {
    return this.updateSettings(req, params);
  };

  static getRoom = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const url = new URL(req.url);
      const rawRoomId = url.searchParams.get("roomId");
      const roomId = rawRoomId ? Number(rawRoomId) : undefined;

      if (!user.id) {
        return jsonResponse({ error: "Missing userId" }, { status: 400 });
      }

      if (roomId && user.id) {
        const liveState = await RoomService.getRoomLiveState(roomId, user.id);
        if (liveState) {
          return jsonResponse(liveState);
        }
      }

      const room = await RoomService.getRoomDetails(user.id, roomId);

      if (!room) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      return jsonResponse(room);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to fetch room" }, { status: 500 });
    }
  };

  static getRoomStream = async (req: Request, _params: Record<string, string>) => {
    const user = getUser(req);
    if (!user) {
      return jsonResponse({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const roomId = Number(url.searchParams.get("roomId"));

    if (!roomId) {
      return jsonResponse({ error: "Missing roomId" }, { status: 400 });
    }

    const roomState = await RoomService.getRoomLiveState(roomId, user.id);

    if (!roomState) {
      return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
    }

    let unsubscribe = () => {};
    let heartbeatId: ReturnType<typeof setInterval> | null = null;
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      start(controller) {
        const send = (payload: string) => {
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
        };

        unsubscribe = RoomService.subscribeToRoom(roomId, user.id, send);
        send(JSON.stringify(roomState));

        heartbeatId = setInterval(() => {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        }, 15_000);

        req.signal.addEventListener("abort", () => {
          if (heartbeatId) {
            clearInterval(heartbeatId);
          }
          unsubscribe();
          controller.close();
        });
      },
      cancel() {
        if (heartbeatId) {
          clearInterval(heartbeatId);
        }
        unsubscribe();
      }
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "Content-Type": "text/event-stream",
        "X-Accel-Buffering": "no"
      }
    });
  };

  static addTrackToQueue = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      const track = body.track as Record<string, unknown> | undefined;

      if (
        !roomId ||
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
        userId: user.id
      });

      await this.broadcastRoomState(roomId);
      return jsonResponse(queueItem, { status: 201 });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : "Failed to add track to queue";
      return jsonResponse({ error: message }, { status: 400 });
    }
  };

  static getQueue = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const url = new URL(req.url);
      const rawRoomId = url.searchParams.get("roomId");

      if (!rawRoomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      const roomId = Number(rawRoomId);

      if (!Number.isInteger(roomId) || roomId <= 0) {
        return jsonResponse({ error: "Invalid roomId" }, { status: 400 });
      }

      const queue = await RoomService.getQueue(roomId, user.id);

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
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const url = new URL(req.url);
      const roomId = Number(url.searchParams.get("roomId"));

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      const playback = await RoomService.getRoomPlayback({
        roomId,
        userId: user.id
      });

      if (!playback) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      await this.broadcastRoomState(roomId);
      return jsonResponse(playback);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to fetch room playback" }, { status: 500 });
    }
  };

  static startRoomPlayback = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      const playback = await RoomService.startRoomPlayback({
        roomId,
        userId: user.id
      });

      if (!playback) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      this.broadcastPlaybackUpdate(roomId);
      return jsonResponse(playback);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to start room playback" }, { status: 500 });
    }
  };

  static playNextRoomTrack = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      const playback = await RoomService.playNextRoomTrack({
        roomId,
        userId: user.id
      });

      if (!playback) {
        return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
      }

      this.broadcastPlaybackUpdate(roomId);
      return jsonResponse(playback);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to advance room playback" }, { status: 500 });
    }
  };

  static voteOnQueueItem = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const queueItemId = Number(body.queueItemId);
      const voteStatus = body.voteStatus;
      const queueItem = await RoomService.getQueueItemRoomId(queueItemId);

      if (!queueItemId || (voteStatus !== "upvote" && voteStatus !== "downvote")) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      const queue = await RoomService.voteOnQueueItem({
        queueItemId,
        userId: user.id,
        voteStatus
      });

      if (!queue) {
        return jsonResponse({ error: "Queue item not found" }, { status: 404 });
      }

      if (queueItem?.roomId) {
        await this.broadcastRoomState(queueItem.roomId);
      }

      return jsonResponse(queue);
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : "Failed to vote on queue item";
      return jsonResponse({ error: message }, { status: 400 });
    }
  };

  static updateLiveLocation = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      RoomService.setLiveLocation(user.id, latitude, longitude);

      return jsonResponse({ ok: true });
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to update live location" }, { status: 400 });
    }
  };

  static removeQueueItem = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const queueItemId = Number(body.queueItemId);
      const queueItem = await RoomService.getQueueItemRoomId(queueItemId);

      if (!queueItemId) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      const queue = await RoomService.removeQueueItem({
        queueItemId,
        userId: user.id
      });

      if (!queue) {
        return jsonResponse({ error: "Queue item not found" }, { status: 404 });
      }

      if (queueItem?.roomId) {
        await this.broadcastRoomState(queueItem.roomId);
      }

      return jsonResponse(queue);
    } catch (error) {
      console.error(error);
      return jsonResponse({ error: "Failed to remove queue item" }, { status: 500 });
    }
  };

  static searchSpotify = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const url = new URL(req.url);
      const roomId = Number(url.searchParams.get("roomId"));
      const query = url.searchParams.get("query")?.trim() ?? "";
      const types = (url.searchParams.get("types") ?? "")
        .split(",")
        .map((type) => type.trim())
        .filter((type): type is "album" | "artist" | "track" =>
          type === "album" || type === "artist" || type === "track"
        );
      const limit = Number(url.searchParams.get("limit") ?? "10");

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      if (!query || types.length === 0) {
        return jsonResponse({ error: "Missing query or types" }, { status: 400 });
      }

      const results = await SpotifyService.search({ roomId, userId: user.id }, query, types, limit);
      return jsonResponse(results);
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to search Spotify" },
        { status: 500 }
      );
    }
  };

  static getSpotifyAlbumTracks = async (req: Request, params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const url = new URL(req.url);
      const roomId = Number(url.searchParams.get("roomId"));
      const albumId = params.albumId;

      if (!roomId || !albumId) {
        return jsonResponse({ error: "Missing roomId or albumId" }, { status: 400 });
      }

      const tracks = await SpotifyService.getAlbumTracks({ roomId, userId: user.id }, albumId);
      return jsonResponse(tracks);
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to fetch Spotify album tracks" },
        { status: 500 }
      );
    }
  };

  static getSpotifyCurrentPlayback = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const url = new URL(req.url);
      const roomId = Number(url.searchParams.get("roomId"));

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      const playback = await SpotifyService.getCurrentlyPlaying({ roomId, userId: user.id });
      return jsonResponse(playback);
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to fetch Spotify playback" },
        { status: 500 }
      );
    }
  };

  static playSpotify = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      const positionMs =
        typeof body.positionMs === "number" && Number.isFinite(body.positionMs)
          ? body.positionMs
          : undefined;
      const uris = Array.isArray(body.uris)
        ? body.uris.filter((uri): uri is string => typeof uri === "string")
        : undefined;

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      if (!(await RoomService.canControlRoomPlayback(roomId, user.id))) {
        return jsonResponse({ error: "You must be HOST or COHOST to control the player" }, { status: 403 });
      }

      await SpotifyService.play({
        roomId,
        userId: user.id,
        ...(typeof positionMs === "number" ? { positionMs } : {}),
        ...(uris ? { uris } : {})
      });

      const firstUri = uris?.[0];
      if (firstUri) {
        RoomService.registerActiveTrack(roomId, firstUri);
      }

      this.broadcastPlaybackUpdate(roomId);
      return jsonResponse({ ok: true });
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to play Spotify playback" },
        { status: 500 }
      );
    }
  };

  static pauseSpotify = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      if (!(await RoomService.canControlRoomPlayback(roomId, user.id))) {
        return jsonResponse({ error: "You must be HOST or COHOST to control the player" }, { status: 403 });
      }

      await SpotifyService.pause({ roomId, userId: user.id });
      this.broadcastPlaybackUpdate(roomId);
      await this.broadcastRoomState(roomId);
      await this.broadcastRoomState(roomId, 1_000);
      return jsonResponse({ ok: true });
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to pause Spotify playback" },
        { status: 500 }
      );
    }
  };

  static getVolumeSpotify = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const url = new URL(req.url);
      const roomId = Number(url.searchParams.get("roomId"));
      if (!roomId) return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      const volume = await SpotifyService.getVolume({ roomId, userId: user.id });
      return jsonResponse({ volume_percent: volume });
    } catch (error) {
      console.error(error);
      return jsonResponse({ volume_percent: null });
    }
  };

  static setVolumeSpotify = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);
      const volumePercent = Number(body.volumePercent);

      if (!roomId || isNaN(volumePercent)) {
        return jsonResponse({ error: "Missing fields" }, { status: 400 });
      }

      if (!(await RoomService.canControlRoomPlayback(roomId, user.id))) {
        return jsonResponse({ error: "You must be HOST or COHOST to control the player" }, { status: 403 });
      }

      await SpotifyService.setVolume({ roomId, userId: user.id }, volumePercent);
      return jsonResponse({ ok: true });
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to set volume" },
        { status: 500 }
      );
    }
  };

  static nextSpotify = async (req: Request, _params: Record<string, string>) => {
    try {
      const user = getUser(req);
      if (!user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const body = await req.json() as Record<string, unknown>;
      const roomId = Number(body.roomId);

      if (!roomId) {
        return jsonResponse({ error: "Missing roomId" }, { status: 400 });
      }

      if (!(await RoomService.canControlRoomPlayback(roomId, user.id))) {
        return jsonResponse({ error: "You must be HOST or COHOST to control the player" }, { status: 403 });
      }

      await SpotifyService.next({ roomId, userId: user.id });
      this.broadcastPlaybackUpdate(roomId);
      await this.broadcastRoomState(roomId);
      await this.broadcastRoomState(roomId, 1_000);
      return jsonResponse({ ok: true });
    } catch (error) {
      console.error(error);
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to skip Spotify playback" },
        { status: 500 }
      );
    }
  };
}
