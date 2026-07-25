import { DelegationService } from "@services/DelegationService";
import { getUser } from "@middlewares/auth.middleware";
import { handleError, BadRequestError, AuthenticationError } from "@lib/errors";
import { json } from "@lib/response";

const encoder = new TextEncoder();

export class DelegationHandler {
  static create = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const body = await req.json() as Record<string, unknown>;
      const delegateId = typeof body.delegateId === "string" ? body.delegateId : null;
      const roomId = typeof body.roomId === "number" ? body.roomId : null;
      const role = body.role === "COHOST" ? "COHOST" : "GUEST";

      if (!delegateId || !roomId) throw new BadRequestError("Missing delegateId or roomId");

      const delegation = await DelegationService.createDelegation(user.id, delegateId, roomId, role);
      return json(delegation, 201);
    } catch (err) {
      return handleError(err);
    }
  };

  static list = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const url = new URL(req.url);
      const role = (url.searchParams.get("role") ?? "all") as "owner" | "delegate" | "all";
      const statusParam = url.searchParams.get("status") ?? undefined;
      const roomIdParam = url.searchParams.get("roomId");
      const roomId = roomIdParam ? Number(roomIdParam) : undefined;

      const delegations = await DelegationService.getDelegations(user.id, role, statusParam as never, roomId);
      return json({ delegations });
    } catch (err) {
      return handleError(err);
    }
  };

  static get = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid delegation id");

      const delegation = await DelegationService.getDelegation(user.id, id);
      return json(delegation);
    } catch (err) {
      return handleError(err);
    }
  };

  static respond = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid delegation id");

      const body = await req.json() as Record<string, unknown>;
      if (typeof body.accept !== "boolean") throw new BadRequestError("Missing accept field");

      const delegation = await DelegationService.respondDelegation(user.id, id, body.accept);
      return json(delegation);
    } catch (err) {
      return handleError(err);
    }
  };

  static revoke = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid delegation id");

      const delegation = await DelegationService.revokeDelegation(user.id, id);
      return json(delegation);
    } catch (err) {
      return handleError(err);
    }
  };

  static updateRole = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid delegation id");

      const body = await req.json() as Record<string, unknown>;
      const role = body.role;
      if (role !== "COHOST" && role !== "GUEST") {
        throw new BadRequestError("Invalid role. Must be COHOST or GUEST");
      }

      const delegation = await DelegationService.updateRole(user.id, id, role);
      return json(delegation);
    } catch (err) {
      return handleError(err);
    }
  };

  static action = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params["id"]);
      if (isNaN(id)) throw new BadRequestError("Invalid delegation id");

      const body = await req.json() as Record<string, unknown>;
      const action = body.action;
      if (action !== "play" && action !== "pause" && action !== "next" && action !== "addTrack") {
        throw new BadRequestError("Invalid action. Must be play, pause, next or addTrack");
      }

      const positionMs =
        typeof body.positionMs === "number" && Number.isFinite(body.positionMs)
          ? body.positionMs
          : undefined;
      const uris = Array.isArray(body.uris)
        ? body.uris.filter((uri): uri is string => typeof uri === "string")
        : undefined;

      const playerState = await DelegationService.playerAction(user.id, id, action, {
        ...(typeof positionMs === "number" ? { positionMs } : {}),
        ...(uris ? { uris } : {})
      });
      return json({ playerState });
    } catch (err) {
      return handleError(err);
    }
  };

  static getRoomMembers = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const roomId = Number(params["roomId"]);
      if (isNaN(roomId)) throw new BadRequestError("Invalid room id");

      const members = await DelegationService.getRoomMembers(user.id, roomId);
      return json({ delegations: members });
    } catch (err) {
      return handleError(err);
    }
  };

  static stream = async (req: Request, params: Record<string, string>): Promise<Response> => {
    const user = getUser(req);
    if (!user) {
      return json({ error: "Unauthorized" }, 401);
    }

    const id = Number(params["id"]);
    if (isNaN(id)) return json({ error: "Invalid delegation id" }, 400);

    let unsubscribe = () => {};
    let heartbeatId: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream({
      start(controller) {
        const send = (payload: string) => {
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
        };

        unsubscribe = DelegationService.subscribe(id, { send });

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
  };
}
