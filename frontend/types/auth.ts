export type UserRole = "CUSTOMER" | "OWNER";

export interface AuthUser {
  id: string;
  authId: string | null;
  email: string | null;
  name: string;
  phone: string | null;
  address: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SyncUserPayload {
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  intent?: UserRole;
  inviteCode?: string;
}

export interface UpdateProfilePayload {
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

export interface AdminLoginPayload {
  email: string;
  password: string;
}

export interface AdminRegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  inviteCode?: string;
}

export interface PhoneVerifyProfile {
  name?: string;
  address?: string;
}
