import '@routes/UserRouter';
import '@routes/AuthRouter'; // enregistre les routes sur le router (side-effect)
import '@routes/RoomRouter';
import '@routes/OauthRouter';
import '@routes/DelegationRouter';
import '@routes/FriendshipRouter';
import '@routes/ProfileRouter';
import '@routes/PlaylistRouter';
import '@routes/GeoRouter';
import '@routes/DocsRouter';
import { middlewareChain } from '@middlewares/middleware.chain';
import { router } from '@routes/router';
import { createCorsMiddleware } from '@middlewares/cors';
import { handleError } from '@middlewares/error-handler';

const PORT = Bun.env.PORT ? Number(Bun.env.PORT) : 3000;

middlewareChain.use(
  createCorsMiddleware({
    origins: [Bun.env.APP_URL || "http://localhost:5173", "https://example.com"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    headers: ["Content-Type", "Authorization", "X-Refresh-Token"],
  })
);

router.get("/health", async () => {
  return new Response(
    JSON.stringify({ status: "ok", timestamp: new Date().toISOString() }),
    { headers: { "Content-Type": "application/json" } }
  );
});

const server = Bun.serve({
  port: PORT,
  idleTimeout: 30,

  async fetch(request: Request): Promise<Response> {
    try {
      return await middlewareChain.execute(request, (req: any) => router.handle(req));
    } catch (error) {
      return handleError(error);
    }
  },
  
});

console.log(`Server running on http://localhost:${PORT}`);
console.log(`Health check: http://localhost:${server.port}/health`);
console.log(`API documentation: http://localhost:${server.port}/docs`);