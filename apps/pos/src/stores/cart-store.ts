"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { POS_CART_VERSION } from "@/lib/cart-persistence";
import type { CartItem, Product, Table } from "@/types/outletmu";

type CartScope = {
  cartVersion: number;
  outletId: string;
  tableId: string;
  tableToken: string;
};

type CartState = {
  cartVersion: number;
  scope?: CartScope;
  table?: Pick<Table, "id" | "number" | "name" | "token">;
  items: CartItem[];
  syncCartScope: (scope: Omit<CartScope, "cartVersion">) => boolean;
  setTable: (table: Pick<Table, "id" | "number" | "name" | "token">) => void;
  addItem: (product: Product) => void;
  addConfiguredItem: (item: CartItem) => void;
  increaseItem: (itemId: string) => void;
  decreaseItem: (itemId: string) => void;
  removeItem: (itemId: string) => void;
  removeItemsByProductIds: (productIds: string[]) => void;
  clearCart: () => void;
  itemCount: () => number;
  subtotal: () => number;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      cartVersion: POS_CART_VERSION,
      scope: undefined,
      table: undefined,
      items: [],
      syncCartScope: (scope) => {
        const current = get().scope;
        const nextScope = { ...scope, cartVersion: POS_CART_VERSION };
        const matches =
          get().cartVersion === POS_CART_VERSION &&
          current?.outletId === scope.outletId &&
          current?.tableId === scope.tableId &&
          current?.tableToken === scope.tableToken;

        if (!matches) {
          const hadCart = get().items.length > 0 || Boolean(get().table);
          set({ cartVersion: POS_CART_VERSION, scope: nextScope, table: undefined, items: [] });
          return hadCart;
        }

        set({ cartVersion: POS_CART_VERSION, scope: nextScope });
        return false;
      },
      setTable: (table) => set({ table }),
      addItem: (product) => {
        if (product.availability === "sold-out" || product.options?.length) {
          return;
        }

        const existing = get().items.find(
          (item) => item.productId === product.id && item.modifiers.length === 0
        );

        if (existing) {
          set({
            items: get().items.map((item) =>
              item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item
            )
          });
          return;
        }

        set({
          items: [
            ...get().items,
            {
              id: crypto.randomUUID(),
              productId: product.id,
              productName: product.name,
              categoryId: product.categoryId,
              image: product.image,
              basePrice: product.price,
              quantity: 1,
              modifiers: [],
              totalPrice: product.price
            }
          ]
        });
      },
      addConfiguredItem: (item) => set({ items: [...get().items, item] }),
      increaseItem: (itemId) =>
        set({
          items: get().items.map((cartItem) =>
            cartItem.id === itemId ? { ...cartItem, quantity: cartItem.quantity + 1 } : cartItem
          )
        }),
      decreaseItem: (itemId) => {
        const item = get().items.find((cartItem) => cartItem.id === itemId);

        if (!item) {
          return;
        }

        if (item.quantity <= 1) {
          set({ items: get().items.filter((cartItem) => cartItem.id !== itemId) });
          return;
        }

        set({
          items: get().items.map((cartItem) =>
            cartItem.id === itemId ? { ...cartItem, quantity: cartItem.quantity - 1 } : cartItem
          )
        });
      },
      removeItem: (itemId) => set({ items: get().items.filter((cartItem) => cartItem.id !== itemId) }),
      removeItemsByProductIds: (productIds) => {
        const invalidIds = new Set(productIds);
        if (!invalidIds.size) return;
        set({ items: get().items.filter((cartItem) => !invalidIds.has(cartItem.productId)) });
      },
      clearCart: () => set({ items: [] }),
      itemCount: () => get().items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal: () => get().items.reduce((sum, item) => sum + item.quantity * item.totalPrice, 0)
    }),
    {
      name: "poskasir-cart-v2",
      storage: createJSONStorage(() => localStorage)
    }
  )
);
