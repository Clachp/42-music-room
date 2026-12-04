import { PlaylistService } from "@services/PlaylistService";
import type { SpotifySearchType } from "@services/SpotifyService";
import { getUser } from "@middlewares/auth.middleware";
import { handleError, BadRequestError, AuthenticationError, ForbiddenError, NotFoundError } from "@lib/errors";
import { json } from "@lib/response";
import { addPlaylistTrackSchema, reorderPlaylistTrackSchema, removePlaylistTrackSchema } from "@shared/validations/playlist.schema";
import { PlaylistAccessPolicy } from "../modules/playlist/domain/PlaylistAccessPolicy";
import { AddTrackToPlaylist } from "../modules/playlist/application/AddTrackToPlaylist";
import { ReorderTrack } from "../modules/playlist/application/ReorderTrack";
import { RemoveTrack } from "../modules/playlist/application/RemoveTrack";
import { PrismaPlaylistRepository } from "../modules/playlist/infrastructure/PrismaPlaylistRepository";

const encoder = new TextEncoder();
const VALID_SEARCH_TYPES: SpotifySearchType[] = ["artist", "album", "track"];

// Composition root for the hexagonal playlist module
const playlistRepo = new PrismaPlaylistRepository();
const addTrackToInstance = new AddTrackToPlaylist(playlistRepo);
const reorderTrackInstance = new ReorderTrack(playlistRepo);
const removeTrackInstance = new RemoveTrack(playlistRepo);

function requireUser(req: Request) {
  const user = getUser(req);
  if (!user) throw new AuthenticationError();
  return user;
}

function parsePlaylistId(params: Record<string, string>): number {
  const id = Number(params["id"]);
  if (isNaN(id)) throw new BadRequestError("Invalid playlist id");
  return id;
}

export class PlaylistHandler {
  static create = async (req: Request): Promise<Response> => {
    try {
      const user = requireUser(req);
      const body = (await req.json()) as Record<string, unknown>;
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const isPublic = typeof body.isPublic === "boolean" ? body.isPublic : true;

      if (!name) throw new BadRequestError("Missing name");

      const playlist = await PlaylistService.createPlaylist(user.id, name, isPublic);
      return json(playlist, 201);
    } catch (err) {
      return handleError(err);
    }
  };

  static list = async (req: Request): Promise<Response> => {
    try {
      const user = requireUser(req);
      const playlists = await PlaylistService.getPlaylists(user.id);
      return json({ playlists });
    } catch (err) {
      return handleError(err);
    }
  };

  static get = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const playlist = await PlaylistService.getPlaylist(user.id, id);
      return json(playlist);
    } catch (err) {
      return handleError(err);
    }
  };

  static update = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);

      const body = (await req.json()) as Record<string, unknown>;
      const data: { name?: string; isPublic?: boolean } = {};
      if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
      if (typeof body.isPublic === "boolean") data.isPublic = body.isPublic;

      if (Object.keys(data).length === 0) throw new BadRequestError("Nothing to update");

      const playlist = await PlaylistService.updatePlaylist(user.id, id, data);
      return json(playlist);
    } catch (err) {
      return handleError(err);
    }
  };

  static remove = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const result = await PlaylistService.deletePlaylist(user.id, id);
      return json(result);
    } catch (err) {
      return handleError(err);
    }
  };

  static join = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const member = await PlaylistService.joinPlaylist(user.id, id);
      return json(member, 201);
    } catch (err) {
      return handleError(err);
    }
  };

  static leave = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const result = await PlaylistService.leavePlaylist(user.id, id);
      return json(result);
    } catch (err) {
      return handleError(err);
    }
  };

  static addMember = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);

      const body = (await req.json()) as Record<string, unknown>;
      const targetUserId = typeof body.userId === "string" ? body.userId : null;
      const role = body.role === "EDITOR" ? "EDITOR" : "VIEWER";

      if (!targetUserId) throw new BadRequestError("Missing userId");

      const member = await PlaylistService.addMember(user.id, id, targetUserId, role);
      return json(member, 201);
    } catch (err) {
      return handleError(err);
    }
  };

  static removeMember = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const targetUserId = params["userId"];
      if (!targetUserId) throw new BadRequestError("Missing userId");

      const result = await PlaylistService.removeMember(user.id, id, targetUserId);
      return json(result);
    } catch (err) {
      return handleError(err);
    }
  };

  static updateMemberRole = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const targetUserId = params["userId"];
      if (!targetUserId) throw new BadRequestError("Missing userId");

      const body = (await req.json()) as Record<string, unknown>;
      const role = body.role;
      if (role !== "VIEWER" && role !== "EDITOR") {
        throw new BadRequestError("Invalid role. Must be VIEWER or EDITOR");
      }

      const member = await PlaylistService.updateMemberRole(user.id, id, targetUserId, role);
      return json(member);
    } catch (err) {
      return handleError(err);
    }
  };

  static getTracks = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const tracks = await PlaylistService.getTracks(user.id, id);
      return json(tracks);
    } catch (err) {
      return handleError(err);
    }
  };

  static searchTracks = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);

      const url = new URL(req.url);
      const query = url.searchParams.get("query")?.trim() ?? "";
      if (!query) throw new BadRequestError("Missing query");

      const typesParam = url.searchParams.get("types");
      const types = typesParam
        ? typesParam.split(",").filter((type): type is SpotifySearchType =>
            VALID_SEARCH_TYPES.includes(type as SpotifySearchType)
          )
        : (["track"] as SpotifySearchType[]);

      const limitParam = Number(url.searchParams.get("limit"));
      const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 10;

      const results = await PlaylistService.searchTracks(user.id, id, query, types, limit);
      return json(results);
    } catch (err) {
      return handleError(err);
    }
  };

  static getAlbumTracks = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const albumId = params["albumId"];
      if (!albumId) throw new BadRequestError("Missing albumId");

      const tracks = await PlaylistService.getAlbumTracks(user.id, id, albumId);
      return json(tracks);
    } catch (err) {
      return handleError(err);
    }
  };

  // Hexagonal Use Cases (Zod Validation + Domain Rules)
  static addTrack = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const payload = addPlaylistTrackSchema.parse(await req.json());

      const result = await addTrackToInstance.execute({
        playlistId: id,
        requesterId: user.id,
        ...payload,
      });
      PlaylistService.broadcast(id, { type: "tracks_updated", version: result.newVersion });

      return json(result, 201);
    } catch (err) {
      return handleError(err);
    }
  };

  static reorderTrack = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const payload = reorderPlaylistTrackSchema.parse(await req.json());

      const result = await reorderTrackInstance.execute({
        playlistId: id,
        requesterId: user.id,
        ...payload,
      });
      PlaylistService.broadcast(id, { type: "tracks_updated", version: result.newVersion });
      
      return json(result);
    } catch (err) {
      return handleError(err);
    }
  };

  static removeTrack = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);
      const payload = removePlaylistTrackSchema.parse(await req.json());

      const result = await removeTrackInstance.execute({
        playlistId: id,
        requesterId: user.id,
        ...payload,
      });
      PlaylistService.broadcast(id, { type: "tracks_updated", version: result.newVersion });
      
      return json(result);
    } catch (err) {
      return handleError(err);
    }
  };

  // Real-time SSE Stream (IDOR Vulnerability Fixed)
  static stream = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = requireUser(req);
      const id = parsePlaylistId(params);

      const playlist = await playlistRepo.findById(id);
      if (!playlist) {
        throw new NotFoundError("Playlist");
      }

      const canRead = PlaylistAccessPolicy.canRead({
        playlist,
        requesterId: user.id,
      });
      if (!canRead) {
        throw new ForbiddenError("Access denied to private playlist stream");
      }

      let unsubscribe = () => {};
      let heartbeatId: ReturnType<typeof setInterval> | null = null;

      const stream = new ReadableStream({
        start(controller) {
          const send = (payload: string) => {
            controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
          };

          unsubscribe = PlaylistService.subscribe(id, { send });

          heartbeatId = setInterval(() => {
            controller.enqueue(encoder.encode(`: heartbeat\n\n`));
          }, 15_000);

          req.signal.addEventListener("abort", () => {
            if (heartbeatId) clearInterval(heartbeatId);
            unsubscribe();
            controller.close();
          });
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*",
        },
      });
    } catch (err) {
      return handleError(err);
    }
  };
}