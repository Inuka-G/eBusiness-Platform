import env from "../src/config/env.js";
import prisma from "../src/config/database.js";
import {
  formatPayHereAmount,
  generatePayHereNotifySignature,
} from "../src/services/payhere.service.js";

const usage = `Usage:
  npm run payhere:notify -- <orderIdOrNumber> [statusCode]

Examples:
  npm run payhere:notify -- ORD-D1A91546FAB1
  npm run payhere:notify -- ORD-D1A91546FAB1 2
  npm run payhere:notify -- ORD-D1A91546FAB1 -2
  npm run payhere:notify -- ORD-D1A91546FAB1 -1
`;

const statusMessageForCode = (code: string): string => {
  switch (code) {
    case "2":
      return "Successfully received the payment";
    case "0":
      return "Payment pending";
    case "-1":
      return "Payment cancelled by customer";
    case "-2":
      return "Payment failed";
    case "-3":
      return "Payment chargedback";
    default:
      return "Unknown status";
  }
};

const main = async () => {
  const [, , targetOrderArg, rawStatusCode = "2"] = process.argv;

  if (!targetOrderArg) {
    console.error(usage);
    process.exitCode = 1;
    return;
  }

  if (!env.payhereMerchantId || !env.payhereMerchantSecret) {
    console.error(
      "Missing PAYHERE_MERCHANT_ID or PAYHERE_MERCHANT_SECRET in environment.",
    );
    process.exitCode = 1;
    return;
  }

  const order = await prisma.order.findFirst({
    where: {
      OR: [{ id: targetOrderArg }, { orderNumber: targetOrderArg }],
    },
    select: {
      id: true,
      orderNumber: true,
      totalAmount: true,
      payments: {
        where: { provider: "PAYHERE", status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true },
      },
    },
  });

  if (!order) {
    console.error(`Order not found for "${targetOrderArg}".`);
    process.exitCode = 1;
    return;
  }

  const amount = formatPayHereAmount(Number(order.totalAmount));
  const currency = "LKR";
  const paymentId = `3200${Date.now().toString().slice(-8)}`;
  const md5sig = generatePayHereNotifySignature({
    merchantId: env.payhereMerchantId,
    orderId: order.id,
    payhereAmount: amount,
    payhereCurrency: currency,
    statusCode: rawStatusCode,
    merchantSecret: env.payhereMerchantSecret,
  });

  const form = new URLSearchParams({
    merchant_id: env.payhereMerchantId,
    order_id: order.id,
    payment_id: paymentId,
    payhere_amount: amount,
    payhere_currency: currency,
    status_code: rawStatusCode,
    md5sig,
    method: "VISA",
    status_message: statusMessageForCode(rawStatusCode),
    custom_2: order.orderNumber,
  });

  if (order.payments[0]?.id) {
    form.set("custom_1", order.payments[0].id);
  }

  const endpoint = `http://localhost:${env.port}/api/payments/notify`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });

  const payload = await response.json().catch(() => null);
  console.log(`POST ${endpoint} -> HTTP ${response.status}`);
  console.log(JSON.stringify(payload, null, 2));

  if (!response.ok) {
    process.exitCode = 1;
  }
};

main()
  .catch((error) => {
    console.error("Failed to send local PayHere notify:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
