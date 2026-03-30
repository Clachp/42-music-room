import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../prisma/generated/prisma/client.js";

const connectionString = `${Bun.env.DATABASE_URL}`;

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });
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

    if (req.method === "GET" && url.pathname === "/prisma-test") {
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


    // ROOM FEATURE

    if (req.method === "POST" && url.pathname === "/room") {
      try {
        const body = await req.json();

        const { name, ownerId, isPublic = true } = body;

        if (!name || !ownerId) {
          return jsonResponse({ error: "Missing fields" }, { status: 400 });
        }

        const room = await prisma.room.create({
          data: {
            name,
            isPublic,
            owner: {
              connect: { id: ownerId }
            }
          },
          include: {
            owner: true
          }
        });

        return jsonResponse(room);
      } catch (error) {
        console.error(error);
        return jsonResponse({ error: "Failed to create room" }, { status: 500 });
      }
    }

    if (req.method === "GET" && url.pathname === "/rooms") {
      try {
        const userId = Number(url.searchParams.get("userId"));

        if (!userId) {
          return jsonResponse({ error: "Missing userId" }, { status: 400 });
        }

        const rooms = await prisma.room.findMany({
          where: {
            OR: [
              { isPublic: true },
              { invitedUsers: { some: { id: userId } } }
            ]
          },
          include: {
            owner: true
          }
        });

        return jsonResponse(rooms);
      } catch (error) {
        console.error(error);
        return jsonResponse({ error: "Failed to fetch rooms" }, { status: 500 });
      }
    }

    if (req.method === "GET" && url.pathname === "/room") {
      try {
        const userId = Number(url.searchParams.get("userId"));
        let roomId = url.searchParams.get("roomId");

        if (!userId) {
          return jsonResponse({ error: "Missing userId" }, { status: 400 });
        }

        if (!roomId) {
          const ownedRoom = await prisma.room.findUnique({
            where: { ownerId: userId },
            select: { id: true }
          });

          if (!ownedRoom) {
            return jsonResponse({
              roomId: null,
              name: null,
              queue: []
            });
          }

          roomId = ownedRoom.id.toString();
        }

        const parsedRoomId = Number(roomId);

        const room = await prisma.room.findFirst({
          where: {
            id: parsedRoomId,
            OR: [
              { isPublic: true },
              { ownerId: userId },
              { invitedUsers: { some: { id: userId } } }
            ]
          },
          include: {
            queue: {
              include: {
                track: true
              },
              orderBy: {
                voteCount: "desc"
              }
            }
          }
        });

        if (!room) {
          return jsonResponse({ error: "Room not found or access denied" }, { status: 404 });
        }

        return jsonResponse({
          roomId: room.id,
          name: room.name,
          queue: room.queue
        });

      } catch (error) {
        console.error(error);
        return jsonResponse({ error: "Failed to fetch room" }, { status: 500 });
      }
    }

    return new Response("Not Found", {
      status: 404,
      headers: corsHeaders
    });
  }
});

console.log(`Server running on http://localhost:${PORT}`);
