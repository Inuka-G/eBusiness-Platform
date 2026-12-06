import type { Prisma, PrismaClient } from "@prisma/client";
import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizePhoneNumber } from "./whatsapp.service.js";

export const replyWindowMs = 24 * 60 * 60 * 1000;

export function replyWindowEnds(lastInboundAt: Date | null) {
  return lastInboundAt ? new Date(lastInboundAt.getTime() + replyWindowMs) : null;
}

export function verifyWebhookSignature(raw: Buffer, signature: string, secret: string) {
  if (!secret || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"));
}

type InboxMessage = {
  phone: string;
  direction: "INBOUND" | "OUTBOUND";
  text: string;
  happenedAt: Date;
  providerId: string;
  outboxId?: string;
  name?: string;
};

export async function saveInboxMessage(tx: Prisma.TransactionClient, message: InboxMessage) {
  const { name, ...data } = message;
  const inbound = message.direction === "INBOUND";
  await tx.whatsAppConversation.createMany({
    data: { phone: message.phone, name, updatedAt: message.happenedAt, lastInboundAt: inbound ? message.happenedAt : null },
    skipDuplicates: true,
  });
  const inserted = await tx.whatsAppMessage.createMany({ data, skipDuplicates: true });
  if (!inserted.count) return;

  await tx.whatsAppConversation.updateMany({
    where: { phone: message.phone, updatedAt: { lt: message.happenedAt } },
    data: { updatedAt: message.happenedAt },
  });
  if (inbound) {
    await tx.whatsAppConversation.updateMany({
      where: {
        phone: message.phone,
        OR: [{ lastInboundAt: null }, { lastInboundAt: { lt: message.happenedAt } }],
      },
      data: { lastInboundAt: message.happenedAt, name },
    });
  }
}

type WebhookValue = {
  metadata?: { phone_number_id?: unknown };
  contacts?: { wa_id?: unknown; profile?: { name?: unknown } }[];
  messages?: { from?: unknown; id?: unknown; type?: unknown; timestamp?: unknown; text?: { body?: unknown } }[];
  statuses?: { id?: unknown; status?: unknown }[];
};

const statusPriority: Record<string, number> = { sent: 1, failed: 2, delivered: 3, read: 4 };

export async function ingestWhatsAppWebhook(db: PrismaClient, payload: unknown, phoneNumberId: string) {
  const envelope = payload as { object?: unknown; entry?: { changes?: { field?: unknown; value?: WebhookValue }[] }[] } | null;
  if (envelope?.object !== "whatsapp_business_account" || !Array.isArray(envelope.entry)) return;

  for (const entry of envelope.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const change of entry.changes) {
      const value = change?.value;
      if (change?.field !== "messages" || value?.metadata?.phone_number_id !== phoneNumberId) continue;
      for (const message of Array.isArray(value.messages) ? value.messages : []) {
        if (typeof message?.id !== "string" || typeof message.from !== "string" ||
            typeof message.timestamp !== "string" || !/^\d+$/.test(message.timestamp)) continue;
        const happenedAt = new Date(Number(message.timestamp) * 1000);
        if (!Number.isFinite(happenedAt.valueOf()) || happenedAt.valueOf() > Date.now() + 60_000) continue;
        let phone: string;
        try {
          phone = normalizePhoneNumber(message.from);
        } catch {
          continue;
        }
        const contacts = Array.isArray(value.contacts) ? value.contacts : [];
        const name = contacts.find((contact) => contact?.wa_id === message.from)?.profile?.name;
        const body = message.type === "text" && typeof message.text?.body === "string"
          ? message.text.body.slice(0, 4096)
          : "Non-text WhatsApp message";
        await db.$transaction((tx) => saveInboxMessage(tx, {
          phone, direction: "INBOUND", happenedAt, text: body, providerId: message.id as string,
          name: typeof name === "string" ? name.slice(0, 120) : undefined,
        }));
      }
      for (const receipt of Array.isArray(value.statuses) ? value.statuses : []) {
        if (typeof receipt?.id !== "string" || typeof receipt.status !== "string" ||
            !Object.hasOwn(statusPriority, receipt.status)) continue;
        const priority = statusPriority[receipt.status];
        await db.$executeRaw`
          INSERT INTO "WhatsAppProviderStatus" ("providerId", "status", "priority")
          VALUES (${receipt.id}, ${receipt.status}, ${priority})
          ON CONFLICT ("providerId") DO UPDATE SET "status" = EXCLUDED."status", "priority" = EXCLUDED."priority"
          WHERE "WhatsAppProviderStatus"."priority" < EXCLUDED."priority"
        `;
      }
    }
  }
}
