import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import { getAuth, type Auth, type DecodedIdToken } from "firebase-admin/auth";
import env from "./env.js";

/**
 * Initialize a singleton Firebase Admin app using explicit service account
 * credentials when available, falling back to ADC or projectId-only mode
 * (which still verifies ID token signatures via Google's public certs).
 */
const initFirebaseAdmin = (): App => {
  if (getApps().length > 0) {
    return getApp();
  }

  if (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) {
    return initializeApp({
      credential: cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey,
      }),
      projectId: env.firebaseProjectId,
    });
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return initializeApp({
      credential: applicationDefault(),
      projectId: env.firebaseProjectId || undefined,
    });
  }

  return initializeApp({
    projectId: env.firebaseProjectId || undefined,
  });
};

export const firebaseAdminApp = initFirebaseAdmin();
export const firebaseAuth: Auth = getAuth(firebaseAdminApp);

export const hasServiceAccountCredentials = Boolean(
  (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
);

/**
 * Verify a Firebase ID token. Enables revocation checks only when service
 * account credentials are configured (revocation list lookup requires admin credentials).
 */
export const verifyFirebaseIdToken = (token: string): Promise<DecodedIdToken> => {
  return firebaseAuth.verifyIdToken(token, hasServiceAccountCredentials);
};

export const revokeFirebaseTokens = async (uid: string): Promise<void> => {
  if (!hasServiceAccountCredentials) {
    return;
  }
  await firebaseAuth.revokeRefreshTokens(uid);
};
