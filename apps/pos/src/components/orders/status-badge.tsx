import { Badge } from "@/components/ui/badge";
import { orderStatusLabels, orderStatusTone } from "@/lib/orders";
import type { OrderStatus } from "@/types/outletmu";

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge variant={orderStatusTone[status]}>{orderStatusLabels[status]}</Badge>;
}
