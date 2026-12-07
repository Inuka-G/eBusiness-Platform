"use client";

import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateProfile,
  type ApplicationVerifier,
  type ConfirmationResult,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  logoutServerSession,
  syncUserSession,
  updateCurrentUser,
} from "@/lib/api/auth";
import {
  getFirebaseAuth,
  isFirebaseConfigured,
  requireFirebaseAuth,
} from "@/lib/auth/firebase";
import type {
  AdminLoginPayload,
  AdminRegisterPayload,
  AuthUser,
  PhoneVerifyProfile,
  UpdateProfilePayload,
} from "@/types/auth";

export interface AuthContextValue {
  user: AuthUser | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  isConfigured: boolean;
  error: string | null;
  clearError: () => void;
  sendCustomerOtp: (
    phoneNumber: string,
    verifier: ApplicationVerifier,
  ) => Promise<ConfirmationResult>;
  verifyCustomerOtp: (
    confirmationResult: ConfirmationResult,
    otpCode: string,
    profile?: PhoneVerifyProfile,
  ) => Promise<AuthUser>;
  signInAdminWithEmail: (payload: AdminLoginPayload) => Promise<AuthUser>;
  registerAdminWithEmail: (payload: AdminRegisterPayload) => Promise<AuthUser>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<AuthUser>;
  refreshUser: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

const formatFirebaseError = (err: unknown): string => {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = String((err as { code?: unknown }).code);
    switch (code) {
      case "auth/invalid-credential":
      case "auth/user-not-found":
      case "auth/wrong-password":
        return "Invalid email or password.";
      case "auth/email-already-in-use":
        return "An account with this email already exists.";
      case "auth/weak-password":
        return "Password should be at least 6 characters.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/invalid-phone-number":
        return "Please enter a valid phone number with country code (e.g. +94771234567).";
      case "auth/invalid-verification-code":
        return "Invalid OTP code. Please check the SMS and try again.";
      case "auth/code-expired":
        return "OTP code expired. Please request a new code.";
      case "auth/missing-phone-number":
        return "Please enter your phone number.";
      case "auth/quota-exceeded":
        return "SMS quota exceeded for now. Please try again later.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      case "auth/captcha-check-failed":
        return "reCAPTCHA verification failed. Please refresh and try again.";
      default:
        break;
    }
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return "Authentication failed. Please try again.";
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const skipNextListenerSyncRef = useRef(false);
  const syncedUidRef = useRef<string | null>(null);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      return;
    }

    const unsubscribe = onIdTokenChanged(auth, async (nextFirebaseUser) => {
      setFirebaseUser(nextFirebaseUser);

      if (!nextFirebaseUser) {
        syncedUidRef.current = null;
        setUser(null);
        setLoading(false);
        return;
      }

      if (skipNextListenerSyncRef.current) {
        return;
      }

      if (syncedUidRef.current === nextFirebaseUser.uid) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const token = await nextFirebaseUser.getIdToken();
        const syncedUser = await syncUserSession({}, token);
        syncedUidRef.current = nextFirebaseUser.uid;
        setUser(syncedUser);
        setError(null);
      } catch (err) {
        syncedUidRef.current = null;
        setUser(null);
        setError(formatFirebaseError(err));
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const sendCustomerOtp = useCallback(
    async (
      phoneNumber: string,
      verifier: ApplicationVerifier,
    ): Promise<ConfirmationResult> => {
      const auth = requireFirebaseAuth();
      setError(null);

      try {
        return await signInWithPhoneNumber(auth, phoneNumber, verifier);
      } catch (err) {
        const message = formatFirebaseError(err);
        setError(message);
        throw new Error(message);
      }
    },
    [],
  );

  const verifyCustomerOtp = useCallback(
    async (
      confirmationResult: ConfirmationResult,
      otpCode: string,
      profile: PhoneVerifyProfile = {},
    ): Promise<AuthUser> => {
      setError(null);
      skipNextListenerSyncRef.current = true;
      setLoading(true);

      try {
        const credential = await confirmationResult.confirm(otpCode.trim());
        const cleanName = profile.name?.trim();
        if (cleanName && !credential.user.displayName) {
          await firebaseUpdateProfile(credential.user, {
            displayName: cleanName,
          });
        }

        const token = await credential.user.getIdToken(true);
        const syncedUser = await syncUserSession(
          {
            name: cleanName || undefined,
            address: profile.address?.trim() || undefined,
            intent: "CUSTOMER",
          },
          token,
        );

        syncedUidRef.current = credential.user.uid;
        setFirebaseUser(credential.user);
        setUser(syncedUser);
        return syncedUser;
      } catch (err) {
        const message = formatFirebaseError(err);
        setError(message);
        throw new Error(message);
      } finally {
        skipNextListenerSyncRef.current = false;
        setLoading(false);
      }
    },
    [],
  );

  const signInAdminWithEmail = useCallback(
    async ({ email, password }: AdminLoginPayload): Promise<AuthUser> => {
      const auth = requireFirebaseAuth();
      setError(null);
      skipNextListenerSyncRef.current = true;
      setLoading(true);

      try {
        const credential = await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        const token = await credential.user.getIdToken(true);
        const syncedUser = await syncUserSession({}, token);

        if (syncedUser.role !== "OWNER") {
          await firebaseSignOut(auth);
          syncedUidRef.current = null;
          setFirebaseUser(null);
          setUser(null);
          throw new Error(
            "This account does not have kitchen owner (admin) access.",
          );
        }

        syncedUidRef.current = credential.user.uid;
        setFirebaseUser(credential.user);
        setUser(syncedUser);
        return syncedUser;
      } catch (err) {
        const message = formatFirebaseError(err);
        setError(message);
        throw new Error(message);
      } finally {
        skipNextListenerSyncRef.current = false;
        setLoading(false);
      }
    },
    [],
  );

  const registerAdminWithEmail = useCallback(
    async ({
      name,
      email,
      password,
      phone,
      inviteCode,
    }: AdminRegisterPayload): Promise<AuthUser> => {
      const auth = requireFirebaseAuth();
      setError(null);
      skipNextListenerSyncRef.current = true;
      setLoading(true);

      let createdUser: FirebaseUser | null = null;
      try {
        const credential = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        createdUser = credential.user;

        const cleanName = name.trim();
        if (cleanName) {
          await firebaseUpdateProfile(credential.user, {
            displayName: cleanName,
          });
        }

        const token = await credential.user.getIdToken(true);
        const syncedUser = await syncUserSession(
          {
            name: cleanName,
            phone: phone?.trim() || null,
            intent: "OWNER",
            inviteCode: inviteCode?.trim() || undefined,
          },
          token,
        );

        syncedUidRef.current = credential.user.uid;
        setFirebaseUser(credential.user);
        setUser(syncedUser);
        return syncedUser;
      } catch (err) {
        if (createdUser) {
          await firebaseSignOut(auth).catch(() => undefined);
          await createdUser.delete().catch(() => undefined);
        }
        const message = formatFirebaseError(err);
        setError(message);
        throw new Error(message);
      } finally {
        skipNextListenerSyncRef.current = false;
        setLoading(false);
      }
    },
    [],
  );

  const updateProfile = useCallback(
    async (payload: UpdateProfilePayload): Promise<AuthUser> => {
      const updated = await updateCurrentUser(payload);
      setUser(updated);
      return updated;
    },
    [],
  );

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const auth = getFirebaseAuth();
    const current = auth?.currentUser;
    if (!current) {
      setUser(null);
      return null;
    }

    const token = await current.getIdToken(true);
    const syncedUser = await syncUserSession({}, token);
    syncedUidRef.current = current.uid;
    setUser(syncedUser);
    return syncedUser;
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    const auth = getFirebaseAuth();
    try {
      if (auth?.currentUser) {
        await logoutServerSession().catch(() => undefined);
      }
    } finally {
      if (auth) {
        await firebaseSignOut(auth);
      }
      syncedUidRef.current = null;
      setFirebaseUser(null);
      setUser(null);
      setError(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      firebaseUser,
      loading,
      isConfigured: isFirebaseConfigured,
      error,
      clearError,
      sendCustomerOtp,
      verifyCustomerOtp,
      signInAdminWithEmail,
      registerAdminWithEmail,
      updateProfile,
      refreshUser,
      signOut,
    }),
    [
      user,
      firebaseUser,
      loading,
      error,
      clearError,
      sendCustomerOtp,
      verifyCustomerOtp,
      signInAdminWithEmail,
      registerAdminWithEmail,
      updateProfile,
      refreshUser,
      signOut,
    ],
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}
