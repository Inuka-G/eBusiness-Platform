import type { UserRole } from "@prisma/client";
import type { DecodedIdToken } from "firebase-admin/auth";
import env from "../config/env.js";
import { revokeFirebaseTokens } from "../config/firebase.js";
import {
  countOwners,
  createUser,
  findUserByAuthId,
  findUserByEmail,
  findUserByPhone,
  updateUserById,
} from "../models/user.model.js";
import type { AuthenticatedUser } from "../types/express.js";

export class AuthServiceError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "AuthServiceError";
    this.statusCode = statusCode;
  }
}

export interface SyncProfileInput {
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  intent?: "CUSTOMER" | "OWNER";
  inviteCode?: string;
}

export interface UpdateProfileInput {
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

const normalizeOptionalText = (
  value: string | null | undefined,
): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const normalizePhone = (
  value: string | null | undefined,
): string | null | undefined => {
  const clean = normalizeOptionalText(value);
  if (!clean) return clean;
  return clean.replace(/[\s()-]/g, "");
};

const isConfiguredOwnerEmail = (email: string): boolean => {
  return env.ownerEmails.includes(email.toLowerCase());
};

const deriveDisplayName = (
  decodedToken: DecodedIdToken,
  explicitName?: string,
): string => {
  const fromInput = explicitName?.trim();
  if (fromInput) return fromInput;

  const fromToken =
    typeof decodedToken.name === "string" ? decodedToken.name.trim() : "";
  if (fromToken) return fromToken;

  const email = decodedToken.email?.trim() ?? "";
  if (email.includes("@")) {
    return email.split("@")[0];
  }

  const phone = decodedToken.phone_number?.trim() ?? "";
  if (phone.length >= 4) {
    return `Customer (${phone.slice(-4)})`;
  }

  return "Customer";
};

const canGrantOwnerRole = async (
  tokenEmail: string | undefined,
  emailVerified: boolean,
  profile: SyncProfileInput,
): Promise<boolean> => {
  if (!tokenEmail) {
    if (profile.intent === "OWNER") {
      throw new AuthServiceError(
        403,
        "Admin accounts must authenticate with email and password",
      );
    }
    return false;
  }

  if (emailVerified && isConfiguredOwnerEmail(tokenEmail)) {
    return true;
  }

  if (profile.intent !== "OWNER") {
    return false;
  }

  if (isConfiguredOwnerEmail(tokenEmail)) {
    return true;
  }

  if (
    env.adminInviteCode &&
    profile.inviteCode &&
    profile.inviteCode.trim() === env.adminInviteCode
  ) {
    return true;
  }

  const existingOwners = await countOwners();
  if (existingOwners === 0) {
    return true;
  }

  throw new AuthServiceError(
    403,
    "Admin registration requires an owner invite code or an authorized owner email",
  );
};

/**
 * Resolve an existing PostgreSQL user for a verified Firebase token.
 * Links by verified email or Firebase-verified phone number when authId is unset.
 */
export const resolveAuthenticatedUser = async (
  decodedToken: DecodedIdToken,
): Promise<AuthenticatedUser | null> => {
  let user = await findUserByAuthId(decodedToken.uid);

  if (!user && decodedToken.email && decodedToken.email_verified) {
    const byEmail = await findUserByEmail(decodedToken.email);
    if (byEmail) {
      if (byEmail.authId && byEmail.authId !== decodedToken.uid) {
        throw new AuthServiceError(
          403,
          "Account is linked to another authentication identity",
        );
      }
      user = await updateUserById(byEmail.id, { authId: decodedToken.uid });
    }
  }

  if (!user && decodedToken.phone_number) {
    const normalizedPhone = normalizePhone(decodedToken.phone_number);
    if (normalizedPhone) {
      const byPhone = await findUserByPhone(normalizedPhone);
      if (byPhone) {
        if (byPhone.authId && byPhone.authId !== decodedToken.uid) {
          throw new AuthServiceError(
            403,
            "Phone number is linked to another authentication identity",
          );
        }
        user = await updateUserById(byPhone.id, { authId: decodedToken.uid });
      }
    }
  }

  if (user && !user.isActive) {
    throw new AuthServiceError(403, "Your account has been deactivated");
  }

  return user;
};

/**
 * Create or synchronize the PostgreSQL user record for a verified Firebase account.
 * Supports both Phone OTP customers (phone_number) and Email/Password admins (email).
 */
export const syncFirebaseUser = async (
  decodedToken: DecodedIdToken,
  profile: SyncProfileInput = {},
): Promise<AuthenticatedUser> => {
  const tokenEmail = decodedToken.email?.trim().toLowerCase();
  const tokenPhone = normalizePhone(decodedToken.phone_number) ?? null;

  if (!tokenEmail && !tokenPhone) {
    throw new AuthServiceError(
      400,
      "Firebase account must have a verified phone number or email address",
    );
  }

  const emailVerified = Boolean(decodedToken.email_verified);
  const grantOwner = await canGrantOwnerRole(tokenEmail, emailVerified, profile);
  const existing = await resolveAuthenticatedUser(decodedToken);

  if (existing) {
    const updates: {
      name?: string;
      email?: string | null;
      phone?: string | null;
      address?: string | null;
      role?: UserRole;
    } = {};

    const cleanName = profile.name?.trim();
    if (cleanName && cleanName !== existing.name) {
      updates.name = cleanName;
    }

    const desiredPhone = tokenPhone ?? normalizePhone(profile.phone);
    if (desiredPhone !== undefined && desiredPhone !== existing.phone) {
      updates.phone = desiredPhone;
    }

    const cleanEmail = tokenEmail ?? normalizeOptionalText(profile.email)?.toLowerCase();
    if (cleanEmail !== undefined && cleanEmail !== existing.email && !existing.email) {
      updates.email = cleanEmail;
    }

    const cleanAddress = normalizeOptionalText(profile.address);
    if (cleanAddress !== undefined && cleanAddress !== existing.address) {
      updates.address = cleanAddress;
    }

    if (grantOwner && existing.role !== "OWNER") {
      updates.role = "OWNER";
    }

    if (Object.keys(updates).length === 0) {
      return existing;
    }

    return updateUserById(existing.id, updates);
  }

  if (tokenEmail) {
    const byEmail = await findUserByEmail(tokenEmail);
    if (byEmail) {
      if (!byEmail.isActive) {
        throw new AuthServiceError(403, "Your account has been deactivated");
      }
      if (byEmail.authId && byEmail.authId !== decodedToken.uid) {
        throw new AuthServiceError(403, "An account with this email already exists");
      }
      if (!emailVerified) {
        throw new AuthServiceError(
          403,
          "Please verify your email address before linking this account",
        );
      }

      return updateUserById(byEmail.id, {
        authId: decodedToken.uid,
        name: profile.name?.trim() || byEmail.name,
        phone: tokenPhone ?? normalizePhone(profile.phone) ?? byEmail.phone,
        address: normalizeOptionalText(profile.address) ?? byEmail.address,
        role: grantOwner ? "OWNER" : byEmail.role,
      });
    }
  }

  const effectivePhone = tokenPhone ?? normalizePhone(profile.phone) ?? null;
  if (effectivePhone) {
    const byPhone = await findUserByPhone(effectivePhone);
    if (byPhone) {
      if (!byPhone.isActive) {
        throw new AuthServiceError(403, "Your account has been deactivated");
      }
      if (byPhone.authId && byPhone.authId !== decodedToken.uid) {
        throw new AuthServiceError(
          403,
          "An account with this phone number already exists",
        );
      }

      return updateUserById(byPhone.id, {
        authId: decodedToken.uid,
        name: profile.name?.trim() || byPhone.name,
        email: tokenEmail ?? byPhone.email,
        address: normalizeOptionalText(profile.address) ?? byPhone.address,
        role: grantOwner ? "OWNER" : byPhone.role,
      });
    }
  }

  return createUser({
    authId: decodedToken.uid,
    email: tokenEmail ?? normalizeOptionalText(profile.email)?.toLowerCase() ?? null,
    name: deriveDisplayName(decodedToken, profile.name),
    phone: effectivePhone,
    address: normalizeOptionalText(profile.address) ?? null,
    role: grantOwner ? "OWNER" : "CUSTOMER",
  });
};

export const updateCurrentUserProfile = async (
  userId: string,
  input: UpdateProfileInput,
): Promise<AuthenticatedUser> => {
  const updates: {
    name?: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } = {};

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) {
      throw new AuthServiceError(400, "Name cannot be empty");
    }
    updates.name = trimmed;
  }

  const cleanEmail = normalizeOptionalText(input.email);
  if (cleanEmail !== undefined) {
    updates.email = cleanEmail ? cleanEmail.toLowerCase() : null;
  }

  const cleanPhone = normalizePhone(input.phone);
  if (cleanPhone !== undefined) {
    updates.phone = cleanPhone;
  }

  const cleanAddress = normalizeOptionalText(input.address);
  if (cleanAddress !== undefined) {
    updates.address = cleanAddress;
  }

  if (Object.keys(updates).length === 0) {
    throw new AuthServiceError(400, "No valid profile fields provided");
  }

  return updateUserById(userId, updates);
};

export const revokeUserSession = async (authId: string | null): Promise<void> => {
  if (!authId) return;
  await revokeFirebaseTokens(authId);
};
