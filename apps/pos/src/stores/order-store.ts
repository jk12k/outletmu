"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mockOrders } from "@/data/mock-orders";
import type { Order, OrderStatus } from "@/types/outletmu";

type OrderState = {
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  addOrder: (order: Order) => void;
  updateStatus: (orderId: string, status: OrderStatus) => void;
  clearDemoOrders: () => void;
  resetOrders: () => void;
};

export const useOrderStore = create<OrderState>()(
  persist(
    (set, get) => ({
      orders: mockOrders,
      setOrders: (orders) => set({ orders }),
      addOrder: (order) => set({ orders: [order, ...get().orders] }),
      updateStatus: (orderId, status) =>
        set({
          orders: get().orders.map((order) =>
            order.id === orderId
              ? {
                  ...order,
                  status
                }
              : order
          )
        }),
      clearDemoOrders: () => set({ orders: [] }),
      resetOrders: () => set({ orders: mockOrders })
    }),
    {
      name: "poskasir-orders-v2",
      storage: createJSONStorage(() => localStorage)
    }
  )
);
