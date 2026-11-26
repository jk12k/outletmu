export type Plan =
  | "starter"
  | "pos-basic"
  | "pro-automation"
  | "business-custom"
  | "enterprise";

export type UserRole =
  | "admin"
  | "owner"
  | "manager"
  | "cashier"
  | "kitchen"
  | "inventory"
  | "staff";

export type OrderStatus = "waiting" | "processing" | "ready" | "completed" | "cancelled";

export type Category = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
};

export type Table = {
  id: string;
  number: string;
  name: string;
  token: string;
  capacity: number;
  area: string;
  isActive: boolean;
};

export type Outlet = {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  type: "cafe" | "restaurant" | "minimarket" | "umkm";
  logoUrl?: string | null;
  coverUrl?: string | null;
  address: string;
  city: string;
  whatsapp?: string | null;
  phone: string;
  plan?: Plan;
  isOpen: boolean;
  openHours: string;
  timezone?: string;
  averagePrepTimeMinutes: number;
  serviceChargePercent: number;
  taxPercent: number;
  qrisEnabled?: boolean;
  receiptPaperSize?: "58mm" | "80mm";
  receiptAutoPrint?: boolean;
  tables: Table[];
};

export type Product = {
  id: string;
  outletId: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  compareAtPrice?: number | null;
  cost?: number;
  image: string;
  imageUrl?: string;
  badges: string[];
  availability: "available" | "sold-out";
  stock: number;
  lowStockThreshold: number;
  sku: string;
  isActive?: boolean;
  options?: ProductOption[];
};

export type ProductOption = {
  id: string;
  name: string;
  required: boolean;
  type: "single" | "multiple";
  appliesWhen?: {
    optionId: string;
    valueId: string;
  };
  values: ProductOptionValue[];
};

export type ProductOptionValue = {
  id: string;
  name: string;
  priceDelta: number;
  available: boolean;
};

export type CartItemModifier = {
  optionId: string;
  optionName: string;
  valueId: string;
  valueName: string;
  priceDelta: number;
};

export type CartItem = {
  id: string;
  productId: string;
  productName: string;
  categoryId?: string;
  image?: string;
  basePrice: number;
  quantity: number;
  modifiers: CartItemModifier[];
  note?: string;
  totalPrice: number;
};

export type OrderItem = CartItem;

export type Order = {
  id: string;
  outletId: string;
  customerMemberId?: string;
  code: string;
  source: "qr" | "pos";
  channel?: "qr-table" | "walk-in" | "takeaway" | "manual-pos";
  table?: Pick<Table, "id" | "number" | "name" | "token">;
  customerName?: string;
  items: OrderItem[];
  subtotal: number;
  serviceCharge: number;
  tax: number;
  total: number;
  status: OrderStatus;
  paymentStatus: "unpaid" | "paid" | "refunded";
  paymentMethod?: "cash" | "qris" | "card" | "transfer" | "member-balance";
  transactionId?: string;
  receiptToken?: string;
  mockPaymentExpiresAt?: string;
  mockPaymentScannedAt?: string;
  notes?: string;
  createdAt: string;
  estimatedReadyAt: string;
};

export type Transaction = {
  id: string;
  orderId: string;
  outletId: string;
  transactionNumber?: string;
  orderCode?: string;
  receiptToken?: string;
  customerName?: string;
  amount: number;
  paidAmount?: number;
  changeAmount?: number;
  method: "cash" | "qris" | "card" | "transfer" | "member-balance";
  status: "success" | "pending" | "failed" | "refunded";
  paidAt: string;
  createdAt?: string;
  cashierId?: string;
  cashierName?: string;
  voidedAt?: string;
  voidReason?: string;
  order?: Order;
  subtotal?: number;
  serviceCharge?: number;
  tax?: number;
  total?: number;
};

export type AuditLog = {
  id: string;
  outletId: string;
  userId?: string;
  userName: string;
  action: string;
  entityType: string;
  entityId?: string;
  message?: string;
  metadata?: unknown;
  createdAt: string;
};

export type StockLog = {
  id: string;
  outletId: string;
  productId: string;
  productName: string;
  type: "opname" | "in" | "out" | "adjustment" | "waste";
  qty: number;
  previousStock?: number;
  balanceAfter: number;
  note: string;
  createdAt: string;
  createdBy: string;
};
