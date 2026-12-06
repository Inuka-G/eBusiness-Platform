import { createOrderStatusNotifier } from "./order-whatsapp.service.js";
import { createWhatsAppNotifier } from "./whatsapp.service.js";
import { replyWindowEnds } from "./whatsapp-inbox.service.js";

const preview = createWhatsAppNotifier({ mode: "preview" });
const notifyOrder = createOrderStatusNotifier(preview);
const now = Date.now();

type DemoMessage = { id: string; direction: "INBOUND" | "OUTBOUND"; text: string; happenedAt: Date; status: string };
type DemoChat = { phone: string; name: string; lastInboundAt: Date; order: string; messages: DemoMessage[] };

const chats: DemoChat[] = [
  {
    phone: "94770000001", name: "Dilani Perera", order: "HHM-2026-0418",
    lastInboundAt: new Date(now - 20 * 60_000),
    messages: [
      { id: "demo-1", direction: "INBOUND", text: "Hi Hasi! I submitted a custom cake request for Dec 19th. Can we add fresh berries on top?", happenedAt: new Date(now - 20 * 60_000), status: "received" },
      { id: "demo-2", direction: "OUTBOUND", text: "Hello Dilani! Yes, we can add fresh strawberries and blueberries. I’ve sent your itemised quotation for LKR 8,500.", happenedAt: new Date(now - 17 * 60_000), status: "preview" },
    ],
  },
  {
    phone: "94770000002", name: "Kasun Silva", order: "HHM-2026-0417",
    lastInboundAt: new Date(now - 75 * 60_000),
    messages: [{ id: "demo-3", direction: "INBOUND", text: "Hello! Could you confirm my order for Saturday?", happenedAt: new Date(now - 75 * 60_000), status: "received" }],
  },
  {
    phone: "94770000003", name: "Tharushi Fernando", order: "HHM-2026-0416",
    lastInboundAt: new Date(now - 25 * 60 * 60_000),
    messages: [{ id: "demo-4", direction: "INBOUND", text: "Could you send me the tracking link when the order is dispatched?", happenedAt: new Date(now - 25 * 60 * 60_000), status: "received" }],
  },
];

export function listDemoChats(query: string) {
  return chats.filter(({ name, phone, order }) => [name, phone, order].some((value) => value.toLowerCase().includes(query)))
    .map(({ messages, ...chat }) => ({ ...chat, latest: messages.at(-1) ?? null, replyUntil: replyWindowEnds(chat.lastInboundAt) }))
    .sort((a, b) => Number(b.latest?.happenedAt) - Number(a.latest?.happenedAt));
}

export function getDemoChat(phone: string) {
  return chats.find((chat) => chat.phone === phone);
}

export function addDemoMessage(chat: DemoChat, id: string, text: string) {
  if (chat.messages.some((message) => message.id === id)) return;
  chat.messages.push({ id, direction: "OUTBOUND", text, happenedAt: new Date(), status: "preview" });
  if (chat.messages.length > 100) chat.messages.shift();
}

export async function runDemoEvent(chat: DemoChat, kind: string, id: string) {
  const recipient = { phoneNumber: chat.phone, optedIn: true };
  const order = { ...recipient, orderId: chat.order };
  const event = await (async () => {
    switch (kind) {
      case "confirm": return notifyOrder({ ...order, previousStatus: "PENDING_REVIEW", status: "CONFIRMED" });
      case "prepare": return notifyOrder({ ...order, previousStatus: "CONFIRMED", status: "IN_PREPARATION" });
      case "cancel": return notifyOrder({ ...order, previousStatus: "CONFIRMED", status: "CANCELLED" });
      case "quote": return preview({ ...recipient, kind: "quotation_ready", requestId: "QTN-2026-0109", amountLkr: "8500.00" });
      case "track": return preview({ ...order, kind: "pickme_tracking", trackingUrl: "https://example.com/track/demo" });
    }
  })();
  if (event?.status !== "preview") return false;
  addDemoMessage(chat, id, event.text);
  return true;
}
