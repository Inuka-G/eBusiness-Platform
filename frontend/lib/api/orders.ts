import { apiRequest } from "@/lib/api/client";
import type {
  CreateStandardOrderPayload,
  CreateStandardOrderResponse,
} from "@/types/order";

export const createStandardOrder = (
  payload: CreateStandardOrderPayload,
): Promise<CreateStandardOrderResponse> =>
  apiRequest<CreateStandardOrderResponse>("/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
