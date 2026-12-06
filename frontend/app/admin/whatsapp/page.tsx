import type { Metadata } from "next";
import WhatsAppInbox from "./whatsapp-inbox";

export const metadata: Metadata = {
  title: "WhatsApp Cloud API Inbox | Hasi’s Home Made",
};

export default function WhatsAppPage() {
  return <WhatsAppInbox />;
}
