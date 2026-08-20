import { FriendshipService } from "@services/FriendshipService";
import { getUser } from "@middlewares/auth.middleware";
import { handleError, BadRequestError, AuthenticationError } from "@lib/errors";
import { json } from "@lib/response";

const encoder = new TextEncoder();

export class FriendshipHandler {
  static sendRequest = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const body = await req.json() as Record<string, unknown>;
      const addresseeId = typeof body.addresseeId === "string" ? body.addresseeId : null;
      if (!addresseeId) throw new BadRequestError("Missing addresseeId");

      const friendship = await FriendshipService.sendRequest(user.id, addresseeId);
      return json(friendship, 201);
    } catch (err) {
      return handleError(err);
    }
  };

  static list = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const friendships = await FriendshipService.listFriendships(user.id);
      return json({ friendships });
    } catch (err) {
      return handleError(err);
    }
  };

  static respond = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params.id);
      if (isNaN(id)) throw new BadRequestError("Invalid friend request id");

      const body = await req.json() as Record<string, unknown>;
      if (typeof body.accept !== "boolean") throw new BadRequestError("Missing accept field");

      const friendship = await FriendshipService.respondRequest(user.id, id, body.accept);
      return json(friendship);
    } catch (err) {
      return handleError(err);
    }
  };

  static remove = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const id = Number(params.id);
      if (isNaN(id)) throw new BadRequestError("Invalid friend request id");

      const friendship = await FriendshipService.removeFriendship(user.id, id);
      return json(friendship);
    } catch (err) {
      return handleError(err);
    }
  };

  static stream = async (req: Request): Promise<Response> => {
    const user = getUser(req);
    if (!user) {
      return json({ error: "Unauthorized" }, 401);
    }

    let unsubscribe = () => {};
    let heartbeatId: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream({
      start(controller) {
        const send = (payload: string) => {
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
        };

        unsubscribe = FriendshipService.subscribe(user.id, { send });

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
