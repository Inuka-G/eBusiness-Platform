import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { createOrderStatusNotifier } from "../src/services/order-whatsapp.service.js";
import { getDemoChat, runDemoEvent } from "../src/services/whatsapp-demo.service.js";
import { replyWindowEnds, verifyWebhookSignature } from "../src/services/whatsapp-inbox.service.js";
import { createWhatsAppNotifier, normalizePhoneNumber, sendWhatsAppReply } from "../src/services/whatsapp.service.js";

const recipient = { phoneNumber: "077 000 0000", optedIn: true };
const cloud = {
  mode: "cloud",
  apiVersion: "v27.0",
  phoneNumberId: "1234",
  accessToken: "local-test-token",
  languageCode: "en",
} as const;

test("previews all five approved template parameter sets", async () => {
  const notify = createWhatsAppNotifier({ mode: "preview" });
  const order = { orderId: "ORDER-1", ...recipient };
  const messages = await Promise.all([
    notify({ ...order, kind: "order_confirmed" }),
    notify({ ...order, kind: "order_status", status: "READY_FOR_DELIVERY" }),
    notify({ ...order, kind: "order_cancelled" }),
    notify({ ...recipient, kind: "quotation_ready", requestId: "QUOTE-1", amountLkr: "8500.00" }),
    notify({ ...order, kind: "pickme_tracking", trackingUrl: "https://example.com/track" }),
  ]);
  assert.deepEqual(messages.map((message) => {
    assert.equal(message.status, "preview");
    assert.equal(message.message.to, "94770000000");
    return [message.message.template.name, ...message.message.template.components[0].parameters.map(({ text }) => text)];
  }), [
    ["order_confirmed", "ORDER-1"],
    ["order_status_update", "ORDER-1", "ready for delivery"],
    ["order_cancelled", "ORDER-1"],
    ["custom_quotation_ready", "QUOTE-1", "8500.00"],
    ["pickme_tracking_link", "ORDER-1", "https://example.com/track"],
  ]);
  assert.throws(() => normalizePhoneNumber("077-invalid"), /phone number/);
});

test("saved order mapping skips unchanged states and unconsented notifications", async () => {
  const notify = createOrderStatusNotifier(createWhatsAppNotifier(cloud, () => {
    throw new Error("Unexpected provider request");
  }));
  const change = { ...recipient, orderId: "ORDER-1", previousStatus: "CONFIRMED" } as const;
  assert.equal(notify({ ...change, status: "CONFIRMED" }), undefined);
  assert.deepEqual(await notify({ ...change, optedIn: false, status: "CANCELLED" }), {
    status: "skipped", reason: "no_opt_in",
  });
});

test("posts an outbound text message and distinguishes acceptance from delivery", async () => {
  const id = await sendWhatsAppReply(cloud, "+94 77 000 0000", "Test", async (url, options) => {
    assert.equal(url, "https://graph.facebook.com/v27.0/1234/messages");
    assert.deepEqual(JSON.parse(String(options?.body)), {
      messaging_product: "whatsapp", recipient_type: "individual", to: "94770000000",
      type: "text", text: { body: "Test", preview_url: false },
    });
    return Response.json({ messages: [{ id: "wamid.fixture" }] });
  });
  assert.equal(id, "wamid.fixture");
  await assert.rejects(sendWhatsAppReply(cloud, "94770000000", "Test", async () => Response.json({})), /no message ID/);
});

test("authenticates the raw webhook body and computes the reply window", () => {
  const raw = Buffer.from('{"entry":[]}');
  const signature = "sha256=" + createHmac("sha256", "test-secret").update(raw).digest("hex");
  assert.equal(verifyWebhookSignature(raw, signature, "test-secret"), true);
  assert.equal(verifyWebhookSignature(Buffer.from('{"entry":[1]}'), signature, "test-secret"), false);
  assert.equal(verifyWebhookSignature(raw, "sha256=bad", "test-secret"), false);
  assert.equal(replyWindowEnds(new Date("2026-12-06T09:00:00Z"))?.toISOString(), "2026-12-07T09:00:00.000Z");
  assert.equal(replyWindowEnds(null), null);
});

test("demo order actions generate previews once per client request", async () => {
  const chat = getDemoChat("94770000001");
  assert.ok(chat);
  const count = chat.messages.length;
  assert.equal(await runDemoEvent(chat, "confirm", "demo-test-confirm"), true);
  assert.equal(await runDemoEvent(chat, "confirm", "demo-test-confirm"), true);
  assert.equal(chat.messages.length, count + 1);
  assert.equal(chat.messages.at(-1)?.status, "preview");
  assert.match(chat.messages.at(-1)?.text ?? "", /0418 is confirmed/);
});
