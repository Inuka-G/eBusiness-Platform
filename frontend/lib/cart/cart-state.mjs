/** @typedef {{ productId: string, name: string, unitPrice: number, imageUrl?: string | null, unit?: string, quantity: number }} CartItem */
/** @typedef {{ id: string, name: string, sellingPrice: number | string, imageUrl?: string | null, unit?: string }} CartProduct */

/** @param {string | null} serialized @returns {CartItem[]} */
export function parseStoredCart(serialized) {
  try {
    if (!serialized) return [];
    const parsed = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item) =>
        typeof item?.productId === "string" &&
        typeof item?.name === "string" &&
        Number.isFinite(item?.unitPrice) &&
        Number.isInteger(item?.quantity) &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

/** @param {CartItem[]} items @param {CartProduct} product @param {number} [quantity] @returns {CartItem[]} */
export function addCartItem(items, product, quantity = 1) {
  const unitPrice = Number(product.sellingPrice);
  if (!product.id || !product.name || !Number.isFinite(unitPrice) || unitPrice < 0) {
    return items;
  }

  const amount = Number.isInteger(quantity) && quantity > 0 ? quantity : 1;
  const existing = items.find((item) => item.productId === product.id);
  if (existing) {
    return items.map((item) =>
      item.productId === product.id
        ? { ...item, quantity: item.quantity + amount }
        : item,
    );
  }

  return [
    ...items,
    {
      productId: product.id,
      name: product.name,
      unitPrice,
      imageUrl: product.imageUrl ?? null,
      unit: product.unit ?? "unit",
      quantity: amount,
    },
  ];
}

/** @param {CartItem[]} items @param {string} productId @param {number} quantity @returns {CartItem[]} */
export function setCartItemQuantity(items, productId, quantity) {
  if (!Number.isInteger(quantity)) return items;
  if (quantity < 1) return items.filter((item) => item.productId !== productId);
  return items.map((item) =>
    item.productId === productId ? { ...item, quantity } : item,
  );
}

/** @param {CartItem[]} items @param {string} productId @returns {CartItem[]} */
export function removeCartItem(items, productId) {
  return items.filter((item) => item.productId !== productId);
}

/** @param {CartItem[]} items */
export function getCartSummary(items) {
  return {
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotal: items.reduce((total, item) => total + item.unitPrice * item.quantity, 0),
  };
}
