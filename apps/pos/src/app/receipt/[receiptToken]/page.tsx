import { notFound } from "next/navigation";
import { PaymentStatus, TransactionStatus } from "@prisma/client";
import {
  CustomerReceiptDocument,
  type CustomerReceiptData,
  type CustomerReceiptOutlet
} from "@/components/transactions/customer-receipt-document";
import { prisma } from "@/lib/prisma";
import { normalizeReceiptToken } from "@/lib/receipt-token";

export const dynamic = "force-dynamic";

type CustomerReceiptPageProps = {
  params: Promise<{ receiptToken: string }>;
};

export default async function CustomerReceiptPage({ params }: CustomerReceiptPageProps) {
  const { receiptToken } = await params;
  const token = normalizeReceiptToken(receiptToken);
  if (!token) notFound();

  const transaction = await prisma.transaction.findFirst({
    where: {
      receiptToken: token,
      status: TransactionStatus.SUCCESS,
      order: { paymentStatus: PaymentStatus.PAID }
    },
    include: {
      outlet: true,
      order: {
        include: {
          table: true,
          items: {
            orderBy: { createdAt: "asc" },
            include: { modifiers: true }
          }
        }
      }
    }
  });

  if (!transaction?.receiptToken) notFound();

  const outlet: CustomerReceiptOutlet = {
    slug: transaction.outlet.slug,
    name: transaction.outlet.name,
    brandName: transaction.outlet.brandName,
    address: transaction.outlet.address,
    city: transaction.outlet.city,
    phone: transaction.outlet.phone,
    whatsapp: transaction.outlet.whatsapp,
    timezone: transaction.outlet.timezone
  };

  const receipt: CustomerReceiptData = {
    receiptToken: transaction.receiptToken,
    transactionNumber: transaction.order.code,
    paidAt: (transaction.paidAt ?? transaction.createdAt).toISOString(),
    method: transaction.method.toLowerCase().replaceAll("_", "-"),
    customerName: transaction.order.customerName,
    tableName: transaction.order.table?.name ?? null,
    subtotal: transaction.order.subtotal,
    serviceCharge: transaction.order.serviceCharge,
    tax: transaction.order.tax,
    total: transaction.order.total,
    items: transaction.order.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.totalPrice,
      subtotal: item.totalPrice * item.quantity,
      modifiers: item.modifiers.map((modifier) => ({
        id: modifier.id,
        optionName: modifier.optionName,
        valueName: modifier.valueName,
        priceDelta: modifier.priceDelta
      }))
    }))
  };

  return <CustomerReceiptDocument outlet={outlet} receipt={receipt} />;
}
