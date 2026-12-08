import assert from "node:assert/strict";
import test from "node:test";
import type { AuthenticatedUser } from "../src/types/express.js";
import {
  createStandardOrder,
  OrderServiceError,
  type CreateStandardOrderInput,
} from "../src/services/order.service.js";

const customer: AuthenticatedUser = {
  id: "c" + "a".repeat(24),
  authId: "firebase-customer",
  email: null,
  name: "Sample Customer",
  phone: "+94770000000",
  address: null,
  role: "CUSTOMER",
  isActive: true,
  createdAt: new Date("2026-12-01T00:00:00.000Z"),
  updatedAt: new Date("2026-12-01T00:00:00.000Z"),
};

const cakeId = "c" + "b".repeat(24);
const cupcakeId = "c" + "d".repeat(24);
const products = [
  { id: cakeId, name: "Chocolate Cake", sellingPrice: 2500, estimatedCost: 1200, isAvailable: true },
  { id: cupcakeId, name: "Vanilla Cupcake", sellingPrice: 450, estimatedCost: 200, isAvailable: true },
];

const standardInput = (overrides: Partial<CreateStandardOrderInput> = {}): CreateStandardOrderInput => ({
  items: [{ productId: cakeId, quantity: 2 }, { productId: cupcakeId, quantity: 3 }],
  deliveryArea: "Makola",
  deliveryAddress: "  12 Sample Road  ",
  deliveryPhone: customer.phone!,
  deliveryDate: "2026-12-20",
  deliveryMethod: "PICKME_FLASH",
  deliveryNotes: "  Call on arrival  ",
  paymentMethod: "ONLINE",
  ...overrides,
});

type OrderDb = NonNullable<Parameters<typeof createStandardOrder>[2]>;

function mockDatabase(availableProducts = products) {
  let transactionCalls = 0;
  let productQuery: unknown;
  let createArgs: unknown;

  const tx = {
    product: {
      findMany: async (query: unknown) => {
        productQuery = query;
        return availableProducts;
      },
    },
    order: {
      create: async (args: unknown) => {
        createArgs = args;
        const data = (args as { data: Record<string, unknown> }).data;
        return {
          id: "c" + "e".repeat(24),
          orderNumber: data.orderNumber,
          status: data.status,
          subtotal: data.subtotal,
          deliveryFee: data.deliveryFee,
          totalAmount: data.totalAmount,
          createdAt: new Date("2026-12-08T00:00:00.000Z"),
        };
      },
    },
  };

  const db = {
    $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) => {
      transactionCalls += 1;
      return callback(tx);
    },
  } as unknown as OrderDb;

  return {
    db,
    get transactionCalls() { return transactionCalls; },
    get productQuery() { return productQuery as Record<string, unknown> | undefined; },
    get createArgs() { return createArgs as { data: Record<string, unknown> } | undefined; },
  };
}

async function assertServiceError(
  promise: Promise<unknown>,
  statusCode: number,
  message: string,
) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof OrderServiceError);
    assert.equal(error.statusCode, statusCode);
    assert.equal(error.message, message);
    return true;
  });
}

test("creates a pending standard order using current database prices and delivery fees", async () => {
  const mock = mockDatabase();
  const result = await createStandardOrder(customer, standardInput(), mock.db);

  assert.equal(result.status, "PENDING_REVIEW");
  assert.equal(result.subtotal, 6350);
  assert.equal(result.deliveryFee, 350);
  assert.equal(result.totalAmount, 6700);
  assert.equal(result.paymentMethod, "ONLINE");
  assert.match(result.orderNumber, /^ORD-[A-F0-9]{12}$/);
  assert.equal(mock.transactionCalls, 1);
  assert.deepEqual(mock.productQuery?.where, { id: { in: [cakeId, cupcakeId] } });

  const data = mock.createArgs!.data;
  assert.equal(data.customerId, customer.id);
  assert.equal(data.orderType, "STANDARD");
  assert.equal(data.status, "PENDING_REVIEW");
  assert.equal(data.deliveryAddress, "12 Sample Road");
  assert.equal(data.deliveryFee, 350);
  assert.equal(data.estimatedCost, 3000);
  assert.equal(data.estimatedProfit, 3350);
  assert.equal(data.customerNotes, "Call on arrival");
  assert.equal(data.deliveryNotes, "Area: Makola\nCall on arrival");
  assert.deepEqual(data.items, {
    create: [
      {
        productId: cakeId,
        itemName: "Chocolate Cake",
        quantity: 2,
        unitPrice: 2500,
        estimatedUnitCost: 1200,
        subtotal: 5000,
      },
      {
        productId: cupcakeId,
        itemName: "Vanilla Cupcake",
        quantity: 3,
        unitPrice: 450,
        estimatedUnitCost: 200,
        subtotal: 1350,
      },
    ],
  });
  assert.deepEqual(data.statusHistory, {
    create: {
      status: "PENDING_REVIEW",
      note: "Customer submitted a standard order for owner review.",
      changedById: customer.id,
    },
  });
  assert.deepEqual(data.payments, {
    create: {
      provider: "PAYHERE",
      method: "ONLINE",
      status: "PENDING",
      amount: 6700,
      currency: "LKR",
      notes: "Payment preference recorded; order awaits owner review.",
    },
  });
});

test("pickup orders have no delivery fee", async () => {
  const mock = mockDatabase();
  const result = await createStandardOrder(customer, standardInput({ deliveryMethod: "PICKUP" }), mock.db);

  assert.equal(result.deliveryFee, 0);
  assert.equal(result.totalAmount, 6350);
  assert.equal(mock.createArgs?.data.deliveryFee, 0);
});

test("rejects invalid cart, address, date, and unverified phone before opening a transaction", async () => {
  const cases: Array<[Partial<CreateStandardOrderInput>, string]> = [
    [{ items: [] }, "Add between 1 and 30 products to your order."],
    [{ items: Array.from({ length: 31 }, (_, i) => ({ productId: `p${i}`, quantity: 1 })) }, "Add between 1 and 30 products to your order."],
    [{ items: [{ productId: cakeId, quantity: 1 }, { productId: cakeId, quantity: 2 }] }, "Each product can only appear once in the order."],
    [{ deliveryArea: "Unknown" as CreateStandardOrderInput["deliveryArea"] }, "Choose a supported delivery area."],
    [{ deliveryAddress: "   " }, "Delivery address is required."],
    [{ deliveryDate: "not-a-date" }, "Choose a valid delivery date."],
    [{ deliveryPhone: "+94771111111" }, "Verify the mobile number used for this order."],
  ];

  for (const [overrides, message] of cases) {
    const mock = mockDatabase();
    await assertServiceError(
      createStandardOrder(customer, standardInput(overrides), mock.db),
      400,
      message,
    );
    assert.equal(mock.transactionCalls, 0);
  }
});

test("rejects invalid quantities, missing products, and unavailable products", async () => {
  const invalidQuantity = mockDatabase();
  await assertServiceError(
    createStandardOrder(customer, standardInput({ items: [{ productId: cakeId, quantity: 0 }] }), invalidQuantity.db),
    400,
    "Product quantities must be between 1 and 50.",
  );
  assert.equal(invalidQuantity.createArgs, undefined);

  const missingProduct = mockDatabase([]);
  await assertServiceError(
    createStandardOrder(customer, standardInput({ items: [{ productId: cakeId, quantity: 1 }] }), missingProduct.db),
    404,
    "A selected product no longer exists.",
  );
  assert.equal(missingProduct.createArgs, undefined);

  const unavailableProduct = mockDatabase([{ ...products[0], isAvailable: false }]);
  await assertServiceError(
    createStandardOrder(customer, standardInput({ items: [{ productId: cakeId, quantity: 1 }] }), unavailableProduct.db),
    409,
    "Chocolate Cake is currently unavailable.",
  );
  assert.equal(unavailableProduct.createArgs, undefined);
});
