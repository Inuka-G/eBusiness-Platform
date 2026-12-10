import { getMessaging } from "firebase-admin/messaging";
import { firebaseAdminApp } from "../../config/firebase.js";
import type { PushNotificationInput } from "./notification.types.js";

export async function sendPushNotification(
  input: PushNotificationInput,
): Promise<void> {
  if (!input.token) {
    throw new Error("Customer device token is required.");
  }

  const result = await getMessaging(firebaseAdminApp).send({
    token: input.token,
    notification: {
      title: input.title,
      body: input.body,
    },
    data: input.data ?? {},
    webpush: {
      notification: {
        icon: "/favicon.ico",
      },
    },
  });

  console.log("Push notification sent:", result);
}
