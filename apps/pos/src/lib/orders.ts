import type { OrderStatus } from "@/types/outletmu";

export const orderStatusLabels: Record<OrderStatus, string> = {
  waiting: "Menunggu",
  processing: "Diproses",
  ready: "Siap",
  completed: "Selesai",
  cancelled: "Dibatalkan"
};

export const orderStatusTone: Record<OrderStatus, "warning" | "default" | "success" | "secondary" | "destructive"> = {
  waiting: "warning",
  processing: "default",
  ready: "success",
  completed: "secondary",
  cancelled: "destructive"
};

export const activeOrderStatuses: OrderStatus[] = ["waiting", "processing", "ready", "completed"];

export function getNextStatus(status: OrderStatus): OrderStatus {
  if (status === "waiting") return "processing";
  if (status === "processing") return "ready";
  if (status === "ready") return "completed";
  return status;
}
