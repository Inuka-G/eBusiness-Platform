export type WhatsAppNotification = {
  phoneNumber: string;
  optedIn: boolean;
} & (
  | { kind: "order_confirmed"; orderId: string }
  | {
      kind: "order_status";
      orderId: string;
      status: "IN_PREPARATION" | "READY_FOR_DELIVERY" | "OUT_FOR_DELIVERY" | "DELIVERED";
    }
  | { kind: "order_cancelled"; orderId: string }
  | { kind: "quotation_ready"; requestId: string; amountLkr: string }
  | { kind: "pickme_tracking"; orderId: string; trackingUrl: string }
);

const defaultTemplates = {
  order_confirmed: "order_confirmed",
  order_status: "order_status_update",
  order_cancelled: "order_cancelled",
  quotation_ready: "custom_quotation_ready",
  pickme_tracking: "pickme_tracking_link",
} satisfies Record<WhatsAppNotification["kind"], string>;

const statusLabels = {
  IN_PREPARATION: "in preparation",
  READY_FOR_DELIVERY: "ready for delivery",
  OUT_FOR_DELIVERY: "out for delivery",
  DELIVERED: "delivered",
};

type PreparedMessage = {
  to: string;
  type: "template";
  messaging_product: "whatsapp";
  template: {
    name: string;
    language: { code: string };
    components: [{ type: "body"; parameters: { type: "text"; text: string }[] }];
  };
};

type SendResult =
  | { status: "skipped"; reason: "no_opt_in" }
  | { status: "preview"; message: PreparedMessage; text: string }
  | { status: "accepted"; messageId: string; text: string };

type WhatsAppConfig =
  | { mode: "preview" }
  | {
      mode: "cloud";
      apiVersion: string;
      phoneNumberId: string;
      accessToken: string;
      languageCode: string;
      templates?: Partial<typeof defaultTemplates>;
    };

export function normalizePhoneNumber(phoneNumber: string): string {
  let number = phoneNumber.trim().replace(/[\s()-]/g, "");
  if (/^0[1-9]\d{8}$/.test(number)) {
    number = "94" + number.slice(1);
  }
  number = number.replace(/^\+/, "");
  if (!/^[1-9]\d{7,14}$/.test(number)) {
    throw new Error("Use a Sri Lankan local number or an international phone number with its country code.");
  }
  return number;
}

function templateValues(notification: WhatsAppNotification): string[] {
  switch (notification.kind) {
    case "order_confirmed":
    case "order_cancelled":
      return [notification.orderId];
    case "order_status":
      return [notification.orderId, statusLabels[notification.status]];
    case "quotation_ready":
      if (!/^\d+(\.\d{1,2})?$/.test(notification.amountLkr)) {
        throw new Error("Provide the quoted amount in LKR as an unformatted decimal.");
      }
      return [notification.requestId, notification.amountLkr];
    case "pickme_tracking": {
      const url = new URL(notification.trackingUrl);
      if (url.protocol !== "https:" || url.username || url.password) {
        throw new Error("Provide the HTTPS tracking link supplied by PickMe Flash.");
      }
      return [notification.orderId, url.href];
    }
  }
}

function notificationText(kind: WhatsAppNotification["kind"], [reference, value]: string[]) {
  switch (kind) {
    case "order_confirmed": return `Your Hasi’s Home Made order ${reference} is confirmed.`;
    case "order_status": return `Your Hasi’s Home Made order ${reference} is now ${value}.`;
    case "order_cancelled": return `Your Hasi’s Home Made order ${reference} has been cancelled.`;
    case "quotation_ready": return `Your Hasi’s Home Made quotation ${reference} is LKR ${value}. Please reply to confirm or request changes.`;
    case "pickme_tracking": return `Your Hasi’s Home Made order ${reference} is on its way. Track your delivery at ${value} for the latest updates.`;
  }
}

export type CloudConfig = Extract<WhatsAppConfig, { mode: "cloud" }>;

async function postCloudMessage(config: CloudConfig, message: object, request: typeof fetch) {
  const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
  const response = await request(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`WhatsApp Cloud API rejected the request (HTTP ${response.status}).`);
  }
  const result = await response.json() as { messages?: { id?: string }[] } | null;
  const messageId = result?.messages?.[0]?.id;
  if (!messageId || typeof messageId !== "string") {
    throw new Error("WhatsApp Cloud API returned no message ID.");
  }
  return messageId;
}

export function sendWhatsAppReply(config: CloudConfig, phone: string, text: string, request: typeof fetch = fetch) {
  return postCloudMessage(config, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: normalizePhoneNumber(phone),
    type: "text",
    text: { body: text, preview_url: false },
  }, request);
}

export function createWhatsAppNotifier(config: WhatsAppConfig, request: typeof fetch = fetch) {
  return async function notify(notification: WhatsAppNotification): Promise<SendResult> {
    if (notification.optedIn !== true) {
      return { status: "skipped", reason: "no_opt_in" };
    }

    const values = templateValues(notification);
    if (values.some((value) => !value?.trim())) {
      throw new Error("WhatsApp template parameters must have values.");
    }
    const message: PreparedMessage = {
      messaging_product: "whatsapp",
      to: normalizePhoneNumber(notification.phoneNumber),
      type: "template",
      template: {
        name: (config.mode === "cloud" ? config.templates?.[notification.kind] : undefined)
          ?? defaultTemplates[notification.kind],
        language: { code: config.mode === "cloud" ? config.languageCode : "en" },
        components: [{
          type: "body",
          parameters: values.map((text) => ({ type: "text", text: text.trim() })),
        }],
      },
    };

    const text = notificationText(notification.kind, values);
    if (config.mode === "preview") return { status: "preview", message, text };

    const messageId = await postCloudMessage(config, message, request);
    return { status: "accepted", messageId, text };
  };
}

export function readWhatsAppCloudConfig(env: NodeJS.ProcessEnv = process.env): CloudConfig {
  const apiVersion = env.WHATSAPP_API_VERSION?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!apiVersion || !/^v\d+\.\d+$/.test(apiVersion) ||
      !phoneNumberId || !/^\d+$/.test(phoneNumberId) || !accessToken) {
    throw new Error("Cloud mode requires WHATSAPP_API_VERSION, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN.");
  }

  return {
    mode: "cloud",
    apiVersion,
    phoneNumberId,
    accessToken,
    languageCode: env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "en",
  };
}
