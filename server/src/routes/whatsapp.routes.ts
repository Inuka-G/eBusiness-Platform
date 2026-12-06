import { timingSafeEqual } from "node:crypto";
import express, { Router, type NextFunction, type Request, type Response } from "express";
import prisma from "../config/database.js";
import env from "../config/env.js";
import { addDemoMessage, getDemoChat, listDemoChats, runDemoEvent } from "../services/whatsapp-demo.service.js";
import { ingestWhatsAppWebhook, replyWindowEnds, verifyWebhookSignature } from "../services/whatsapp-inbox.service.js";
import { createWhatsAppNotifier, readWhatsAppCloudConfig, sendWhatsAppReply } from "../services/whatsapp.service.js";
import { createWhatsAppWorkflows, dispatchWhatsAppOutbox, WorkflowError } from "../services/whatsapp-workflows.js";

const live = process.env.WHATSAPP_MODE === "cloud";
const mode = live ? "cloud" : env.nodeEnv === "production" ? "disabled" : "demo";
const cloud = live ? readWhatsAppCloudConfig() : null;
const appSecret = process.env.WHATSAPP_APP_SECRET ?? "";
const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "";
const workflows = createWhatsAppWorkflows(prisma);
const listLimit = 50;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

if (live && (!appSecret || !verifyToken || !env.supabaseUrl || !env.supabasePublishableKey)) {
  throw new Error("WhatsApp cloud mode requires webhook secrets and Supabase Auth configuration.");
}

function safeEqual(actual: unknown, expected: string) {
  if (typeof actual !== "string" || !expected) return false;
  const input = Buffer.from(actual);
  const secret = Buffer.from(expected);
  return input.length === secret.length && timingSafeEqual(input, secret);
}

function requiredText(value: unknown, field: string, max = 200) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new WorkflowError(400, `Provide a valid ${field}.`);
  }
  return value.trim();
}

function clientId(value: unknown) {
  if (typeof value !== "string" || !uuid.test(value)) throw new WorkflowError(400, "Provide a valid message ID.");
  return value;
}

async function requireOwner(req: Request, res: Response, next: NextFunction) {
  if (mode === "demo") return next();
  if (mode === "disabled") throw new WorkflowError(503, "WhatsApp is not configured.");
  const token = req.get("Authorization");
  if (!token?.startsWith("Bearer ")) throw new WorkflowError(401, "Sign in with your owner account.");
  let identity: Awaited<ReturnType<typeof fetch>>;
  try {
    identity = await fetch(new URL("/auth/v1/user", env.supabaseUrl), {
      headers: { Authorization: token, apikey: env.supabasePublishableKey },
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    throw new WorkflowError(503, "The sign-in service is temporarily unavailable.");
  }
  if (!identity.ok) throw new WorkflowError(401, "Your session expired. Sign in again.");
  const user = await identity.json() as { id?: string };
  if (!user.id) throw new WorkflowError(401, "Sign in again.");
  const owner = await prisma.user.findUnique({ where: { authId: user.id }, select: { role: true, isActive: true } });
  if (owner?.role !== "OWNER" || !owner.isActive) {
    throw new WorkflowError(403, "This inbox is available to the active owner account.");
  }
  res.set("Cache-Control", "no-store");
  next();
}

export const whatsappWebhook = Router();

whatsappWebhook.get("/", (req, res) => {
  if (!cloud || req.query["hub.mode"] !== "subscribe" || !safeEqual(req.query["hub.verify_token"], verifyToken) ||
      typeof req.query["hub.challenge"] !== "string") {
    res.sendStatus(403);
    return;
  }
  res.type("text").send(req.query["hub.challenge"]);
});

whatsappWebhook.post("/", express.raw({ type: "application/json", limit: "256kb" }), async (req, res) => {
  if (!cloud || !Buffer.isBuffer(req.body) ||
      !verifyWebhookSignature(req.body, req.get("X-Hub-Signature-256") ?? "", appSecret)) {
    res.sendStatus(403);
    return;
  }
  let payload: unknown;
  try {
    payload = JSON.parse(req.body.toString("utf8"));
  } catch {
    res.sendStatus(400);
    return;
  }
  await ingestWhatsAppWebhook(prisma, payload, cloud.phoneNumberId);
  res.sendStatus(200);
});

const router = Router();

router.get("/mode", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ mode });
});
router.use(requireOwner);

router.get("/conversations", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 120).toLowerCase() : "";
  if (!cloud) {
    res.json({ conversations: listDemoChats(query) });
    return;
  }
  const rows = await prisma.whatsAppConversation.findMany({
    where: query ? {
      OR: [{ name: { contains: query, mode: "insensitive" } }, { phone: { contains: query.replace(/^\+/, "") } }],
    } : undefined,
    orderBy: [{ updatedAt: "desc" }, { phone: "asc" }],
    take: listLimit,
    include: { messages: { orderBy: [{ happenedAt: "desc" }, { id: "desc" }], take: 1 } },
  });
  res.json({ conversations: rows.map(({ messages, ...row }) => ({
    ...row, replyUntil: replyWindowEnds(row.lastInboundAt), latest: messages[0] ?? null,
  })) });
});

router.get("/conversations/:phone/messages", async (req, res) => {
  const { phone } = req.params;
  if (!cloud) {
    const chat = getDemoChat(phone);
    if (!chat) throw new WorkflowError(404, "Conversation not found.");
    res.json({ messages: chat.messages, older: null });
    return;
  }
  const before = typeof req.query.before === "string" ? req.query.before : undefined;
  if (before && !await prisma.whatsAppMessage.findFirst({ where: { id: before, phone }, select: { id: true } })) {
    throw new WorkflowError(400, "That message cursor is unavailable.");
  }
  const messages = await prisma.whatsAppMessage.findMany({
    where: { phone },
    orderBy: [{ happenedAt: "desc" }, { id: "desc" }],
    ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    take: listLimit + 1,
  });
  const page = messages.slice(0, listLimit);
  const ids = page.flatMap((message) => message.providerId ? [message.providerId] : []);
  const receipts = await prisma.whatsAppProviderStatus.findMany({ where: { providerId: { in: ids } } });
  const status = new Map(receipts.map((entry) => [entry.providerId, entry.status]));
  res.json({
    messages: page.reverse().map((message) => ({
      ...message,
      status: message.direction === "INBOUND" ? "received" : status.get(message.providerId ?? "") ?? message.sendState ?? "accepted",
    })),
    older: messages.length > listLimit ? page[0].id : null,
  });
});

router.post("/conversations/:phone/replies", async (req, res) => {
  const { phone } = req.params;
  const text = requiredText(req.body?.text, "reply", 4096);
  const id = clientId(req.body?.id);
  if (!cloud) {
    const chat = getDemoChat(phone);
    if (!chat) throw new WorkflowError(404, "Conversation not found.");
    if (Date.now() >= (replyWindowEnds(chat.lastInboundAt)?.getTime() ?? 0)) {
      throw new WorkflowError(409, "The 24-hour reply window has closed.");
    }
    addDemoMessage(chat, id, text);
    res.sendStatus(204);
    return;
  }
  const conversation = await prisma.whatsAppConversation.findUnique({ where: { phone } });
  if (!conversation) throw new WorkflowError(404, "Conversation not found.");
  if (Date.now() >= (replyWindowEnds(conversation.lastInboundAt)?.getTime() ?? 0)) {
    throw new WorkflowError(409, "The 24-hour reply window has closed.");
  }

  const happenedAt = new Date();
  const inserted = await prisma.$transaction(async (tx) => {
    const result = await tx.whatsAppMessage.createMany({
      data: { id, phone, text, direction: "OUTBOUND", happenedAt, sendState: "sending" },
      skipDuplicates: true,
    });
    if (result.count) {
      await tx.whatsAppConversation.updateMany({
        where: { phone, updatedAt: { lt: happenedAt } }, data: { updatedAt: happenedAt },
      });
    }
    return result.count;
  });
  if (!inserted) {
    const existing = await prisma.whatsAppMessage.findUnique({ where: { id } });
    if (existing?.phone !== phone || existing?.text !== text || existing.direction !== "OUTBOUND") {
      throw new WorkflowError(409, "That message ID is already in use.");
    }
    res.sendStatus(204);
    return;
  }

  let providerId: string;
  try {
    providerId = await sendWhatsAppReply(cloud, phone, text);
  } catch {
    await prisma.whatsAppMessage.update({ where: { id }, data: { sendState: "failed" } });
    throw new WorkflowError(502, "WhatsApp did not confirm the reply. Check the conversation before sending again.");
  }
  await prisma.whatsAppMessage.update({ where: { id }, data: { providerId, sendState: "accepted" } });
  res.sendStatus(204);
});

router.post("/demo/:phone/events", async (req, res) => {
  if (mode !== "demo") throw new WorkflowError(404, "Demo route not found.");
  const chat = getDemoChat(req.params.phone);
  if (!chat) throw new WorkflowError(404, "Conversation not found.");
  if (!await runDemoEvent(chat, requiredText(req.body?.kind, "demo event"), clientId(req.body?.id))) {
    throw new WorkflowError(400, "Unknown demo event.");
  }
  res.sendStatus(204);
});

router.use("/workflows", (_req, _res, next) => {
  if (!cloud) throw new WorkflowError(404, "Live workflows require cloud mode.");
  next();
});

router.patch("/workflows/orders/:orderNumber/status", async (req, res) => {
  res.json(await workflows.changeOrderStatus(req.params.orderNumber,
    requiredText(req.body?.previousStatus, "previousStatus"), requiredText(req.body?.status, "status")));
});
router.post("/workflows/quotations/:quotationNumber/publish", async (req, res) => {
  res.json(await workflows.publishQuotation(req.params.quotationNumber));
});
router.put("/workflows/orders/:orderNumber/pickme-tracking", async (req, res) => {
  res.json(await workflows.savePickMeTracking(req.params.orderNumber, requiredText(req.body?.trackingUrl, "trackingUrl", 2048)));
});
router.get("/workflows/notifications/:id", async (req, res) => {
  const item = await prisma.whatsAppOutbox.findUnique({
    where: { id: req.params.id }, select: { id: true, status: true, messageId: true, updatedAt: true },
  });
  if (!item) throw new WorkflowError(404, "Notification not found.");
  res.json(item);
});
router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (!(error instanceof WorkflowError)) return next(error);
  res.status(error.statusCode).json({ message: error.message });
});

export function startWhatsAppWorker() {
  if (!cloud) return () => {};
  const notify = createWhatsAppNotifier(cloud);
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  async function dispatch() {
    try {
      await dispatchWhatsAppOutbox(prisma, notify);
    } catch {
      console.error("WhatsApp outbox processing failed.");
    } finally {
      if (!stopped) timer = setTimeout(dispatch, 5_000).unref();
    }
  }
  void dispatch();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

export default router;
