import type { ZodType } from 'zod';

type ValidatedHandler<T> = (
  req: Request,
  params: Record<string, string>,
  body: T
) => Response | Promise<Response>;

type RouteHandler = (
  req: Request,
  params: Record<string, string>
) => Response | Promise<Response>;

export function withBody<T>(
  schema: ZodType<T>,
  handler: ValidatedHandler<T>
): RouteHandler {
  return async (req, params) => {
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

    return handler(req, params, result.data);
  };
}