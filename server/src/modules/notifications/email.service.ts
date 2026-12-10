import type { NotificationInput } from "./notification.types.js";

export async function sendEmailNotification(
  input: NotificationInput,
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey || !from) {
    throw new Error("Resend configuration is missing from the root .env file.");
  }

  if (!input.recipientEmail) {
    throw new Error("Customer email address is required.");
  }

  const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (char) => {
      const entities: Record<string, string> = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return entities[char];
    });

  const action = input.actionUrl
    ? `<p><a href="${escapeHtml(input.actionUrl)}">View details</a></p>`
    : "";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [
        process.env.NODE_ENV === "development" &&
        process.env.RESEND_TEST_TO_EMAIL
          ? process.env.RESEND_TEST_TO_EMAIL
          : input.recipientEmail,
      ],
      subject: input.subject,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto">
          <h2>Hasi's Home Made</h2>
          <p>Hello ${escapeHtml(input.customerName)},</p>
          <p>${escapeHtml(input.message).replace(/\n/g, "<br>")}</p>
          ${action}
          <p>Thank you for choosing Hasi's Home Made!</p>
        </div>
      `,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Email delivery failed: ${error}`);
  }

  const result = (await response.json()) as { id?: string };
  console.log("Notification email accepted:", result.id);
}


