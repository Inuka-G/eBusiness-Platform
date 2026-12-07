export type Message = {
  id: string;
  body: string;
  time: string;
  direction: "incoming" | "outgoing";
};

export type Conversation = {
  id: string;
  name: string;
  phone: string;
  reference: string;
  openWindow: boolean;
  notificationsAllowed: boolean;
  order?: { reference: string; status: string; trackingUrl?: string };
  quotation?: { reference: string; formattedAmount: string };
  messages: Message[];
};

export const previewConversations: Conversation[] = [
  {
    id: "custom-cake",
    name: "Dilani Perera",
    phone: "+94 77 ••• 8890",
    reference: "QTN-2026-0109",
    openWindow: true,
    notificationsAllowed: true,
    quotation: { reference: "QTN-2026-0109", formattedAmount: "LKR 8,500" },
    messages: [
      { id: "d1", body: "Hi Hasi! Can we add fresh berries to the custom cake?", time: "5:12 PM", direction: "incoming" },
      { id: "d2", body: "Hi Dilani! We can add strawberries and blueberries. The updated quote is LKR 8,500.", time: "5:15 PM", direction: "outgoing" },
    ],
  },
  {
    id: "confirmed-order",
    name: "Kasun Silva",
    phone: "+94 71 ••• 0417",
    reference: "HHM-2026-0417",
    openWindow: true,
    notificationsAllowed: true,
    order: { reference: "HHM-2026-0417", status: "Confirmed" },
    messages: [
      { id: "k1", body: "Is Saturday pickup still available?", time: "3:40 PM", direction: "incoming" },
    ],
  },
  {
    id: "dispatched-order",
    name: "Tharushi Fernando",
    phone: "+94 76 ••• 0416",
    reference: "HHM-2026-0416",
    openWindow: false,
    notificationsAllowed: true,
    order: { reference: "HHM-2026-0416", status: "Dispatched", trackingUrl: "https://example.com/tracking/HHM-2026-0416" },
    messages: [
      { id: "t1", body: "Could you send me the tracking link when the order goes out?", time: "Yesterday", direction: "incoming" },
    ],
  },
  {
    id: "cancelled-order",
    name: "Nimali Wijesinghe",
    phone: "+94 75 ••• 0418",
    reference: "HHM-2026-0418",
    openWindow: false,
    notificationsAllowed: true,
    order: { reference: "HHM-2026-0418", status: "Cancelled" },
    messages: [
      { id: "n1", body: "I need to cancel my cake order because the event moved.", time: "Yesterday", direction: "incoming" },
    ],
  },
  {
    id: "opted-out",
    name: "Ruwan Jayasinghe",
    phone: "+94 70 ••• 0415",
    reference: "HHM-2026-0415",
    openWindow: false,
    notificationsAllowed: false,
    order: { reference: "HHM-2026-0415", status: "Cancelled" },
    messages: [
      { id: "r1", body: "Please stop sending me WhatsApp order updates.", time: "Yesterday", direction: "incoming" },
    ],
  },
];

export const notificationTemplates = [
  { id: "confirmed", label: "Order confirmed" },
  { id: "status", label: "Status update" },
  { id: "cancelled", label: "Order cancelled" },
  { id: "quotation", label: "Quotation ready" },
  { id: "tracking", label: "PickMe Flash tracking" },
] as const;

export type Template = (typeof notificationTemplates)[number]["id"];

export function getTemplateBody(template: Template, conversation: Conversation): string | undefined {
  const { name, order, quotation } = conversation;
  switch (template) {
    case "confirmed":
      return order?.status === "Confirmed"
        ? `Hi ${name}, Hasi’s Home Made has confirmed order ${order.reference}. Thank you for ordering with us!`
        : undefined;
    case "status":
      return order && `Hi ${name}, here’s the latest update from Hasi’s Home Made for order ${order.reference}: ${order.status}.`;
    case "cancelled":
      return order?.status === "Cancelled"
        ? `Hi ${name}, order ${order.reference} from Hasi’s Home Made has been cancelled. Please reply if you have any questions.`
        : undefined;
    case "quotation":
      return quotation && `Hi ${name}, your Hasi’s Home Made quotation ${quotation.reference} is ready. The quoted total is ${quotation.formattedAmount}. Please reply if you’d like to proceed.`;
    case "tracking":
      return order?.status === "Dispatched" && order.trackingUrl
        ? `Hi ${name}, your Hasi’s Home Made order ${order.reference} is on its way. Track it with PickMe Flash: ${order.trackingUrl}`
        : undefined;
  }
}
