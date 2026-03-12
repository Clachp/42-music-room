import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../prisma/generated/prisma/client.js";

const connectionString = `${Bun.env.DATABASE_URL}`;

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });
const PORT = Bun.env.PORT ? Number(Bun.env.PORT) : 3000;

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (req.method === "GET" && url.pathname === "/") {
      return Response.json({ message: "Server is running 🚀" });
    }

    if (req.method === "GET" && url.pathname === "/prisma-test") {
      try {
        const user = await prisma.user.create({
          data: {
            email: `test${Date.now()}@example.com`,
            name: "Prisma Test"
          }
        });

        return Response.json({ success: true, user });
      } catch (error) {
        console.error(error);
        return Response.json({ error: "Prisma test failed" }, { status: 500 });
      }
    }

    return new Response("Not Found", { status: 404 });
  }
});

console.log(`Server running on http://localhost:${PORT}`);
