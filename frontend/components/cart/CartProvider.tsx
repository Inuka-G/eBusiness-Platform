"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  addCartItem,
  getCartSummary,
  parseStoredCart,
  removeCartItem,
  setCartItemQuantity,
} from "@/lib/cart/cart-state.mjs";

const CART_STORAGE_KEY = "hasis-home-made-cart-v1";

export interface CartItem {
  productId: string;
  name: string;
  unitPrice: number;
  imageUrl?: string | null;
  unit?: string;
  quantity: number;
}

export interface CartProduct {
  id: string;
  name: string;
  sellingPrice: number | string;
  imageUrl?: string | null;
  unit?: string;
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  addItem: (product: CartProduct, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function readCart(): CartItem[] {
  return parseStoredCart(window.localStorage.getItem(CART_STORAGE_KEY));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setItems(readCart());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    }
  }, [hydrated, items]);

  const addItem = useCallback((product: CartProduct, quantity = 1) => {
    setItems((current) => addCartItem(current, product, quantity));
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setItems((current) => setCartItemQuantity(current, productId, quantity));
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((current) => removeCartItem(current, productId));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(
    () => {
      const { itemCount, subtotal } = getCartSummary(items);
      return {
        items,
        itemCount,
        subtotal,
        addItem,
        setQuantity,
        removeItem,
        clearCart,
      };
    },
    [items, addItem, setQuantity, removeItem, clearCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("useCart must be used inside CartProvider");
  return cart;
}
