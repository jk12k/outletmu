import type {
  AuditLog,
  Category,
  Order,
  OrderItem,
  Outlet,
  OutletTable,
  Product,
  ProductOption,
  ProductOptionValue,
  StockLog,
  Subscription,
  Transaction,
  User
} from "@prisma/client";

type ProductWithOptions = Product & {
  options: Array<ProductOption & { values: ProductOptionValue[] }>;
};

type SerializeProductOptions = {
  includeCost?: boolean;
};

type CategoryWithProducts = Category & {
  products?: ProductWithOptions[];
};

type StockLogWithProductAndUser = StockLog & {
  product: Pick<Product, "name">;
  createdBy?: { name: string } | null;
};

type OrderWithItems = Order & {
  table?: OutletTable | null;
  transaction?: Pick<Transaction, "id" | "receiptToken"> | null;
  items: Array<
    OrderItem & {
      modifiers: Array<{
        id: string;
        optionId: string | null;
        valueId: string | null;
        optionName: string;
        valueName: string;
        priceDelta: number;
      }>;
    }
  >;
};

type TransactionWithOrder = Transaction & {
  order: OrderWithItems;
};

type AuditLogWithUser = AuditLog & {
  user?: Pick<User, "name" | "email"> | null;
};

export function serializeOutlet(outlet: Outlet) {
  return {
    id: outlet.id,
    slug: outlet.slug,
    name: outlet.name,
    brandName: outlet.brandName,
    type: outlet.type,
    logoUrl: outlet.logoUrl,
    coverUrl: outlet.coverUrl,
    address: outlet.address,
    city: outlet.city,
    whatsapp: outlet.whatsapp,
    phone: outlet.phone ?? "",
    isOpen: outlet.isOpen,
    openHours: outlet.openHours,
    timezone: outlet.timezone,
    averagePrepTimeMinutes: outlet.averagePrepTimeMinutes,
    taxPercent: outlet.taxRate,
    serviceChargePercent: outlet.serviceRate,
    qrisEnabled: outlet.qrisEnabled,
    receiptPaperSize: outlet.receiptPaperSize,
    receiptAutoPrint: outlet.receiptAutoPrint,
    attendanceClockInTime: outlet.attendanceClockInTime,
    attendanceClockOutTime: outlet.attendanceClockOutTime,
    attendanceLateToleranceMinutes: outlet.attendanceLateToleranceMinutes
  };
}

export function serializeTable(table: OutletTable) {
  return {
    id: table.id,
    number: table.number,
    name: table.name,
    token: table.token,
    capacity: table.capacity,
    area: table.area,
    isActive: table.isActive
  };
}

export function serializeCategory(category: CategoryWithProducts) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description ?? undefined,
    sortOrder: category.sortOrder
  };
}

export function serializeProduct(product: ProductWithOptions, options: SerializeProductOptions = {}) {
  const imageUrl = product.image ?? "";
  const serialized = {
    id: product.id,
    outletId: product.outletId,
    categoryId: product.categoryId,
    name: product.name,
    description: product.description,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    image: imageUrl,
    imageUrl,
    badges: product.badges,
    availability: product.availability === "SOLD_OUT" ? "sold-out" : "available",
    stock: product.stock,
    lowStockThreshold: product.lowStockThreshold,
    sku: product.sku,
    isActive: product.isActive,
    options: product.options.map((option) => ({
      id: option.id,
      name: option.name,
      required: option.required,
      type: option.type === "SINGLE" ? "single" : "multiple",
      appliesWhen:
        option.appliesWhenOptionId && option.appliesWhenValueId
          ? {
              optionId: option.appliesWhenOptionId,
              valueId: option.appliesWhenValueId
            }
          : undefined,
      values: option.values.map((value) => ({
        id: value.id,
        name: value.name,
        priceDelta: value.priceDelta,
        available: value.available
      }))
    }))
  };

  return options.includeCost ? { ...serialized, cost: product.cost } : serialized;
}

export function serializeStockLog(log: StockLogWithProductAndUser) {
  return {
    id: log.id,
    outletId: log.outletId,
    productId: log.productId,
    productName: log.product.name,
    type: log.type.toLowerCase(),
    qty: log.quantity,
    previousStock: log.previousStock,
    balanceAfter: log.newStock,
    note: log.note ?? "",
    createdAt: log.createdAt.toISOString(),
    createdBy: log.createdBy?.name ?? "System"
  };
}

export function serializeOrder(order: OrderWithItems) {
  return {
    id: order.id,
    outletId: order.outletId,
    customerMemberId: order.customerMemberId ?? undefined,
    code: order.code,
    source: order.source === "QR_TABLE" ? "qr" : "pos",
    channel: sourceChannel(order.source),
    table: order.table ? serializeTable(order.table) : undefined,
    customerName: order.customerName ?? undefined,
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId ?? "",
      productName: item.productName,
      categoryId: item.categoryId ?? undefined,
      image: serializeOrderItemImage(item.image),
      basePrice: item.basePrice,
      quantity: item.quantity,
      modifiers: item.modifiers.map((modifier) => ({
        optionId: modifier.optionId ?? "",
        optionName: modifier.optionName,
        valueId: modifier.valueId ?? "",
        valueName: modifier.valueName,
        priceDelta: modifier.priceDelta
      })),
      note: item.note ?? undefined,
      totalPrice: item.totalPrice
    })),
    subtotal: order.subtotal,
    serviceCharge: order.serviceCharge,
    tax: order.tax,
    total: order.total,
    status: order.status.toLowerCase(),
    paymentStatus: order.paymentStatus.toLowerCase(),
    paymentMethod: serializePaymentMethod(order.paymentMethod),
    transactionId: order.transaction?.id,
    receiptToken: order.transaction?.receiptToken ?? undefined,
    mockPaymentExpiresAt: order.mockPaymentExpiresAt?.toISOString(),
    mockPaymentScannedAt: order.mockPaymentScannedAt?.toISOString(),
    notes: order.notes ?? undefined,
    createdAt: order.createdAt.toISOString(),
    estimatedReadyAt: order.estimatedReadyAt?.toISOString()
  };
}

export function serializeTransaction(transaction: TransactionWithOrder, cashier?: Pick<User, "name" | "email"> | null) {
  const paidAt = transaction.paidAt ?? transaction.createdAt;

  return {
    id: transaction.id,
    orderId: transaction.orderId,
    outletId: transaction.outletId,
    transactionNumber: transaction.order.code,
    orderCode: transaction.order.code,
    receiptToken: transaction.receiptToken ?? undefined,
    customerName: transaction.order.customerName ?? transaction.order.table?.name ?? undefined,
    cashierId: transaction.cashierId ?? undefined,
    cashierName: cashier?.name ?? "System",
    amount: transaction.amount,
    paidAmount: transaction.paidAmount ?? undefined,
    changeAmount: transaction.changeAmount,
    method: serializePaymentMethod(transaction.method) ?? transaction.method.toLowerCase(),
    status: transaction.status.toLowerCase(),
    paidAt: paidAt.toISOString(),
    createdAt: transaction.createdAt.toISOString(),
    voidedAt: transaction.voidedAt?.toISOString(),
    voidReason: transaction.voidReason ?? undefined,
    order: serializeOrder(transaction.order),
    subtotal: transaction.order.subtotal,
    serviceCharge: transaction.order.serviceCharge,
    tax: transaction.order.tax,
    total: transaction.order.total
  };
}

export function serializeAuditLog(log: AuditLogWithUser) {
  return {
    id: log.id,
    outletId: log.outletId,
    userId: log.userId ?? undefined,
    userName: log.user?.name ?? "System",
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId ?? undefined,
    message: log.message ?? undefined,
    metadata: log.metadata,
    createdAt: log.createdAt.toISOString()
  };
}

function sourceChannel(source: Order["source"]) {
  const channels = {
    QR_TABLE: "qr-table",
    POS: "manual-pos",
    WALK_IN: "walk-in",
    TAKEAWAY: "takeaway"
  } as const;

  return channels[source];
}

function serializePaymentMethod(method?: string | null) {
  return method?.toLowerCase().replaceAll("_", "-");
}

function serializeOrderItemImage(image?: string | null) {
  if (!image) return undefined;
  if (image.startsWith("data:image/")) return undefined;
  return image;
}

export function serializeSubscription(subscription: Subscription | null) {
  if (!subscription) return null;
  return {
    currentPlan: subscription.currentPlan,
    status: subscription.status,
    renewalDate: subscription.renewalDate.toISOString(),
    outletActiveCount: subscription.outletActiveCount,
    addOns: subscription.addOns,
    features: subscription.features
  };
}
