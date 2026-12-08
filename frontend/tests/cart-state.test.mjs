import assert from "node:assert/strict";
import test from "node:test";
import {
  addCartItem,
  getCartSummary,
  parseStoredCart,
  removeCartItem,
  setCartItemQuantity,
} from "../lib/cart/cart-state.mjs";

const cake = {
  id: "cake-1",
  name: "Chocolate Cake",
  sellingPrice: "2500.00",
  imageUrl: "/cake.jpg",
  unit: "cake",
};

test("cart parsing tolerates missing, malformed, and non-array storage", () => {
  assert.deepEqual(parseStoredCart(null), []);
  assert.deepEqual(parseStoredCart("not-json"), []);
  assert.deepEqual(parseStoredCart(JSON.stringify({ productId: "cake-1" })), []);
});

test("cart parsing filters invalid entries while retaining valid items", () => {
  const valid = {
    productId: "cake-1",
    name: "Chocolate Cake",
    unitPrice: 2500,
    quantity: 2,
  };
  const invalid = [
    { ...valid, quantity: 0 },
    { ...valid, quantity: 1.5 },
    { ...valid, unitPrice: Number.NaN },
    { ...valid, productId: 1 },
  ];

  assert.deepEqual(parseStoredCart(JSON.stringify([...invalid, valid])), [valid]);
});

test("adding a product stores its price and merges duplicate products", () => {
  const first = addCartItem([], cake, 2);
  const merged = addCartItem(first, { ...cake, sellingPrice: 9999 }, 3);

  assert.deepEqual(first, [
    {
      productId: "cake-1",
      name: "Chocolate Cake",
      unitPrice: 2500,
      imageUrl: "/cake.jpg",
      unit: "cake",
      quantity: 2,
    },
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].quantity, 5);
  assert.equal(merged[0].unitPrice, 2500);
});

test("invalid products are ignored and invalid add quantities default to one", () => {
  assert.deepEqual(addCartItem([], { ...cake, sellingPrice: "bad" }), []);
  assert.deepEqual(addCartItem([], { ...cake, sellingPrice: -1 }), []);
  assert.deepEqual(addCartItem([], { ...cake, id: "" }), []);
  assert.equal(addCartItem([], cake, 0)[0].quantity, 1);
  assert.equal(addCartItem([], cake, 1.2)[0].quantity, 1);
});

test("quantity updates replace counts, ignore fractions, and remove zero counts", () => {
  const items = addCartItem([], cake, 2);
  assert.equal(setCartItemQuantity(items, "cake-1", 4)[0].quantity, 4);
  assert.equal(setCartItemQuantity(items, "cake-1", 1.5)[0].quantity, 2);
  assert.deepEqual(setCartItemQuantity(items, "cake-1", 0), []);
  assert.deepEqual(removeCartItem(items, "cake-1"), []);
});

test("cart summary calculates item count and subtotal", () => {
  const items = addCartItem(addCartItem([], cake, 2), {
    id: "cupcake-1",
    name: "Vanilla Cupcake",
    sellingPrice: 450,
  }, 3);

  assert.deepEqual(getCartSummary(items), { itemCount: 5, subtotal: 6350 });
  assert.deepEqual(getCartSummary([]), { itemCount: 0, subtotal: 0 });
});
