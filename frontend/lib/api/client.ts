import { getFirebaseAuth } from "@/lib/auth/firebase";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5050/api";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface ApiRequestOptions extends RequestInit {
  tokenOverride?: string;
  skipAuth?: boolean;
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  message?: string;
}

const getIdToken = async (forceRefresh = false): Promise<string | null> => {
  const auth = getFirebaseAuth();
  const currentUser = auth?.currentUser;
  if (!currentUser) return null;
  return currentUser.getIdToken(forceRefresh);
};

const executeFetch = async (
  path: string,
  options: ApiRequestOptions,
  token: string | null,
): Promise<Response> => {
  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return fetch(`${API_URL}${normalizedPath}`, {
    ...options,
    headers,
  });
};

export const apiRequest = async <T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> => {
  const { tokenOverride, skipAuth = false, ...fetchOptions } = options;

  let token: string | null = null;
  if (!skipAuth) {
    token = tokenOverride ?? (await getIdToken(false));
  }

  let response = await executeFetch(path, fetchOptions, token);

  // Retry once with a freshly rotated Firebase ID token if the backend returned 401
  if (response.status === 401 && !skipAuth && !tokenOverride) {
    const refreshedToken = await getIdToken(true);
    if (refreshedToken && refreshedToken !== token) {
      response = await executeFetch(path, fetchOptions, refreshedToken);
    }
  }

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || (payload && payload.success === false)) {
    throw new ApiError(
      response.status,
      payload?.message || `Request failed with status ${response.status}`,
    );
  }

  return (payload?.data as T) ?? (undefined as T);
};
