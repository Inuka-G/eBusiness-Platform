import { sendEmailNotification } from "./email.service.js";
import { sendPushNotification } from "./push.service.js";
import type {
  NotificationInput,
  PushNotificationInput,
} from "./notification.types.js";

export async function notifyCustomer(
  email: NotificationInput,
  push?: PushNotificationInput,
) {
  const results = await Promise.allSettled([
    sendEmailNotification(email),
    ...(push ? [sendPushNotification(push)] : []),
  ]);

  const failures = results.filter(
    (result) => result.status === "rejected",
  );

  if (failures.length > 0) {
    console.error("Some customer notifications failed:", failures);
  }

  return {
    success: failures.length === 0,
    emailAndPushResults: results,
  };
}
