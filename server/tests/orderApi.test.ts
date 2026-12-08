import assert from "node:assert/strict";
import test from "node:test";
import type { Request, RequestHandler, Response, Router } from "express";
import type { OrderReviewRouteOptions } from "../src/controllers/order.controller.js";
import apiRoutes from "../src/routes/index.js";
import { createOrderRouter } from "../src/routes/order.routes.js";

const id = "c" + "a".repeat(24);
const ownerId = "c" + "b".repeat(24);
type TestRole = "owner" | "customer" | "inactive" | "missing";

function protectedRouter(options: Partial<OrderReviewRouteOptions> = {}) {
  const verifiedOwners = new WeakMap<Request, string>();
  const authenticate: RequestHandler = (req, res, next) => {
    if (req.headers["x-test-role"] === "missing") {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }
    next();
  };
  const requireOwner: RequestHandler = (req, res, next) => {
    if (req.headers["x-test-role"] !== "owner") {
      res.status(403).json({ success: false, message: "Active owner required" });
      return;
    }
    verifiedOwners.set(req, ownerId);
    next();
  };
  return createOrderRouter(authenticate, requireOwner, {
    getVerifiedOwnerId: (req) => verifiedOwners.get(req),
    integrations: {},
    ...options,
  });
}

// Exercise Express route matching and middleware without opening a listening socket.
function request(router: Router, method: string, url: string, role: TestRole = "owner", body?: unknown) {
  return new Promise<{ status: number; body: unknown }>((resolve, reject) => {
    let status = 200;
    const req = { method, url, headers: { "x-test-role": role }, body } as unknown as Request;
    const res = {
      status(code: number) { status = code; return this; },
      json(payload: unknown) { resolve({ status, body: payload }); return this; },
    } as Response;
    router(req, res, (error?: unknown) => {
      if (error) reject(error);
      else resolve({ status: 404, body: null });
    });
  });
}

test("production order reads require authentication and order review stays unwired", async () => {
  assert.deepEqual(await request(apiRoutes, "GET", "/orders"), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });
  assert.deepEqual(await request(apiRoutes, "GET", `/orders/${id}`), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });
  assert.deepEqual(await request(apiRoutes, "POST", "/orders"), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });
test("the API router protects owner reads and customer checkout while leaving owner writes disabled", async () => {
  for (const [method, path] of [["GET", "/orders"], ["GET", `/orders/${id}`], ["POST", "/orders"]]) {
    assert.deepEqual(await request(apiRoutes, method, path), {
      status: 401, body: { success: false, message: "Authentication required" },
    });
  }
  assert.deepEqual(await request(apiRoutes, "PATCH", `/orders/${id}/status`), { status: 404, body: null });
  assert.deepEqual(await request(apiRoutes, "PATCH", `/orders/${id}/tracking`), { status: 404, body: null });
});

test("all order routes run authentication and active-owner authorization before controllers", async () => {
  const router = protectedRouter();
  const routes = [["GET", "/"], ["GET", `/${id}`], ["PATCH", `/${id}/status`], ["PATCH", `/${id}/tracking`]];
  for (const [method, path] of routes) {
    assert.deepEqual(await request(router, method, path, "missing"), {
      status: 401, body: { success: false, message: "Authentication required" },
    });
    for (const role of ["customer", "inactive"] as const) {
      assert.deepEqual(await request(router, method, path, role), {
        status: 403, body: { success: false, message: "Active owner required" },
      });
    }
  }
});

test("order list rejects malformed, duplicate, and invalid parameters past the default parser limit", async () => {
  const router = protectedRouter();
  for (const [query, message] of [
    ["q=%FF", "Invalid query encoding"],
    ["page=1&page=2", "Repeated order query parameter"],
    ["".padEnd(1001, "&") + "page=0", "page must be a positive integer"],
    ["status=PAID", "Invalid status"],
  ]) {
    assert.deepEqual(await request(router, "GET", `/?${query}`), {
      status: 400, body: { success: false, message },
    });
  }
});

test("invalid identifiers and malformed path encoding produce the order error envelope", async () => {
  const router = protectedRouter();
  for (const path of ["/invalid", "/%FF"]) {
    assert.deepEqual(await request(router, "GET", path), {
      status: 400, body: { success: false, message: "Invalid order ID" },
    });
  }
  assert.deepEqual(await request(router, "PATCH", "/invalid/status"), {
    status: 400, body: { success: false, message: "Invalid order ID" },
  });
});

test("mutation controllers reject malformed bodies and client-supplied actor fields", async () => {
  const router = protectedRouter();
  for (const [path, body] of [
    ["status", null],
    ["status", { action: "advance", expectedStatus: "CONFIRMED", targetStatus: "UNKNOWN" }],
    ["status", { action: "cancel", expectedStatus: "CONFIRMED", reason: " ", changedById: ownerId }],
    ["tracking", { url: "https://tracking.example", role: "OWNER" }],
  ] as const) {
    const result = await request(router, "PATCH", `/${id}/${path}`, "owner", body);
    assert.equal(result.status, 400);
    assert.deepEqual(Object.keys(result.body as object).sort(), ["message", "success"]);
    assert.equal((result.body as { success: boolean }).success, false);
  }
});

test("mutation controllers fail closed without verified identity or configured policies", async () => {
  const body = { action: "confirm", expectedStatus: "PENDING_REVIEW" };
  assert.deepEqual(await request(protectedRouter({ getVerifiedOwnerId: () => undefined }), "PATCH", `/${id}/status`, "owner", body), {
    status: 401, body: { success: false, message: "Verified owner identity is required" },
  });
  assert.deepEqual(await request(protectedRouter(), "PATCH", `/${id}/status`, "owner", body), {
    status: 503, body: { success: false, message: "Order review policy is unavailable" },
  });
  assert.deepEqual(await request(protectedRouter(), "PATCH", `/${id}/tracking`, "owner", { url: "https://tracking.example/1" }), {
    status: 503, body: { success: false, message: "Tracking update policy is unavailable" },
  });
});

test("unexpected controller failures return a generic error without internal details", async () => {
  const router = protectedRouter({ getVerifiedOwnerId: () => { throw new Error("sensitive synthetic detail"); } });
  assert.deepEqual(await request(router, "PATCH", `/${id}/tracking`, "owner", { url: "https://tracking.example/1" }), {
    status: 500, body: { success: false, message: "Failed to update order tracking" },
  });
});
