import type { UserRole } from "@prisma/client";
import type { DecodedIdToken } from "firebase-admin/auth";

export interface AuthenticatedUser {
  id: string;
  authId: string | null;
  email: string | null;
  name: string;
  phone: string | null;
  address: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      firebaseToken?: DecodedIdToken;
    }
  }
}

export {};
