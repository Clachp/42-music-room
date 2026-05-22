import type { ZodType } from 'zod';
import type { MiddlewareHandler } from "./middleware.chain";
import type { RouteHandler } from "@routes/router";

// ① Le type du handler final qui reçoit le body typé et validé
export type ValidatedHandler<T> = (
  request: Request,
  params: Record<string, string>,
  body: T
) => Response | Promise<Response>;

// ② WeakMap pour transporter les données du middleware vers le handler
const requestBodyMap = new WeakMap<Request, unknown>();

// ③ Lecture depuis le handler — miroir de getUser()
export function getBody<T>(request: Request): T | undefined {
  return requestBodyMap.get(request) as T | undefined;
}

// ④ Factory middleware : prend un schema, retourne un MiddlewareHandler
export function bodyMiddleware<T>(schema: ZodType<T>): MiddlewareHandler {
  return async (req, next) => {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return Response.json(
        { error: 'Invalid JSON or missing Content-Type: application/json' },
        { status: 400 }
      );
    }

    const result = schema.safeParse(raw);
    if (!result.success) {
      return Response.json(
        { errors: result.error.flatten().fieldErrors },
        { status: 422 }
      );
    }
    requestBodyMap.set(req, result.data);
    return next();
  };
}

// ⑤ Wrapper — Adapte un ValidatedHandler<T> en RouteHandler standard
export function withBody<T>(schema: ZodType<T>, handler: ValidatedHandler<T>): RouteHandler {
  return (request, params) =>
    bodyMiddleware(schema)(
      request,
      async () => handler(request, params, getBody<T>(request)!)
    );
}