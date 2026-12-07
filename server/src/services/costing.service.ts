export interface QuotationCostInput {
  ingredientsCost: number;
  labourCost: number;
  additionalExpenses: number;
  deliveryFee: number;
  profitMarginPercent: number;
}

export interface QuotationCostBreakdown extends QuotationCostInput {
  baseCost: number;
  profitMarginAmount: number;
  totalQuotedPrice: number;
  advancePayment: number;
}

const money = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export const calculateQuotation = (
  input: QuotationCostInput,
): QuotationCostBreakdown => {
  const values = Object.values(input);
  if (values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error("Quotation amounts must be valid non-negative numbers");
  }

  if (input.profitMarginPercent > 1000) {
    throw new Error("Profit margin is unreasonably high");
  }

  const baseCost = money(
    input.ingredientsCost + input.labourCost + input.additionalExpenses,
  );
  const profitMarginAmount = money(
    baseCost * (input.profitMarginPercent / 100),
  );
  const totalQuotedPrice = money(
    baseCost + profitMarginAmount + input.deliveryFee,
  );

  return {
    ...input,
    ingredientsCost: money(input.ingredientsCost),
    labourCost: money(input.labourCost),
    additionalExpenses: money(input.additionalExpenses),
    deliveryFee: money(input.deliveryFee),
    profitMarginPercent: money(input.profitMarginPercent),
    baseCost,
    profitMarginAmount,
    totalQuotedPrice,
    advancePayment: money(totalQuotedPrice * 0.5),
  };
};
