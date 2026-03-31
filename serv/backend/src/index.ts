import { prisma } from "./lib/prisma.js";
import { handleOauthRoutes } from "./routers/OauthRouter.js";
import { handleRoomRoutes } from "./routers/RoomRouter.js";

const PORT = Bun.env.PORT ? Number(Bun.env.PORT) : 4000;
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

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders
      });
    }

    if (req.method === "GET" && url.pathname === "/") {
      return jsonResponse({ message: "Server is running 🚀" });
    }

    if (req.method === "GET" && url.pathname === "/test-prisma") {
      try {
        const user = await prisma.user.create({
          data: {
            email: `test${Date.now()}@example.com`,
            name: "Prisma Test"
          }
        });

        return jsonResponse({ success: true, user });
      } catch (error) {
        console.error(error);
        return jsonResponse({ error: "Prisma test failed" }, { status: 500 });
      }
    }

    const roomResponse = await handleRoomRoutes(req, url);

    if (roomResponse) {
      return roomResponse;
    }

    const oauthResponse = await handleOauthRoutes(req, url);

    if (oauthResponse) {
      return oauthResponse;
    }

    return new Response("Not Found", {
      status: 404,
      headers: corsHeaders
    });
  }
});

console.log(`Server running on http://localhost:${PORT}`);
