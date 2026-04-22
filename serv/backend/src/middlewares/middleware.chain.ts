// This middleware system uses a chain pattern to process requests through multiple layers:

export type MiddlewareHandler = (
  request: Request,
  next: () => Promise<Response>
) => Response | Promise<Response>;

class MiddlewareChain {
  private middlewares: MiddlewareHandler[] = [];

  use(middleware: MiddlewareHandler): void {
    this.middlewares.push(middleware);
  }

  async execute(
    request: Request,
    finalHandler: (request: Request) => Promise<Response>
  ): Promise<Response> {
    let index = 0;

    const next = async (): Promise<Response> => {
      const middleware = this.middlewares[index++];
      if (middleware !== undefined) {
        return await middleware(request, next);
      }
      return await finalHandler(request);
    };

    return await next();
  }
}

export const middlewareChain = new MiddlewareChain();