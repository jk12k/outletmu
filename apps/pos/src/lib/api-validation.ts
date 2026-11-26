import { ExpenseCategory, OrderStatus, PaymentMethod, PaymentStatus, Role } from "@prisma/client";
import { z } from "zod";
import { normalizeWhatsappPhone } from "@/lib/phone";

export const tableAreaValues = ["Indoor", "Outdoor", "Lantai 1", "Lantai 2", "Lantai 3", "Lantai 4", "Lantai 5"] as const;

const trimmedString = z.string().trim();
const optionalText = z
  .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.optional())
  .optional();
const optionalNote = z
  .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.max(240).optional())
  .optional();
const nullableNote = z
  .preprocess(
    (value) => (value === null || value === "" ? null : value),
    z.union([trimmedString.max(240), z.null()]).optional()
  )
  .optional();
const nonNegativeInt = z.coerce.number().int().min(0);
const optionalNonNegativeInt = z
  .preprocess(
    (value) => (value === null || value === "" || typeof value === "undefined" ? undefined : value),
    z.coerce.number().int().min(0).optional()
  )
  .optional();
const nullableNonNegativeInt = z
  .preprocess(
    (value) => (value === "" || typeof value === "undefined" ? undefined : value),
    z.union([z.coerce.number().int().min(0), z.null()]).optional()
  )
  .optional();
const positiveInt = z.coerce.number().int().min(1);
const optionalUrlLike = z
  .preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    z
      .string()
      .trim()
      .max(2048, "URL gambar terlalu besar.")
      .refine(
        (value) => !value || value.startsWith("http://") || value.startsWith("https://"),
        "Gunakan URL gambar valid."
      )
      .optional()
  )
  .optional();
const optionalProductImageUrl = z
  .preprocess(
    (value) => (value === null || value === "" ? null : value),
    z
      .union([
        z
          .string()
          .trim()
          .max(2048, "URL gambar terlalu besar.")
          .refine(
            (value) =>
              value.startsWith("http://") ||
              value.startsWith("https://") ||
              (value.startsWith("/uploads/products/") && !value.includes("..") && !value.includes("\\")) ||
              (value.startsWith("/images/products/") && !value.includes("..") && !value.includes("\\")),
            "Gunakan URL gambar valid."
          ),
        z.null()
      ])
      .optional()
  )
  .optional();

const modifierSchema = z.object({
  optionId: trimmedString.max(128).optional(),
  valueId: trimmedString.max(128).optional(),
  optionName: trimmedString.max(80).optional(),
  valueName: trimmedString.max(80).optional()
});

const selectedOptionSchema = z.object({
  optionId: trimmedString.max(128).optional(),
  optionName: trimmedString.max(80).optional(),
  choiceId: trimmedString.max(128).optional(),
  choiceName: trimmedString.max(80).optional(),
  valueId: trimmedString.max(128).optional(),
  valueName: trimmedString.max(80).optional(),
  priceDelta: z.coerce.number().int().optional()
});

const productOptionValueSchema = z.object({
  id: optionalText,
  name: trimmedString.min(1, "Nama pilihan wajib diisi.").max(80),
  priceDelta: nonNegativeInt.optional().default(0),
  additionalPrice: nonNegativeInt.optional(),
  available: z.boolean().optional().default(true),
  isActive: z.boolean().optional(),
  sortOrder: nonNegativeInt.optional()
});

const productOptionGroupSchema = z.object({
  id: optionalText,
  name: trimmedString.min(1, "Nama opsi wajib diisi.").max(80),
  type: z.enum(["single", "multiple", "SINGLE", "MULTIPLE"]).optional().default("single"),
  selectionType: z.enum(["single", "multiple", "SINGLE", "MULTIPLE"]).optional(),
  required: z.boolean().optional().default(false),
  sortOrder: nonNegativeInt.optional(),
  values: z.array(productOptionValueSchema).max(24).optional().default([]),
  options: z.array(productOptionValueSchema).max(24).optional(),
  choices: z.array(productOptionValueSchema).max(24).optional()
});

export const orderItemSchema = z
  .object({
    productId: trimmedString.min(1, "Product wajib dipilih.").max(128),
    quantity: positiveInt,
    note: optionalNote,
    modifiers: z.array(modifierSchema).optional().default([]),
    selectedOptions: z.array(selectedOptionSchema).optional().default([])
  })
  .transform((item) => ({
    productId: item.productId,
    quantity: item.quantity,
    note: item.note,
    modifiers: normalizeIncomingModifiers(item.modifiers, item.selectedOptions)
  }));

export const productCreateSchema = z.object({
  name: trimmedString.min(1, "Nama produk wajib diisi.").max(120),
  categoryId: trimmedString.min(1, "Kategori wajib dipilih.").max(128),
  sku: z
    .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.max(64).optional())
    .optional(),
  description: trimmedString.max(1000).optional().default(""),
  price: nonNegativeInt,
  compareAtPrice: nullableNonNegativeInt,
  cost: nonNegativeInt.optional().default(0),
  costPrice: nonNegativeInt.optional(),
  image: optionalProductImageUrl,
  imageUrl: optionalProductImageUrl,
  stock: nonNegativeInt.optional().default(0),
  lowStockThreshold: nonNegativeInt.optional().default(5),
  isActive: z.boolean().optional().default(true),
  soldOut: z.boolean().optional().default(false),
  bestSeller: z.boolean().optional().default(false),
  newBadge: z.boolean().optional().default(false),
  badges: z.array(trimmedString.max(40)).max(12).optional().default([]),
  optionPresets: z.array(trimmedString.max(80)).max(12).optional().default([]),
  options: z.array(productOptionGroupSchema).max(12).optional(),
  optionGroups: z.array(productOptionGroupSchema).max(12).optional()
});

export const productPatchSchema = productCreateSchema.partial().extend({
  description: trimmedString.max(1000).optional(),
  compareAtPrice: nullableNonNegativeInt,
  cost: nonNegativeInt.optional(),
  costPrice: nonNegativeInt.optional(),
  stock: nonNegativeInt.optional(),
  lowStockThreshold: nonNegativeInt.optional(),
  isActive: z.boolean().optional(),
  soldOut: z.boolean().optional(),
  bestSeller: z.boolean().optional(),
  newBadge: z.boolean().optional(),
  badges: z.array(trimmedString.max(40)).max(12).optional(),
  optionPresets: z.array(trimmedString.max(80)).max(12).optional(),
  options: z.array(productOptionGroupSchema).max(12).optional(),
  optionGroups: z.array(productOptionGroupSchema).max(12).optional(),
  availability: z.enum(["AVAILABLE", "SOLD_OUT", "HIDDEN", "available", "sold-out", "hidden"]).optional()
});

export const tableCreateSchema = z.object({
  number: trimmedString.min(1, "Nomor meja wajib diisi.").max(24),
  name: trimmedString.min(1, "Nama meja wajib diisi.").max(64),
  area: z.enum(tableAreaValues).default("Indoor"),
  capacity: positiveInt.max(99).default(2),
  isActive: z.boolean().optional().default(true)
});

export const tablePatchSchema = tableCreateSchema.partial();

export const qrOrderSchema = z
  .object({
    outletSlug: trimmedString.min(1, "Outlet wajib diisi.").max(80),
    customerName: trimmedString.min(1, "Nama pelanggan wajib diisi.").max(80),
    customerMemberId: optionalText,
    paymentMethod: z.preprocess(normalizePaymentMethodInput, z.nativeEnum(PaymentMethod)).default(PaymentMethod.QRIS),
    note: optionalNote,
    items: z.array(orderItemSchema).min(1, "Items wajib diisi.")
  })
  .superRefine((value, context) => {
    if (value.paymentMethod !== PaymentMethod.QRIS && value.paymentMethod !== PaymentMethod.MEMBER_BALANCE) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentMethod"],
        message: "Metode pembayaran menu QR tidak valid."
      });
    }
  });

const customerEmailSchema = trimmedString.email("Email tidak valid.").max(160).transform((value) => value.toLowerCase());
const optionalCustomerPhoneSchema = z
  .preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    trimmedString
      .min(8, "Nomor WhatsApp minimal 8 digit.")
      .max(32, "Nomor WhatsApp terlalu panjang.")
      .transform(normalizeWhatsappPhone)
      .refine((value) => value.length >= 8 && value.length <= 18, "Nomor WhatsApp tidak valid.")
      .optional()
  )
  .optional();

const memberAuthModeSchema = z.enum(["login", "register"]).default("register");

export const menuMemberSendOtpSchema = z
  .object({
    outletSlug: trimmedString.min(1, "Outlet wajib diisi.").max(80),
    mode: memberAuthModeSchema,
    name: z
      .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.min(1).max(120).optional())
      .optional(),
    email: customerEmailSchema,
    phone: optionalCustomerPhoneSchema,
    website: z.preprocess((value) => (typeof value === "string" ? value.trim() : ""), z.string().max(160).optional()).optional(),
    company: z.preprocess((value) => (typeof value === "string" ? value.trim() : ""), z.string().max(160).optional()).optional(),
    formStartedAt: z.coerce.number().int().positive().optional()
  })
  .superRefine((data, context) => {
    if (data.mode === "register" && !data.name) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["name"],
        message: "Nama pelanggan wajib diisi."
      });
    }
  });

export const menuMemberVerifyOtpSchema = menuMemberSendOtpSchema.extend({
  code: trimmedString.regex(/^\d{6}$/, "Kode OTP harus 6 digit.")
});

export const menuMemberRegisterSchema = menuMemberVerifyOtpSchema;

export const mockPaymentConfirmSchema = z.object({
  token: trimmedString.min(32, "Token QR demo tidak valid.").max(160, "Token QR demo terlalu panjang.")
});

export const memberTopUpCreateSchema = z.object({
  outletSlug: trimmedString.min(1, "Outlet wajib diisi.").max(80),
  amount: positiveInt.max(100_000_000, "Nominal top up terlalu besar.")
});

export const memberTopUpMockConfirmSchema = mockPaymentConfirmSchema.extend({
  outletSlug: trimmedString.min(1, "Outlet wajib diisi.").max(80)
});

const staffPaymentMethodSchema = z
  .preprocess(normalizePaymentMethodInput, z.nativeEnum(PaymentMethod))
  .refine((method) => method !== PaymentMethod.MEMBER_BALANCE, {
    message: "Saldo Member hanya tersedia dari checkout member."
  });

const posOrderBaseSchema = z.object({
  source: z.enum(["POS", "WALK_IN", "TAKEAWAY", "pos", "walk-in", "takeaway"]).optional(),
  channel: z.enum(["POS", "WALK_IN", "TAKEAWAY", "pos", "walk-in", "takeaway"]).optional(),
  paymentMethod: staffPaymentMethodSchema.default(PaymentMethod.QRIS),
  paymentStatus: z.preprocess(normalizePaymentStatusInput, z.nativeEnum(PaymentStatus)).default(PaymentStatus.UNPAID),
  customerName: z
    .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.max(80).optional())
    .optional(),
  tableId: z
    .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.max(128).optional())
    .optional(),
  discount: nonNegativeInt.optional().default(0),
  items: z.array(orderItemSchema).optional().default([])
});

export const posOrderSchema = posOrderBaseSchema.extend({
  items: z.array(orderItemSchema).min(1, "Items wajib diisi.")
});

export const posCheckoutSchema = posOrderBaseSchema
  .extend({
    mode: z.preprocess(normalizeCheckoutModeInput, z.enum(["PAY_NOW", "FINALIZE_ORDER"])).default("PAY_NOW"),
    orderId: optionalText,
    paidAmount: optionalNonNegativeInt,
    tenderedAmount: optionalNonNegativeInt
  })
  .superRefine((value, context) => {
    if (value.mode === "FINALIZE_ORDER") {
      if (!value.orderId) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["orderId"],
          message: "Order wajib dipilih untuk finalize."
        });
      }
      return;
    }

    if (!value.items.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["items"],
        message: "Items wajib diisi."
      });
    }
  });

export const stockOpnameSchema = z.object({
  productId: trimmedString.min(1, "Produk wajib dipilih.").max(128),
  physicalStock: nonNegativeInt,
  note: trimmedString.min(1, "Alasan atau keterangan wajib diisi.").max(240)
});

export const inventoryRestockSchema = z.object({
  productId: trimmedString.min(1, "Produk wajib dipilih.").max(128),
  quantity: positiveInt.max(99999),
  note: optionalNote,
  supplier: optionalText
});

export const inventoryWasteSchema = z.object({
  productId: trimmedString.min(1, "Produk wajib dipilih.").max(128),
  quantity: positiveInt.max(99999),
  note: trimmedString.min(1, "Alasan waste wajib diisi.").max(240)
});

export const transactionVoidSchema = z.object({
  reason: trimmedString.min(5, "Alasan void minimal 5 karakter.").max(240)
});

export const expenseCreateSchema = z.object({
  category: z.preprocess(normalizeExpenseCategoryInput, z.nativeEnum(ExpenseCategory)),
  amount: positiveInt.max(1_000_000_000, "Nominal pengeluaran terlalu besar."),
  date: z.coerce.date().refine((date) => !Number.isNaN(date.getTime()), "Tanggal pengeluaran tidak valid."),
  note: nullableNote,
  attachmentUrl: optionalUrlLike
});

export const expensePatchSchema = expenseCreateSchema.partial();

const staffRoleSchema = z.enum(["ADMIN", "OWNER", "MANAGER", "CASHIER", "KITCHEN", "STAFF"]).transform((role) => role as Role);
const optionalStaffWhatsappPhoneSchema = z
  .preprocess(
    (value) => (value === null || value === "" ? null : value),
    z
      .union([
        z.literal(null),
        trimmedString
          .min(8, "Nomor WhatsApp minimal 8 digit.")
          .max(32, "Nomor WhatsApp terlalu panjang.")
          .transform(normalizeWhatsappPhone)
          .refine((value) => value.length >= 8 && value.length <= 18, "Nomor WhatsApp tidak valid.")
      ])
      .optional()
  )
  .optional();

export const staffCreateSchema = z.object({
  name: trimmedString.min(1, "Nama staff wajib diisi.").max(120),
  email: trimmedString.email("Email staff tidak valid.").max(160).transform((value) => value.toLowerCase()),
  role: staffRoleSchema.default(Role.STAFF),
  whatsappPhone: optionalStaffWhatsappPhoneSchema,
  password: trimmedString.min(8, "Password sementara minimal 8 karakter.").max(128).optional()
});

export const staffPatchSchema = staffCreateSchema.partial().extend({
  isActive: z.boolean().optional()
});

export const outletSettingsSchema = z.object({
  name: trimmedString.min(1, "Nama outlet wajib diisi.").max(120).optional(),
  logoUrl: optionalUrlLike,
  coverUrl: optionalUrlLike,
  address: trimmedString.min(1, "Alamat outlet wajib diisi.").max(240).optional(),
  city: trimmedString.min(1, "Kota outlet wajib diisi.").max(80).optional(),
  whatsapp: z
    .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.max(32).optional())
    .optional(),
  phone: z
    .preprocess((value) => (value === null || value === "" ? undefined : value), trimmedString.max(32).optional())
    .optional(),
  openHours: trimmedString.min(1, "Jam operasional wajib diisi.").max(80).optional(),
  averagePrepTimeMinutes: positiveInt.max(240).optional(),
  taxRate: z.coerce.number().min(0).max(100).optional(),
  serviceRate: z.coerce.number().min(0).max(100).optional(),
  qrisEnabled: z.boolean().optional(),
  isOpen: z.boolean().optional(),
  receiptPaperSize: z.enum(["58mm", "80mm"]).optional(),
  receiptAutoPrint: z.boolean().optional(),
  timezone: trimmedString.optional(),
  attendanceClockInTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam masuk harus format HH:mm.").optional(),
  attendanceClockOutTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam pulang harus format HH:mm.").optional(),
  attendanceLateToleranceMinutes: z.coerce.number().int().min(0).max(240).optional()
});

export const orderStatusPatchSchema = z
  .object({
    status: z.preprocess(normalizeOrderStatusInput, z.nativeEnum(OrderStatus)).optional(),
    paymentStatus: z.preprocess(normalizePaymentStatusInput, z.nativeEnum(PaymentStatus)).optional(),
    paymentMethod: z.preprocess(normalizePaymentMethodInput, z.nativeEnum(PaymentMethod)).optional()
  })
  .refine((value) => value.status || value.paymentStatus, {
    message: "Status order atau payment status wajib diisi.",
    path: ["status"]
  });

function normalizePaymentMethodInput(value: unknown) {
  if (typeof value !== "string") return value;
  const normalized = value.trim().replaceAll("-", "_").toUpperCase();
  if (normalized === "DEBIT") return PaymentMethod.CARD;
  if (normalized === "OTHER") return PaymentMethod.CASH;
  if (normalized === "BALANCE" || normalized === "SALDO_MEMBER") return PaymentMethod.MEMBER_BALANCE;
  return normalized;
}

function normalizePaymentStatusInput(value: unknown) {
  if (typeof value !== "string") return value;
  const normalized = value.trim().replaceAll("-", "_").toUpperCase();
  if (normalized === "PENDING" || normalized === "FAILED") return PaymentStatus.UNPAID;
  return normalized;
}

function normalizeOrderStatusInput(value: unknown) {
  if (typeof value !== "string") return value;
  const normalized = value.trim().replaceAll("-", "_").toUpperCase();
  if (normalized === "ACCEPTED") return OrderStatus.PROCESSING;
  if (normalized === "CANCELED") return OrderStatus.CANCELLED;
  return normalized;
}

function normalizeCheckoutModeInput(value: unknown) {
  if (typeof value !== "string") return value;
  const normalized = value.trim().replaceAll("-", "_").toUpperCase();
  if (normalized === "PAY" || normalized === "PAID") return "PAY_NOW";
  if (normalized === "FINALIZE" || normalized === "SETTLE") return "FINALIZE_ORDER";
  return normalized;
}

function normalizeExpenseCategoryInput(value: unknown) {
  if (typeof value !== "string") return value;
  return value.trim().replaceAll("-", "_").replaceAll(" ", "_").toUpperCase();
}

function normalizeIncomingModifiers(
  modifiers: Array<{ optionId?: string; valueId?: string; optionName?: string; valueName?: string }>,
  selectedOptions: Array<{ optionId?: string; optionName?: string; choiceId?: string; choiceName?: string; valueId?: string; valueName?: string }>
) {
  const normalized = modifiers
    .map((modifier) => ({
      optionId: modifier.optionId,
      valueId: modifier.valueId,
      optionName: modifier.optionName,
      valueName: modifier.valueName
    }))
    .filter((modifier) => (modifier.optionId && modifier.valueId) || (modifier.optionName && modifier.valueName));

  if (normalized.length) return normalized;

  return selectedOptions
    .map((option) => ({
      optionId: option.optionId,
      valueId: option.valueId ?? option.choiceId,
      optionName: option.optionName,
      valueName: option.valueName ?? option.choiceName
    }))
    .filter((modifier) => (modifier.optionId && modifier.valueId) || (modifier.optionName && modifier.valueName));
}
