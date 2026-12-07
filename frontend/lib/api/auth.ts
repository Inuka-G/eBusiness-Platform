import { apiRequest } from "@/lib/api/client";
import type {
  AuthUser,
  SyncUserPayload,
  UpdateProfilePayload,
} from "@/types/auth";

export const syncUserSession = (
  payload: SyncUserPayload = {},
  tokenOverride?: string,
): Promise<AuthUser> => {
  return apiRequest<AuthUser>("/auth/sync", {
    method: "POST",
    body: JSON.stringify(payload),
    tokenOverride,
  });
};

export const fetchCurrentUser = (): Promise<AuthUser> => {
  return apiRequest<AuthUser>("/auth/me", {
    method: "GET",
  });
};

export const updateCurrentUser = (
  payload: UpdateProfilePayload,
): Promise<AuthUser> => {
  return apiRequest<AuthUser>("/auth/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
};

export const logoutServerSession = (): Promise<void> => {
  return apiRequest<void>("/auth/logout", {
    method: "POST",
  });
};
