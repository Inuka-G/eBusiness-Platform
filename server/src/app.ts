import express, { type NextFunction, type Request, type Response } from "express";
import env from "./config/env.js";
import prisma from "./config/database.js";
import apiRoutes from "./routes/index.js";
import { startWhatsAppWorker, whatsappWebhook } from "./routes/whatsapp.routes.js";

const app = express();

// Allow requests from configured frontend origin(s)
const allowedOrigins = env.corsOrigin
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.includes("*") || allowedOrigins.includes(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  res.setHeader("Access-Control-Allow-Credentials", "true");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  next();
});

app.use("/api/whatsapp/webhook", whatsappWebhook);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Hasi's Home Made API is running",
  });
});

app.use("/api", apiRoutes);

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Unhandled server error:", err);
  res.status(500).json({
    success: false,
    message: env.nodeEnv === "production" ? "Internal server error" : err.message,
  });
});

let stopWhatsAppWorker: (() => void) | undefined;
const server = app.listen(env.port, (error?: Error) => {
  if (error) {
    console.error(`Failed to start server on port ${env.port}:`, error.message);
    if ((error as NodeJS.ErrnoException).code === "EADDRINUSE") {
      console.error(
        `Port ${env.port} is already in use. On macOS, AirPlay Receiver uses port 5000 by default — set PORT=5001 in server/.env or disable AirPlay Receiver.`
      );
    }
    process.exit(1);
  }
  stopWhatsAppWorker = startWhatsAppWorker();
  console.log(`Server running on http://localhost:${env.port} (${env.nodeEnv})`);
});

const shutdown = async (signal: string) => {
  console.log(`${signal} received, shutting down gracefully...`);
  stopWhatsAppWorker?.();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

export default app;
