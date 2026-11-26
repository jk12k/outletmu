import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { ReceiptDocument } from "@/components/transactions/receipt-document";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeOrder, serializeOutlet } from "@/lib/serializers";
import type { Order } from "@/types/outletmu";

export const dynamic = "force-dynamic";

type OrderReceiptPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
};

export default async function OrderReceiptPage({ params, searchParams }: OrderReceiptPageProps) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER, Role.CASHIER]);
  if (!auth.ok) notFound();

  const { id } = await params;
  const { print } = await searchParams;
  const order = await prisma.order.findFirst({
    where: { id, outletId: auth.user.outletId },
    include: {
      cashier: { select: { name: true } },
      table: true,
      transaction: { select: { id: true, receiptToken: true } },
      items: {
        orderBy: { createdAt: "asc" },
        include: { modifiers: true }
      }
    }
  });

  if (!order) notFound();

  const outlet = await prisma.outlet.findUnique({ where: { id: auth.user.outletId } });
  if (!outlet) notFound();

  return (
    <ReceiptDocument
      order={serializeOrder(order) as Order}
      outlet={serializeOutlet(outlet)}
      initialPaper={outlet.receiptPaperSize === "80mm" ? "80" : "58"}
      autoPrint={print === "1"}
      backHref="/orders"
      cashierName={order.cashier?.name ?? "System"}
    />
  );
}
