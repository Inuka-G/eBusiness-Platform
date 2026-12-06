import type { Request, Response } from "express";
import {
  AuthServiceError,
  revokeUserSession,
  syncFirebaseUser,
  updateCurrentUserProfile,
} from "../services/auth.service.js";

const handleControllerError = (
  res: Response,
  error: unknown,
  fallbackMessage: string,
): void => {
  if (error instanceof AuthServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  console.error(fallbackMessage, error);
  res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};

export const syncSession = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.firebaseToken) {
      res.status(401).json({
        success: false,
        message: "Valid Firebase token is required",
      });
      return;
    }

    const body = (req.body ?? {}) as {
      name?: unknown;
      email?: unknown;
      phone?: unknown;
      address?: unknown;
      intent?: unknown;
      inviteCode?: unknown;
    };

    const intent =
      body.intent === "OWNER" || body.intent === "CUSTOMER"
        ? body.intent
        : undefined;

    const user = await syncFirebaseUser(req.firebaseToken, {
      name: typeof body.name === "string" ? body.name : undefined,
      email:
        typeof body.email === "string" || body.email === null
          ? body.email
          : undefined,
      phone:
        typeof body.phone === "string" || body.phone === null
          ? body.phone
          : undefined,
      address:
        typeof body.address === "string" || body.address === null
          ? body.address
          : undefined,
      intent,
      inviteCode: typeof body.inviteCode === "string" ? body.inviteCode : undefined,
    });

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    handleControllerError(res, error, "Failed to synchronize user session");
  }
};

export const getMe = (req: Request, res: Response): void => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: req.user,
  });
};

export const updateMe = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const body = (req.body ?? {}) as {
      name?: unknown;
      email?: unknown;
      phone?: unknown;
      address?: unknown;
    };

    const updatedUser = await updateCurrentUserProfile(req.user.id, {
      name: typeof body.name === "string" ? body.name : undefined,
      email:
        typeof body.email === "string" || body.email === null
          ? body.email
          : undefined,
      phone:
        typeof body.phone === "string" || body.phone === null
          ? body.phone
          : undefined,
      address:
        typeof body.address === "string" || body.address === null
          ? body.address
          : undefined,
    });

    res.status(200).json({
      success: true,
      data: updatedUser,
    });
  } catch (error) {
    handleControllerError(res, error, "Failed to update user profile");
  }
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    if (req.user?.authId) {
      await revokeUserSession(req.user.authId);
    }

    res.status(200).json({
      success: true,
      message: "Signed out successfully",
    });
  } catch (error) {
    handleControllerError(res, error, "Failed to revoke session");
  }
};
