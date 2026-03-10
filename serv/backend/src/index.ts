import express from "express";
import type { Request, Response } from "express";
import dotenv from "dotenv";
import path from "path";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../prisma/generated/prisma/client.js";

dotenv.config({
  path: path.resolve(process.cwd(), "../../.env")
});

const connectionString = `${process.env.DATABASE_URL}`

const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter });
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Routes
app.get("/", (req: Request, res: Response) => {
  res.json({ message: "Server is running 🚀" });
});

app.get("/prisma-test", async (_req: any, res: any) => {
  try {
    const user = await prisma.user.create({
      data: {
        email: `test${Date.now()}@example.com`,
        name: "Prisma Test"
      }
    });

    res.json({
      success: true,
      user
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Prisma test failed" });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
