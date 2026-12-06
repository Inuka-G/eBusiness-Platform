import assert from "node:assert/strict";
import test from "node:test";
import { calculateQuotation } from "../src/services/costing.service.js";

test("quotation calculation adds costs, margin, delivery and 50% advance", () => {
  const result = calculateQuotation({
    ingredientsCost: 2500,
    labourCost: 800,
    additionalExpenses: 200,
    profitMarginPercent: 20,
    deliveryFee: 400,
  });

  assert.equal(result.baseCost, 3500);
  assert.equal(result.profitMarginAmount, 700);
  assert.equal(result.totalQuotedPrice, 4600);
  assert.equal(result.advancePayment, 2300);
});

test("quotation calculation rejects negative amounts", () => {
  assert.throws(
    () =>
      calculateQuotation({
        ingredientsCost: -1,
        labourCost: 0,
        additionalExpenses: 0,
        profitMarginPercent: 20,
        deliveryFee: 0,
      }),
    /non-negative/,
  );
});
