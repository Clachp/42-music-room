import { PlaylistService } from "@services/PlaylistService";
import type { SpotifySearchType } from "@services/SpotifyService";
import { getUser } from "@middlewares/auth.middleware";
import { handleError, BadRequestError, AuthenticationError } from "@lib/errors";
import { json } from "@lib/response";

const encoder = new TextEncoder();
const VALID_SEARCH_TYPES: SpotifySearchType[] = ["artist", "album", "track"];

export class PlaylistHandler {
  static create = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const body = await req.json() as Record<string, unknown>;
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const isPublic = typeof body.isPublic === "boolean" ? body.isPublic : true;

      if (!name) throw new BadRequestError("Missing name");

      const playlist = await PlaylistService.createPlaylist(user.id, name, isPublic);
      return json(playlist, 201);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static list = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const playlists = await PlaylistService.getPlaylists(user.id);
      return json({ playlists });
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static get = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const playlist = await PlaylistService.getPlaylist(user.id, id);
      return json(playlist);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static update = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const body = await req.json() as Record<string, unknown>;
      const data: { name?: string; isPublic?: boolean } = {};
      if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
      if (typeof body.isPublic === "boolean") data.isPublic = body.isPublic;

      if (Object.keys(data).length === 0) throw new BadRequestError("Nothing to update");

      const playlist = await PlaylistService.updatePlaylist(user.id, id, data);
      return json(playlist);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static remove = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const result = await PlaylistService.deletePlaylist(user.id, id);
      return json(result);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static join = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const member = await PlaylistService.joinPlaylist(user.id, id);
      return json(member, 201);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static leave = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const result = await PlaylistService.leavePlaylist(user.id, id);
      return json(result);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static addMember = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const body = await req.json() as Record<string, unknown>;
      const targetUserId = typeof body.userId === "string" ? body.userId : null;
      const role = body.role === "EDITOR" ? "EDITOR" : "VIEWER";

      if (!targetUserId) throw new BadRequestError("Missing userId");

      const member = await PlaylistService.addMember(user.id, id, targetUserId, role);
      return json(member, 201);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static removeMember = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      const targetUserId = params["userId"];
      if (isNaN(id) || !targetUserId) throw new BadRequestError("Invalid playlist id or userId");

      const result = await PlaylistService.removeMember(user.id, id, targetUserId);
      return json(result);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static updateMemberRole = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      const targetUserId = params["userId"];
      if (isNaN(id) || !targetUserId) throw new BadRequestError("Invalid playlist id or userId");

      const body = await req.json() as Record<string, unknown>;
      const role = body.role;
      if (role !== "VIEWER" && role !== "EDITOR") {
        throw new BadRequestError("Invalid role. Must be VIEWER or EDITOR");
      }

      const member = await PlaylistService.updateMemberRole(user.id, id, targetUserId, role);
      return json(member);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static getTracks = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const tracks = await PlaylistService.getTracks(user.id, id);
      return json(tracks);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static searchTracks = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const url = new URL(req.url);
      const query = url.searchParams.get("query")?.trim() ?? "";
      if (!query) throw new BadRequestError("Missing query");

      const typesParam = url.searchParams.get("types");
      const types = typesParam
        ? typesParam.split(",").filter((type): type is SpotifySearchType =>
            VALID_SEARCH_TYPES.includes(type as SpotifySearchType))
        : ["track"] as SpotifySearchType[];

      const limitParam = Number(url.searchParams.get("limit"));
      const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 10;

      const results = await PlaylistService.searchTracks(user.id, id, query, types, limit);
      return json(results);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static getAlbumTracks = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      const albumId = params["albumId"];
      if (isNaN(id) || !albumId) throw new BadRequestError("Invalid playlist id or albumId");

      const tracks = await PlaylistService.getAlbumTracks(user.id, id, albumId);
      return json(tracks);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static addTrack = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const body = await req.json() as Record<string, unknown>;
      const uri = typeof body.uri === "string" ? body.uri : "";
      if (!uri) throw new BadRequestError("Missing uri");

      const result = await PlaylistService.addTrack(user.id, id, uri);
      return json(result, 201);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static removeTrack = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid playlist id");

      const body = await req.json() as Record<string, unknown>;
      const uri = typeof body.uri === "string" ? body.uri : "";
      if (!uri) throw new BadRequestError("Missing uri");

      const result = await PlaylistService.removeTrack(user.id, id, uri);
      return json(result);
    } catch (err) {
      console.error(err);
      return handleError(err);
    }
  };

  static stream = async (req: Request, params: Record<string, string>): Promise<Response> => {
    const user = getUser(req);
    if (!user) {
      return json({ error: "Unauthorized" }, 401);
    }

    const id = Number(params["id"]);
    if (isNaN(id)) return json({ error: "Invalid playlist id" }, 400);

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
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*"
      }
    });
  };
}
