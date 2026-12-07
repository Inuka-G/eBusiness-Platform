import type { NextFunction, Request, Response } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import env from "../config/env.js";
import { verifyFirebaseIdToken } from "../config/firebase.js";
import {
  AuthServiceError,
  resolveAuthenticatedUser,
} from "../services/auth.service.js";
import type { AuthenticatedUser } from "../types/express.js";

export interface AuthMiddlewareDeps {
  verifyToken: (token: string) => Promise<DecodedIdToken>;
  resolveUser: (token: DecodedIdToken) => Promise<AuthenticatedUser | null>;
}

const defaultDeps: AuthMiddlewareDeps = {
  verifyToken: verifyFirebaseIdToken,
  resolveUser: resolveAuthenticatedUser,
};

const extractBearerToken = (authHeader?: string): string | null => {
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(" ");
  if (!scheme || scheme.toLowerCase() !== "bearer" || !token?.trim()) {
    return null;
  }
  return token.trim();
};

const handleTokenVerificationFailure = (res: Response, error: unknown): void => {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  const rawMessage = error instanceof Error ? error.message : String(error);

  console.error("Firebase token verification failed:", code || rawMessage, error);

  if (code === "auth/id-token-expired") {
    res.status(401).json({
      success: false,
      message: "Authentication token expired. Please sign in again.",
    });
    return;
  }

  if (code === "auth/id-token-revoked") {
    res.status(401).json({
      success: false,
      message: "Session has been revoked. Please sign in again.",
    });
    return;
  }

  res.status(401).json({
    success: false,
    message:
      env.nodeEnv === "production"
        ? "Invalid or expired authentication token"
        : `Invalid or expired authentication token${code ? ` (${code})` : ""}: ${rawMessage}`,
  });
};

const handleUserResolutionFailure = (res: Response, error: unknown): void => {
  if (error instanceof AuthServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  console.error("Authenticated user lookup failed:", error);
  res.status(500).json({
    success: false,
    message:
      env.nodeEnv === "production"
        ? "Failed to load user session"
        : error instanceof Error
          ? error.message
          : "Failed to load user session",
  });
};

export const createAuthMiddlewares = (deps: AuthMiddlewareDeps = defaultDeps) => {
  /**
   * Verifies the Firebase ID token and attaches req.firebaseToken (and req.user if already synced).
   * Used by POST /api/auth/sync before a PostgreSQL User record may exist.
   */
  const verifyFirebaseToken = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({
        success: false,
        message: "Missing or invalid Authorization header",
      });
      return;
    }

    let decodedToken: DecodedIdToken;
    try {
      decodedToken = await deps.verifyToken(token);
    } catch (error) {
      handleTokenVerificationFailure(res, error);
      return;
    }

    req.firebaseToken = decodedToken;

    try {
      const user = await deps.resolveUser(decodedToken);
      if (user) {
        req.user = user;
      }
      next();
    } catch (error) {
      handleUserResolutionFailure(res, error);
    }
  };

  /**
   * Requires both a valid Firebase ID token and a synced, active PostgreSQL User record.
   */
  const authenticate = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    let decodedToken: DecodedIdToken;
    try {
      decodedToken = await deps.verifyToken(token);
    } catch (error) {
      handleTokenVerificationFailure(res, error);
      return;
    }

    req.firebaseToken = decodedToken;

    try {
      const user = await deps.resolveUser(decodedToken);
      if (!user) {
        res.status(401).json({
          success: false,
          message: "User profile not registered. Please complete sign-in sync.",
        });
        return;
      }

      req.user = user;
      next();
    } catch (error) {
      handleUserResolutionFailure(res, error);
    }
  };

  /**
   * Attaches req.firebaseToken and req.user when a valid token is present,
   * while allowing unauthenticated requests to proceed.
   */
  const optionalAuthenticate = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      next();
      return;
    }

    let decodedToken: DecodedIdToken;
    try {
      decodedToken = await deps.verifyToken(token);
    } catch {
      next();
      return;
    }

    req.firebaseToken = decodedToken;

    try {
      const user = await deps.resolveUser(decodedToken);
      if (user) {
        req.user = user;
      }
      next();
    } catch (error) {
      if (error instanceof AuthServiceError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  };

  return {
    verifyFirebaseToken,
    authenticate,
    optionalAuthenticate,
  };
};

export const { verifyFirebaseToken, authenticate, optionalAuthenticate } =
  createAuthMiddlewares();
