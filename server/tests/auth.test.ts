import assert from "node:assert/strict";
import test from "node:test";
import type { NextFunction, Request, Response } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import { createAuthMiddlewares } from "../src/middleware/auth.middleware.js";
import { requireRole } from "../src/middleware/rbac.middleware.js";
import { AuthServiceError } from "../src/services/auth.service.js";
import type { AuthenticatedUser } from "../src/types/express.js";

const makeMockRes = () => {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
};

const makeMockReq = (headers: Record<string, string> = {}) =>
  ({
    headers,
  }) as unknown as Request;

const sampleToken = {
  uid: "firebase-uid-123",
  email: "customer@example.com",
  email_verified: true,
} as DecodedIdToken;

const samplePhoneToken = {
  uid: "firebase-phone-uid-456",
  phone_number: "+94771234567",
} as DecodedIdToken;

const makeUser = (overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser => ({
  id: "user_1",
  authId: "firebase-uid-123",
  email: "customer@example.com",
  name: "Test User",
  phone: null,
  address: null,
  role: "CUSTOMER",
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

test("authenticate returns 401 when Authorization header is missing or malformed", async () => {
  const { authenticate } = createAuthMiddlewares({
    verifyToken: async () => sampleToken,
    resolveUser: async () => makeUser(),
  });

  const cases: Record<string, string>[] = [
    {},
    { authorization: "Basic abc123" },
    { authorization: "Bearer   " },
  ];

  for (const headers of cases) {
    const req = makeMockReq(headers);
    const res = makeMockRes();
    let nextCalled = false;

    await authenticate(req, res, (() => {
      nextCalled = true;
    }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
  }
});

test("authenticate returns 401 when token verification fails or expires", async () => {
  const expiredError = Object.assign(new Error("Expired"), {
    code: "auth/id-token-expired",
  });
  const { authenticate } = createAuthMiddlewares({
    verifyToken: async () => {
      throw expiredError;
    },
    resolveUser: async () => makeUser(),
  });

  const req = makeMockReq({ authorization: "Bearer expired-token" });
  const res = makeMockRes();
  let nextCalled = false;

  await authenticate(req, res, (() => {
    nextCalled = true;
  }) as NextFunction);

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, {
    success: false,
    message: "Authentication token expired. Please sign in again.",
  });
});

test("authenticate returns 401 when Firebase user has not synced to DB yet", async () => {
  const { authenticate } = createAuthMiddlewares({
    verifyToken: async () => sampleToken,
    resolveUser: async () => null,
  });

  const req = makeMockReq({ authorization: "Bearer valid-token" });
  const res = makeMockRes();
  let nextCalled = false;

  await authenticate(req, res, (() => {
    nextCalled = true;
  }) as NextFunction);

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test("authenticate returns 403 when user is deactivated", async () => {
  const { authenticate } = createAuthMiddlewares({
    verifyToken: async () => sampleToken,
    resolveUser: async () => {
      throw new AuthServiceError(403, "Your account has been deactivated");
    },
  });

  const req = makeMockReq({ authorization: "Bearer valid-token" });
  const res = makeMockRes();

  await authenticate(req, res, (() => {}) as NextFunction);
  assert.equal(res.statusCode, 403);
});

test("authenticate attaches req.user and calls next for active synced user", async () => {
  const activeUser = makeUser({ role: "OWNER" });
  const { authenticate } = createAuthMiddlewares({
    verifyToken: async () => sampleToken,
    resolveUser: async () => activeUser,
  });

  const req = makeMockReq({ authorization: "Bearer valid-token" });
  const res = makeMockRes();
  let nextCalled = false;

  await authenticate(req, res, (() => {
    nextCalled = true;
  }) as NextFunction);

  assert.equal(nextCalled, true);
  assert.equal(req.user?.id, activeUser.id);
  assert.equal(req.user?.role, "OWNER");
  assert.equal(req.firebaseToken?.uid, sampleToken.uid);
});

test("authenticate supports phone-OTP customer tokens without email", async () => {
  const phoneCustomer = makeUser({
    id: "user_phone_1",
    authId: samplePhoneToken.uid,
    email: null,
    phone: "+94771234567",
    role: "CUSTOMER",
  });
  const { authenticate } = createAuthMiddlewares({
    verifyToken: async () => samplePhoneToken,
    resolveUser: async () => phoneCustomer,
  });

  const req = makeMockReq({ authorization: "Bearer valid-phone-token" });
  const res = makeMockRes();
  let nextCalled = false;

  await authenticate(req, res, (() => {
    nextCalled = true;
  }) as NextFunction);

  assert.equal(nextCalled, true);
  assert.equal(req.user?.email, null);
  assert.equal(req.user?.phone, "+94771234567");
  assert.equal(req.user?.role, "CUSTOMER");
});

test("verifyFirebaseToken allows unsynced Firebase users through for /api/auth/sync", async () => {
  const { verifyFirebaseToken } = createAuthMiddlewares({
    verifyToken: async () => sampleToken,
    resolveUser: async () => null,
  });

  const req = makeMockReq({ authorization: "Bearer valid-token" });
  const res = makeMockRes();
  let nextCalled = false;

  await verifyFirebaseToken(req, res, (() => {
    nextCalled = true;
  }) as NextFunction);

  assert.equal(nextCalled, true);
  assert.equal(req.firebaseToken?.uid, sampleToken.uid);
  assert.equal(req.user, undefined);
});

test("optionalAuthenticate continues when no Authorization header is sent", async () => {
  const { optionalAuthenticate } = createAuthMiddlewares({
    verifyToken: async () => sampleToken,
    resolveUser: async () => makeUser(),
  });

  const req = makeMockReq();
  const res = makeMockRes();
  let nextCalled = false;

  await optionalAuthenticate(req, res, (() => {
    nextCalled = true;
  }) as NextFunction);

  assert.equal(nextCalled, true);
  assert.equal(req.user, undefined);
});

test("requireRole enforces role-based access control", () => {
  const ownerOnly = requireRole("OWNER");

  const unauthReq = makeMockReq();
  const unauthRes = makeMockRes();
  ownerOnly(unauthReq, unauthRes, (() => {}) as NextFunction);
  assert.equal(unauthRes.statusCode, 401);

  const customerReq = makeMockReq();
  customerReq.user = makeUser({ role: "CUSTOMER" });
  const customerRes = makeMockRes();
  let customerNext = false;
  ownerOnly(customerReq, customerRes, (() => {
    customerNext = true;
  }) as NextFunction);
  assert.equal(customerNext, false);
  assert.equal(customerRes.statusCode, 403);

  const ownerReq = makeMockReq();
  ownerReq.user = makeUser({ role: "OWNER" });
  const ownerRes = makeMockRes();
  let ownerNext = false;
  ownerOnly(ownerReq, ownerRes, (() => {
    ownerNext = true;
  }) as NextFunction);
  assert.equal(ownerNext, true);
});
