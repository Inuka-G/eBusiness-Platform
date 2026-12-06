import type { UserRole } from "@prisma/client";
import prisma from "../config/database.js";
import type { AuthenticatedUser } from "../types/express.js";

const SAFE_USER_SELECT = {
  id: true,
  authId: true,
  email: true,
  name: true,
  phone: true,
  address: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface CreateUserData {
  authId: string;
  email?: string | null;
  name: string;
  phone?: string | null;
  address?: string | null;
  role?: UserRole;
}

export interface UpdateUserData {
  authId?: string;
  email?: string | null;
  name?: string;
  phone?: string | null;
  address?: string | null;
  role?: UserRole;
}

export const findUserByAuthId = (
  authId: string,
): Promise<AuthenticatedUser | null> => {
  return prisma.user.findUnique({
    where: { authId },
    select: SAFE_USER_SELECT,
  });
};

export const findUserByEmail = (
  email: string,
): Promise<AuthenticatedUser | null> => {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: SAFE_USER_SELECT,
  });
};

export const findUserByPhone = (
  phone: string,
): Promise<AuthenticatedUser | null> => {
  return prisma.user.findUnique({
    where: { phone },
    select: SAFE_USER_SELECT,
  });
};

export const findUserById = (id: string): Promise<AuthenticatedUser | null> => {
  return prisma.user.findUnique({
    where: { id },
    select: SAFE_USER_SELECT,
  });
};

export const countOwners = (): Promise<number> => {
  return prisma.user.count({
    where: { role: "OWNER" },
  });
};

export const createUser = (data: CreateUserData): Promise<AuthenticatedUser> => {
  return prisma.user.create({
    data: {
      authId: data.authId,
      email: data.email ? data.email.toLowerCase() : null,
      name: data.name,
      phone: data.phone ?? null,
      address: data.address ?? null,
      role: data.role ?? "CUSTOMER",
    },
    select: SAFE_USER_SELECT,
  });
};

export const updateUserById = (
  id: string,
  data: UpdateUserData,
): Promise<AuthenticatedUser> => {
  return prisma.user.update({
    where: { id },
    data: {
      ...data,
      ...(data.email !== undefined
        ? { email: data.email ? data.email.toLowerCase() : null }
        : {}),
    },
    select: SAFE_USER_SELECT,
  });
};
