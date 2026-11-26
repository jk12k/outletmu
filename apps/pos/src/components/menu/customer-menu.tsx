"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ChevronDown,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Coffee,
  LogOut,
  MapPin,
  Minus,
  Plus,
  QrCode,
  ReceiptText,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Utensils,
  UserCheck,
  UserPlus,
  WalletCards,
  X
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { AnimatedSection } from "@/components/ui/animated-section";
import { ProductOptionSheet } from "@/components/menu/product-option-sheet";
import { ProductPrice } from "@/components/products/product-price";
import { formatProductBadgeLabel, isBestSellerBadge, productBadgeToneClass } from "@/lib/product-display";
import { resolveProductImage, shouldUnoptimizeProductImage } from "@/lib/product-image";
import { cn, formatCurrency } from "@/lib/utils";
import { useCartStore } from "@/stores/cart-store";
import { useOrderStore } from "@/stores/order-store";
import type { CartItem, Category, Order, Outlet, Product, Table } from "@/types/outletmu";

type CustomerMenuProps = {
  outlet: Outlet;
  table: Table;
  categories: Category[];
  products: Product[];
  menuSessionExpiresAt?: string;
};

type MockPaymentState = {
  token: string;
  url: string;
  qrDataUrl?: string;
  expiresAt: string;
  status: "waiting" | "confirmed" | "expired" | "error";
  message?: string;
};

type RegisteredMember = {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  role: "MEMBER";
  balance: number;
};

type ReceiptHistoryEntry = {
  orderCode: string;
  receiptToken: string;
  paidAt: string;
  total: number;
  createdAt: string;
};

type MenuOrderStatusPayload = {
  code?: string;
  paymentStatus?: Order["paymentStatus"];
  receiptToken?: string | null;
  total?: number;
  paidAt?: string | null;
};

const paymentExpiredMessage = "Waktu pembayaran habis. Silakan buat pesanan ulang.";
const invalidCartItemCode = "INVALID_CART_ITEM";
const invalidMenuSessionCode = "INVALID_MENU_SESSION";
const expiredMenuSessionCode = "MENU_SESSION_EXPIRED";
const receiptHistoryLimit = 5;
const receiptHistoryVisibleLimit = 3;
const receiptHistoryCollapseAfterMs = 7 * 24 * 60 * 60 * 1000;
const orderStatusPollingLimitMs = 30 * 60 * 1000;
const blockedDemoProductNames = new Map([
  [
    "anjg",
    {
      name: "Chocolate Signature",
      description: "Cokelat creamy dengan sentuhan vanilla dan foam lembut."
    }
  ]
]);

export function CustomerMenu({ outlet, table, categories, products, menuSessionExpiresAt }: CustomerMenuProps) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [memberRegisterOpen, setMemberRegisterOpen] = useState(false);
  const [memberAuthTab, setMemberAuthTab] = useState<"register" | "login">("login");
  const [memberOtpSent, setMemberOtpSent] = useState(false);
  const [memberOtpCode, setMemberOtpCode] = useState("");
  const [memberOtpCooldownSeconds, setMemberOtpCooldownSeconds] = useState(0);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [checkoutPaymentMethod, setCheckoutPaymentMethod] = useState<"qris" | "member-balance">("qris");
  const [registeredMember, setRegisteredMember] = useState<RegisteredMember | null>(null);
  const [memberForm, setMemberForm] = useState({ name: "", phone: "", email: "", website: "" });
  const [memberFormStartedAt, setMemberFormStartedAt] = useState(0);
  const [memberRegisterError, setMemberRegisterError] = useState("");
  const [memberRegisterLoading, setMemberRegisterLoading] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [receiptHistory, setReceiptHistory] = useState<ReceiptHistoryEntry[]>([]);
  const [receiptHistoryOpen, setReceiptHistoryOpen] = useState(false);
  const [mockPayment, setMockPayment] = useState<MockPaymentState | null>(null);
  const [paymentSecondsLeft, setPaymentSecondsLeft] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [accessExpired, setAccessExpired] = useState(false);
  const checkoutLockRef = useRef(false);
  const paymentConfirmedRef = useRef(false);
  const receiptBannerRef = useRef<HTMLElement | null>(null);
  const receiptToastedOrdersRef = useRef<Set<string>>(new Set());
  const orderStatusPollingStartedAtRef = useRef<Record<string, number>>({});
  const {
    items,
    addItem,
    addConfiguredItem,
    increaseItem,
    decreaseItem,
    removeItem,
    removeItemsByProductIds,
    clearCart,
    setTable,
    syncCartScope,
    itemCount,
    subtotal
  } =
    useCartStore();
  const addOrder = useOrderStore((state) => state.addOrder);
  const tableLabel = getCustomerTableLabel(table);
  const memberStorageKey = `poskasir-member:${outlet.id}`;

  const persistReceiptForOrder = useCallback(
    (order: Order, paidAt = new Date().toISOString()) => {
      if (order.paymentStatus !== "paid" || !order.receiptToken) return;

      const existingEntry = readReceiptHistory(outlet.slug).find((entry) => entry.orderCode === order.code);
      const updatedHistory = upsertReceiptHistory(outlet.slug, {
        orderCode: order.code,
        receiptToken: order.receiptToken,
        paidAt: existingEntry?.paidAt ?? paidAt,
        total: order.total,
        createdAt: existingEntry?.createdAt ?? new Date().toISOString()
      });

      setReceiptHistory(updatedHistory);
      setReceiptHistoryOpen(true);
    },
    [outlet.slug]
  );

  const currentReceiptOrderCode = lastOrder?.paymentStatus === "paid" && lastOrder.receiptToken ? lastOrder.code : null;
  const visibleReceiptHistory = useMemo(
    () =>
      receiptHistory
        .filter((entry) => entry.orderCode !== currentReceiptOrderCode)
        .slice(0, receiptHistoryVisibleLimit),
    [currentReceiptOrderCode, receiptHistory]
  );

  useEffect(() => {
    const reset = syncCartScope({
      outletId: outlet.id,
      tableId: table.id,
      tableToken: table.token
    });

    if (reset) {
      toast.success("Keranjang diperbarui agar sesuai dengan data outlet terbaru.");
    }

    setTable({
      id: table.id,
      number: table.number,
      name: table.name,
      token: table.token
    });
  }, [outlet.id, setTable, syncCartScope, table.id, table.name, table.number, table.token, toast]);

  useEffect(() => {
    const storedHistory = readReceiptHistory(outlet.slug);
    setReceiptHistory(storedHistory);
    setReceiptHistoryOpen(Boolean(storedHistory[0] && isReceiptHistoryFresh(storedHistory[0].paidAt)));
  }, [outlet.slug]);

  useEffect(() => {
    if (!lastOrder || lastOrder.paymentStatus !== "paid" || !lastOrder.receiptToken) return;
    persistReceiptForOrder(lastOrder);
  }, [lastOrder, persistReceiptForOrder]);

  useEffect(() => {
    let active = true;

    const applyMember = (member: RegisteredMember) => {
      const normalizedMember: RegisteredMember = {
        id: member.id,
        name: member.name,
        phone: typeof member.phone === "string" ? member.phone : undefined,
        email: typeof member.email === "string" ? member.email : undefined,
        role: "MEMBER",
        balance: Number.isFinite(member.balance) ? member.balance : 0
      };

      setRegisteredMember(normalizedMember);
      window.localStorage.setItem(memberStorageKey, JSON.stringify(normalizedMember));
    };

    const syncMemberSession = async () => {
      try {
        const response = await fetch(`/api/menu/member/me?outletSlug=${encodeURIComponent(outlet.slug)}`, {
          cache: "no-store"
        });
        const data = (await response.json().catch(() => ({}))) as {
          code?: string;
          message?: string;
          member?: RegisteredMember | null;
          data?: { member?: RegisteredMember | null };
        };

        if (!active) return;

        if (!response.ok) {
          if (isInvalidMenuSessionResponse(data)) {
            setAccessExpired(true);
          }
          return;
        }

        const member = data.member ?? data.data?.member ?? null;
        if (member) {
          applyMember(member);
        } else {
          setRegisteredMember(null);
          window.localStorage.removeItem(memberStorageKey);
        }
      } catch {
        // Local member display is best effort; checkout remains available as guest.
      }
    };

    void syncMemberSession();

    return () => {
      active = false;
    };
  }, [memberStorageKey, outlet.slug]);

  useEffect(() => {
    if (!memberRegisterOpen || registeredMember) return;

    setMemberFormStartedAt(Date.now());
  }, [memberRegisterOpen, memberAuthTab, registeredMember]);

  useEffect(() => {
    if (!memberOtpCooldownSeconds) return;

    const timeout = window.setTimeout(() => {
      setMemberOtpCooldownSeconds((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [memberOtpCooldownSeconds]);

  useEffect(() => {
    if (registeredMember && !customerName.trim()) {
      setCustomerName(registeredMember.name);
    }
  }, [customerName, registeredMember]);

  useEffect(() => {
    if (!menuSessionExpiresAt) return;

    const updateExpiry = () => {
      setAccessExpired(new Date(menuSessionExpiresAt).getTime() <= Date.now());
    };

    updateExpiry();
    const interval = window.setInterval(updateExpiry, 30 * 1000);
    return () => window.clearInterval(interval);
  }, [menuSessionExpiresAt]);

  useEffect(() => {
    if (!paymentOpen || !mockPayment?.token || mockPayment.status !== "waiting") {
      return;
    }

    let active = true;

    const pollPaymentStatus = async () => {
      try {
        const response = await fetch(`/api/payments/mock/status?token=${encodeURIComponent(mockPayment.token)}`);
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
          status?: "WAITING_SCAN" | "CONFIRMED" | "EXPIRED";
          order?: Order;
        };

        if (!active) return;

        if (!response.ok) {
          setMockPayment((current) =>
            current?.token === mockPayment.token
              ? { ...current, status: "error", message: data.message ?? "Status QR demo gagal dibaca." }
              : current
          );
          return;
        }

        if (data.status === "CONFIRMED") {
          if (data.order) {
            setLastOrder(data.order);
            if (!paymentConfirmedRef.current) {
              paymentConfirmedRef.current = true;
              addOrder(data.order);
              clearCart();
              setCartOpen(false);
            }
          }

          setMockPayment((current) =>
            current?.token === mockPayment.token
              ? { ...current, status: "confirmed", message: "Order berhasil dikirim ke kitchen." }
              : current
          );
          return;
        }

        if (data.status === "EXPIRED") {
          setMockPayment((current) =>
            current?.token === mockPayment.token
              ? { ...current, status: "expired", message: data.message ?? paymentExpiredMessage }
              : current
          );
        }
      } catch {
        if (!active) return;
        setMockPayment((current) =>
          current?.token === mockPayment.token
            ? { ...current, status: "error", message: "Status QR demo belum bisa dicek. Coba lagi." }
            : current
        );
      }
    };

    pollPaymentStatus();
    const interval = window.setInterval(pollPaymentStatus, 4000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [addOrder, clearCart, mockPayment?.status, mockPayment?.token, paymentOpen]);

  useEffect(() => {
    if (!lastOrder || lastOrder.paymentStatus === "paid" || !lastOrder.code) {
      return;
    }

    const orderCode = lastOrder.code;
    orderStatusPollingStartedAtRef.current[orderCode] ??= Date.now();
    let active = true;

    const pollOrderStatus = async () => {
      if (!active || document.visibilityState === "hidden") return;

      const startedAt = orderStatusPollingStartedAtRef.current[orderCode] ?? Date.now();
      if (Date.now() - startedAt > orderStatusPollingLimitMs) {
        window.clearInterval(intervalId);
        return;
      }

      try {
        const response = await fetch(`/api/menu/orders/${encodeURIComponent(orderCode)}/status`, {
          cache: "no-store"
        });
        const data = (await response.json().catch(() => ({}))) as {
          code?: string;
          message?: string;
          error?: string;
          data?: MenuOrderStatusPayload;
        } & MenuOrderStatusPayload;

        if (!active) return;

        if (!response.ok) {
          if (isInvalidMenuSessionResponse(data)) {
            setAccessExpired(true);
          }
          return;
        }

        const payload = data.data ?? data;
        if (payload.paymentStatus !== "paid" || !payload.receiptToken) return;

        const paidOrder: Order = {
          ...lastOrder,
          paymentStatus: "paid",
          receiptToken: payload.receiptToken,
          total: typeof payload.total === "number" ? payload.total : lastOrder.total
        };

        setLastOrder((current) =>
          current?.code === orderCode
            ? {
                ...current,
                paymentStatus: "paid",
                receiptToken: payload.receiptToken ?? current.receiptToken,
                total: typeof payload.total === "number" ? payload.total : current.total
              }
            : current
        );
        persistReceiptForOrder(paidOrder, payload.paidAt ?? new Date().toISOString());

        if (!receiptToastedOrdersRef.current.has(orderCode)) {
          receiptToastedOrdersRef.current.add(orderCode);
          toast.success(`Order ${orderCode} sudah lunas`, "Struk siap dilihat.");
        }

        window.setTimeout(() => {
          receiptBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 150);

        window.clearInterval(intervalId);
      } catch {
        // Polling customer-side is best effort; the next interval will retry while the tab is visible.
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void pollOrderStatus();
      }
    };

    const intervalId = window.setInterval(pollOrderStatus, 10 * 1000);
    void pollOrderStatus();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [lastOrder, persistReceiptForOrder, toast]);

  useEffect(() => {
    if (!paymentOpen || !mockPayment?.expiresAt || mockPayment.status !== "waiting") {
      setPaymentSecondsLeft(0);
      return;
    }

    const expiresAt = new Date(mockPayment.expiresAt).getTime();
    if (Number.isNaN(expiresAt)) {
      setPaymentSecondsLeft(0);
      return;
    }

    const updateCountdown = () => {
      const secondsLeft = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setPaymentSecondsLeft(secondsLeft);
      if (secondsLeft <= 0) {
        setMockPayment((current) =>
          current?.token === mockPayment.token && current.status === "waiting"
            ? { ...current, status: "expired", message: paymentExpiredMessage }
            : current
        );
      }
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(interval);
  }, [mockPayment?.expiresAt, mockPayment?.status, mockPayment?.token, paymentOpen]);

  const cartSubtotal = subtotal();
  const serviceCharge = Math.round(cartSubtotal * (outlet.serviceChargePercent / 100));
  const tax = Math.round(cartSubtotal * (outlet.taxPercent / 100));
  const totals = {
    subtotal: cartSubtotal,
    serviceCharge,
    tax,
    total: cartSubtotal + serviceCharge + tax
  };
  const memberBalance = registeredMember?.balance ?? 0;
  const canUseMemberBalance = Boolean(registeredMember) && totals.total > 0 && memberBalance >= totals.total;
  const memberBalanceInsufficient = Boolean(registeredMember) && totals.total > 0 && memberBalance < totals.total;

  const menuProducts = useMemo(() => products.map(sanitizeMenuProduct), [products]);
  const featuredProducts = useMemo(
    () => menuProducts.filter((product) => product.badges.some(isBestSellerBadge)).slice(0, 2),
    [menuProducts]
  );

  useEffect(() => {
    if (!items.length) return;

    const validProductIds = new Set(
      menuProducts
        .filter((product) => product.isActive !== false && product.availability !== "sold-out")
        .map((product) => product.id)
    );
    const invalidProductIds = [
      ...new Set(items.filter((item) => !validProductIds.has(item.productId)).map((item) => item.productId))
    ];

    if (!invalidProductIds.length) return;

    removeItemsByProductIds(invalidProductIds);
    toast.success("Keranjang diperbarui karena ada menu yang berubah.", "Beberapa item dihapus karena menu sudah berubah.");
  }, [items, menuProducts, removeItemsByProductIds, toast]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return menuProducts.filter((product) => {
      const byCategory = activeCategory === "all" || product.categoryId === activeCategory;
      const bySearch =
        !normalizedQuery ||
        product.name.toLowerCase().includes(normalizedQuery) ||
        product.description.toLowerCase().includes(normalizedQuery);

      return byCategory && bySearch;
    });
  }, [activeCategory, menuProducts, query]);
  const paymentCopy = getMockPaymentCopy(mockPayment?.status ?? "waiting", mockPayment?.message);
  const PaymentStatusIcon = paymentCopy.icon;

  useEffect(() => {
    if (checkoutPaymentMethod === "member-balance" && !canUseMemberBalance) {
      setCheckoutPaymentMethod("qris");
    }
  }, [canUseMemberBalance, checkoutPaymentMethod]);

  const handleMemberOtpSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (memberRegisterLoading) return;

    if (memberOtpSent) {
      await verifyMemberOtp();
      return;
    }

    await sendMemberOtp();
  };

  const sendMemberOtp = async () => {
    if (memberRegisterLoading) return;

    const name = memberForm.name.trim();
    const email = memberForm.email.trim().toLowerCase();
    const phone = memberForm.phone.trim();
    const website = memberForm.website.trim();

    if (!email) {
      setMemberRegisterError("Email wajib diisi.");
      return;
    }

    if (!name && memberAuthTab === "register") {
      setMemberRegisterError("Nama dan email wajib diisi.");
      return;
    }

    if (!isValidEmail(email)) {
      setMemberRegisterError("Email tidak valid.");
      return;
    }

    if (accessExpired) {
      setMemberRegisterError("Silakan scan QR di meja/outlet untuk daftar member.");
      return;
    }

    if (memberFormStartedAt && Date.now() - memberFormStartedAt < 2 * 1000) {
      setMemberRegisterError("Terlalu banyak percobaan. Coba lagi nanti.");
      return;
    }

    setMemberRegisterLoading(true);
    setMemberRegisterError("");

    try {
      const response = await fetch("/api/menu/member/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletSlug: outlet.slug,
          mode: memberAuthTab,
          name: name || undefined,
          email,
          phone: phone || undefined,
          website,
          formStartedAt: memberFormStartedAt || undefined
        })
      });
      const data = (await response.json().catch(() => ({}))) as {
        code?: string;
        message?: string;
        error?: string;
        details?: unknown;
        success?: boolean;
        data?: { success?: boolean; expiresInSeconds?: number };
      };

      if (!response.ok || !(data.success ?? data.data?.success)) {
        if (isInvalidMenuSessionResponse(data)) {
          setAccessExpired(true);
          setMemberRegisterError(data.message ?? "Silakan scan QR di meja/outlet untuk daftar member.");
          return;
        }

        if (data.code === "MEMBER_ALREADY_EXISTS") {
          setMemberAuthTab("login");
          setMemberOtpSent(false);
          setMemberOtpCode("");
          setMemberFormStartedAt(Date.now());
          setMemberRegisterError(data.message ?? "Email ini sudah terdaftar. Silakan masuk dengan OTP.");
          return;
        }

        if (data.code === "MEMBER_NOT_FOUND") {
          setMemberRegisterError(data.message ?? "Email belum terdaftar. Silakan daftar member terlebih dahulu.");
          return;
        }

        setMemberRegisterError(formatApiError(data, "Kode OTP belum bisa dikirim."));
        return;
      }

      setMemberOtpSent(true);
      setMemberOtpCode("");
      setMemberOtpCooldownSeconds(60);
      toast.success("Kode OTP dikirim ke email.", "Masukkan kode 6 digit untuk menyelesaikan pendaftaran.");
    } catch {
      setMemberRegisterError("Kode OTP belum bisa dikirim. Silakan coba lagi.");
    } finally {
      setMemberRegisterLoading(false);
    }
  };

  const verifyMemberOtp = async () => {
    const name = memberForm.name.trim();
    const email = memberForm.email.trim().toLowerCase();
    const phone = memberForm.phone.trim();
    const website = memberForm.website.trim();
    const code = memberOtpCode.trim();

    if (!email) {
      setMemberRegisterError("Email wajib diisi.");
      return;
    }

    if (!name && memberAuthTab === "register") {
      setMemberRegisterError("Nama dan email wajib diisi.");
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setMemberRegisterError("Masukkan kode OTP 6 digit.");
      return;
    }

    if (accessExpired) {
      setMemberRegisterError("Silakan scan QR di meja/outlet untuk daftar member.");
      return;
    }

    setMemberRegisterLoading(true);
    setMemberRegisterError("");

    try {
      const response = await fetch("/api/menu/member/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletSlug: outlet.slug,
          mode: memberAuthTab,
          name: name || undefined,
          email,
          phone: phone || undefined,
          website,
          formStartedAt: memberFormStartedAt || undefined,
          code
        })
      });
      const data = (await response.json().catch(() => ({}))) as {
        code?: string;
        message?: string;
        error?: string;
        details?: unknown;
        member?: RegisteredMember;
        data?: { member?: RegisteredMember };
      };
      const member = data.member ?? data.data?.member;

      if (!response.ok || !member) {
        if (isInvalidMenuSessionResponse(data)) {
          setAccessExpired(true);
          setMemberRegisterError(data.message ?? "Silakan scan QR di meja/outlet untuk daftar member.");
          return;
        }

        if (data.code === "MEMBER_ALREADY_EXISTS") {
          setMemberAuthTab("login");
          setMemberOtpSent(false);
          setMemberOtpCode("");
          setMemberFormStartedAt(Date.now());
          setMemberRegisterError(data.message ?? "Email ini sudah terdaftar. Silakan masuk.");
          return;
        }

        if (data.code === "MEMBER_NOT_FOUND") {
          setMemberRegisterError(data.message ?? "Email belum terdaftar. Silakan daftar member terlebih dahulu.");
          return;
        }

        setMemberRegisterError(formatApiError(data, "Verifikasi OTP belum bisa diproses."));
        return;
      }

      setRegisteredMember(member);
      window.localStorage.setItem(memberStorageKey, JSON.stringify(member));
      if (!customerName.trim()) {
        setCustomerName(member.name);
      }
      setMemberRegisterOpen(false);
      resetMemberRegistrationForm();
      toast.success(memberAuthTab === "login" ? "Berhasil masuk member." : "Berhasil daftar member.", `Halo, ${member.name}.`);
    } catch {
      setMemberRegisterError("Verifikasi OTP belum bisa diproses. Silakan coba lagi.");
    } finally {
      setMemberRegisterLoading(false);
    }
  };

  const handleMemberLogout = async () => {
    try {
      await fetch("/api/menu/member/logout", { method: "POST" });
    } catch {
      // Logout member is UI-local if the network is unavailable; menu session is not touched.
    } finally {
      window.localStorage.removeItem(memberStorageKey);
      setRegisteredMember(null);
      setMemberRegisterOpen(false);
      setMemberRegisterError("");
      resetMemberRegistrationForm();
      toast.success("Berhasil keluar dari akun member.");
    }
  };

  const resetMemberRegistrationForm = () => {
    setMemberForm({ name: "", phone: "", email: "", website: "" });
    setMemberOtpCode("");
    setMemberOtpSent(false);
    setMemberOtpCooldownSeconds(0);
    setMemberFormStartedAt(Date.now());
    setMemberAuthTab("login");
  };

  const handleCheckout = async () => {
    const trimmedName = customerName.trim();

    if (checkoutLoading || checkoutLockRef.current) {
      return;
    }

    if (!items.length) {
      return;
    }

    if (!trimmedName) {
      setCheckoutError("Nama wajib diisi agar staff bisa memanggil order dengan tepat.");
      return;
    }

    if (accessExpired) {
      setCheckoutError("Sesi menu sudah habis. Silakan scan QR ulang.");
      return;
    }

    if (checkoutPaymentMethod === "member-balance") {
      if (!registeredMember) {
        setCheckoutError("Masuk sebagai member untuk memakai saldo.");
        return;
      }

      if (!canUseMemberBalance) {
        setCheckoutError("Saldo tidak cukup. Silakan top up saldo atau pilih metode pembayaran lain.");
        return;
      }
    }

    checkoutLockRef.current = true;
    setCheckoutLoading(true);
    setCheckoutError("");

    try {
      const response = await fetch("/api/orders/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletSlug: outlet.slug,
          customerName: trimmedName,
          customerMemberId: registeredMember?.id,
          paymentMethod: checkoutPaymentMethod === "member-balance" ? "MEMBER_BALANCE" : "QRIS",
          note: notes.trim() || undefined,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            note: item.note,
            modifiers: item.modifiers.map((modifier) => ({
              optionId: modifier.optionId,
              valueId: modifier.valueId,
              optionName: modifier.optionName,
              valueName: modifier.valueName
            }))
          }))
        })
      });

      const data = (await response.json().catch(() => ({}))) as {
        code?: string;
        message?: string;
        error?: string;
        details?: unknown;
        invalidProductIds?: unknown;
        order?: Order;
        memberBalance?: number;
        mockPaymentToken?: string;
        mockPaymentUrl?: string;
        mockPaymentQrDataUrl?: string;
        mockPaymentExpiresAt?: string;
      };

      if (
        !response.ok ||
        !data.order ||
        (checkoutPaymentMethod === "qris" && (!data.mockPaymentToken || !data.mockPaymentUrl || !data.mockPaymentExpiresAt))
      ) {
        if (isInvalidMenuSessionResponse(data)) {
          setAccessExpired(true);
          const message = data.message ?? "Sesi menu tidak valid. Silakan scan QR ulang.";
          const title = data.code === expiredMenuSessionCode ? "Sesi menu sudah habis" : "Sesi menu tidak valid";
          setCheckoutError(message);
          toast.error(title, message);
          return;
        }

        if (isInvalidCartResponse(data)) {
          const invalidProductIds = getInvalidProductIds(data);
          if (invalidProductIds.length) {
            removeItemsByProductIds(invalidProductIds);
          } else {
            clearCart();
          }
          setCheckoutError("Keranjang diperbarui karena ada produk yang sudah berubah. Silakan cek pesanan lagi.");
          setCartOpen(true);
          toast.success(
            "Keranjang diperbarui karena ada produk yang sudah berubah.",
            "Silakan cek pesanan lagi."
          );
          return;
        }

        if (data.details && process.env.NODE_ENV !== "production") {
          console.error("QR order validation failed:", data.details);
        }
        const message = formatApiError(data, "Order belum bisa dibuat. Periksa pilihan produk.");
        setCheckoutError(isStaleCartError(message) ? "Menu berubah. Silakan perbarui keranjang." : message);
        return;
      }

      if (checkoutPaymentMethod === "member-balance") {
        setLastOrder(data.order);
        addOrder(data.order);
        clearCart();
        setCartOpen(false);
        setCheckoutOpen(false);
        setPaymentOpen(false);
        setMockPayment(null);
        setCustomerName("");
        setNotes("");
        setRegisteredMember((current) =>
          current && typeof data.memberBalance === "number" ? { ...current, balance: data.memberBalance } : current
        );
        toast.success("Transaksi berhasil menggunakan Saldo Member", `Order ${data.order.code} masuk ke kitchen.`);
        return;
      }

      paymentConfirmedRef.current = false;
      setLastOrder(data.order);
      setMockPayment({
        token: data.mockPaymentToken!,
        url: data.mockPaymentUrl!,
        qrDataUrl: data.mockPaymentQrDataUrl,
        expiresAt: data.mockPaymentExpiresAt!,
        status: "waiting"
      });
      setCheckoutOpen(false);
      setCartOpen(false);
      setPaymentOpen(true);
    } catch {
      setCheckoutError("API order belum tersedia. Pesanan belum tersimpan, silakan coba lagi.");
    } finally {
      checkoutLockRef.current = false;
      setCheckoutLoading(false);
    }
  };

  const handleProductAction = (product: Product) => {
    if (product.availability === "sold-out") return;
    if (product.options?.length) {
      setSelectedProduct(product);
      return;
    }
    addItem(product);
  };

  const handleProductCardKeyDown = (event: KeyboardEvent<HTMLElement>, product: Product) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    handleProductAction(product);
  };

  const handleConfiguredAdd = (item: CartItem) => {
    addConfiguredItem(item);
  };

  const closePayment = () => {
    setPaymentOpen(false);
    setCheckoutError("");
    if (mockPayment?.status === "confirmed") {
      setCustomerName("");
      setNotes("");
      setMockPayment(null);
    }
  };

  return (
    <main className="premium-page min-h-dvh w-full overflow-x-hidden pb-[calc(7rem+env(safe-area-inset-bottom))] text-foreground sm:pb-24">
      <section className="relative overflow-hidden border-b border-border/70 bg-background">
        <div className="absolute inset-0">
          <Image
            src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1800&q=82"
            alt="Interior premium Kopi Senja Heritage"
            fill
            priority
            sizes="100vw"
            className="object-cover contrast-[1.02] saturate-[1.04]"
          />
          <div className="premium-hero-scrim absolute inset-0" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_0%,hsl(var(--background)/0.04)_46%,hsl(var(--background)/0.92)_100%)]" />
        </div>

        <div className="relative mx-auto flex min-h-[220px] max-w-7xl flex-col justify-between px-3 pb-3 pt-3 sm:min-h-[410px] sm:px-6 sm:pb-4 lg:min-h-[450px] lg:px-8 xl:px-10">
          <div className="flex items-center justify-between gap-3">
            <div className="premium-glass flex min-w-0 items-center gap-2 rounded-full px-2.5 py-1.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Coffee className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">Pesan dari meja</span>
                <span className="block truncate text-sm font-semibold">{outlet.name}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Badge className="gap-1.5 bg-card/88 px-2 py-0.5 text-[11px] text-foreground shadow-soft backdrop-blur-md">
                <span className={cn("size-1.5 rounded-full", outlet.isOpen ? "bg-success" : "bg-muted-foreground")} />
                {outlet.isOpen ? "Buka" : "Tutup"}
              </Badge>
              {registeredMember ? (
                <div className="premium-glass flex h-9 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold sm:h-10 sm:rounded-2xl sm:px-2.5">
                  <UserCheck className="size-4 shrink-0 text-success" />
                  <span className="hidden max-w-28 truncate text-foreground sm:block">Halo, {registeredMember.name}</span>
                  <button
                    type="button"
                    className="premium-press inline-flex h-8 items-center gap-1 rounded-lg px-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={handleMemberLogout}
                  >
                    <LogOut className="size-3.5" />
                    <span>Keluar</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="premium-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card/72 px-2.5 text-xs font-semibold text-muted-foreground backdrop-blur-md transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:gap-2 sm:rounded-2xl sm:px-3"
                  onClick={() => {
                    setMemberRegisterError("");
                    setMemberAuthTab("register");
                    setMemberRegisterOpen(true);
                  }}
                  disabled={accessExpired}
                >
                  <UserPlus className="size-4" />
                  <span>Masuk / Daftar</span>
                </button>
              )}
            </div>
          </div>

          <AnimatedSection className="min-w-0 max-w-[calc(100vw-2rem)] text-foreground sm:max-w-2xl lg:max-w-3xl" itemSelector="[data-hero-item]">
            <Badge data-hero-item className="bg-primary/90 px-2.5 py-1 text-[11px] text-primary-foreground shadow-soft">
              Demo POS Basic
            </Badge>
            <h1 data-hero-item className="mt-2 break-words text-2xl font-semibold leading-tight sm:mt-4 sm:text-5xl">
              {outlet.name}
            </h1>
            <p data-hero-item className="mt-2 max-w-[calc(100vw-2rem)] text-xs leading-5 text-muted-foreground sm:mt-4 sm:max-w-xl sm:text-base sm:leading-6">
              Pilih menu favorit Anda, lalu scan QRIS Demo untuk meneruskan order ke kitchen.
            </p>
            <div data-hero-item className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-foreground sm:text-xs">
              <span className="rounded-full border border-border bg-card/78 px-2.5 py-1 shadow-sm backdrop-blur-md">
                {tableLabel} · QR Order aktif
              </span>
              <span className="rounded-full border border-success/20 bg-success/10 px-2.5 py-1 text-success shadow-sm backdrop-blur-md">
                QRIS Demo tersedia
              </span>
            </div>
          </AnimatedSection>

          <AnimatedSection className="no-scrollbar flex max-w-[calc(100vw-1.5rem)] gap-2 overflow-x-auto overscroll-x-contain pb-0.5 sm:grid sm:max-w-none sm:grid-cols-4 sm:gap-3 sm:overflow-visible sm:pb-0" itemSelector="[data-metric-item]" y={8}>
            <HeroMetric icon={Utensils} label="Meja" value={tableLabel} />
            <HeroMetric icon={Clock3} label="Estimasi" value={`${outlet.averagePrepTimeMinutes} menit`} />
            <HeroMetric icon={Store} label="Jam buka" value={outlet.openHours} />
            <HeroMetric icon={MapPin} label="Area" value={table.area} />
          </AnimatedSection>
        </div>
      </section>

      <section className="sticky top-0 z-20 px-3 pt-2 sm:relative sm:-mt-5 sm:px-4 sm:pt-0 lg:px-8 xl:px-10">
        <div className="mx-auto max-w-7xl rounded-[22px] border border-border bg-card/92 p-2 shadow-soft backdrop-blur-xl sm:rounded-[24px] sm:p-4 lg:p-5">
          <div className="grid gap-2">
            <label className="relative block" htmlFor="menu-search">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground sm:size-5" />
              <Input
                id="menu-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari kopi, makanan, dessert..."
                className="h-9 rounded-2xl bg-background/80 pl-10 text-sm shadow-sm sm:h-12 sm:pl-11"
              />
            </label>
            <div className="flex items-center justify-between gap-3 px-1 text-[11px] text-muted-foreground sm:text-xs">
              <span className="truncate">Pesanan dari {tableLabel}</span>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-success/20 bg-success/10 px-2.5 py-1 font-semibold text-success">
                <ShieldCheck className="size-3.5" />
                {accessExpired ? "Sesi expired" : "Sesi 2 jam"}
              </span>
            </div>
            <div className="rounded-2xl border border-border bg-background/80 p-2 shadow-sm sm:p-3">
              {registeredMember ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success sm:size-9">
                      <UserCheck className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">Halo, {registeredMember.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        Saldo tersedia {formatCurrency(memberBalance)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <Link
                      href={`/menu/${encodeURIComponent(outlet.slug)}/member`}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:gap-2 sm:rounded-2xl sm:px-3 sm:text-sm"
                    >
                      <WalletCards className="size-4" />
                      <span className="hidden min-[380px]:inline">Top Up</span>
                    </Link>
                    <Button variant="outline" size="sm" className="h-9 w-9 shrink-0 rounded-xl px-0 sm:h-10 sm:w-auto sm:px-3" onClick={handleMemberLogout}>
                      <LogOut className="size-4" />
                      <span className="hidden sm:inline">Keluar</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Member</p>
                    <p className="mt-0.5 line-clamp-1 text-xs leading-5 text-muted-foreground sm:line-clamp-none">
                      Masuk sebagai member untuk memakai saldo.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="h-9 shrink-0 rounded-xl px-3 text-xs sm:h-10 sm:w-auto sm:rounded-2xl sm:text-sm"
                    onClick={() => {
                      setMemberRegisterError("");
                      setMemberAuthTab("register");
                      setMemberRegisterOpen(true);
                    }}
                    disabled={accessExpired}
                  >
                    <UserPlus className="size-4" />
                    Masuk / Daftar
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className="no-scrollbar mt-2 max-w-full overflow-x-auto overscroll-x-contain pb-1 touch-pan-x sm:mt-4 lg:overflow-visible lg:pb-0">
            <div className="flex w-max max-w-none gap-1.5 pr-4 sm:gap-2 lg:w-full lg:flex-wrap lg:pr-0">
              <CategoryChip active={activeCategory === "all"} label="Semua" onClick={() => setActiveCategory("all")} />
              {categories.map((category) => (
                <CategoryChip
                  key={category.id}
                  active={activeCategory === category.id}
                  label={getMenuCategoryLabel(category)}
                  onClick={() => setActiveCategory(category.id)}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {lastOrder?.paymentStatus === "paid" && lastOrder.receiptToken ? (
        <section ref={receiptBannerRef} className="scroll-mt-4 mx-auto max-w-7xl px-3 pt-3 sm:px-4 sm:pt-5 lg:px-8 xl:px-10">
          <div className="rounded-[22px] border border-success/25 bg-success/10 p-3 shadow-soft sm:p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-success">Order {lastOrder.code} sudah lunas</p>
                <p className="mt-0.5 line-clamp-1 text-xs leading-5 text-muted-foreground sm:mt-1 sm:line-clamp-none">
                  Struk digital tersedia untuk pesanan ini.
                </p>
              </div>
              <Link
                href={`/receipt/${encodeURIComponent(lastOrder.receiptToken)}`}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-11 sm:px-4"
              >
                <ReceiptText className="size-4" />
                <span className="hidden min-[380px]:inline">Lihat Struk</span>
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {visibleReceiptHistory.length ? (
        <ReceiptHistoryPanel
          entries={visibleReceiptHistory}
          open={receiptHistoryOpen}
          onToggle={() => setReceiptHistoryOpen((current) => !current)}
        />
      ) : null}

      {featuredProducts.length ? (
        <section className="mx-auto max-w-7xl px-3 py-3 sm:px-4 sm:py-6 lg:px-8 xl:px-10">
          <div className="mb-2 flex items-start justify-between gap-3 sm:mb-3 sm:items-end">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase text-primary">Pilihan hari ini</p>
              <h2 className="mt-0.5 text-lg font-semibold leading-snug sm:mt-1 sm:text-xl">Menu favorit pelanggan</h2>
            </div>
            <p className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground shadow-sm sm:px-3 sm:text-sm">
              {itemCount()} item
            </p>
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 lg:gap-5">
            {featuredProducts.map((product) => {
              const productImage = resolveProductImage(product);

              return (
                <div key={product.id} className="contents">
                  <button
                    className="premium-press group grid w-full min-w-0 grid-cols-[84px_minmax(0,1fr)_42px] items-center gap-2 overflow-hidden rounded-2xl border border-border/90 bg-card/96 p-2 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-panel sm:hidden"
                    onClick={() => handleProductAction(product)}
                    disabled={product.availability === "sold-out"}
                  >
                    <div className="relative size-20 overflow-hidden rounded-xl bg-muted">
                      <Image
                        src={productImage}
                        alt={product.name}
                        fill
                        sizes="80px"
                        className="object-cover transition duration-300 group-hover:scale-[1.03]"
                        unoptimized={shouldUnoptimizeProductImage(productImage)}
                      />
                    </div>
                    <div className="flex min-w-0 flex-col justify-center gap-1 py-1">
                      <div>
                        <Badge variant="warning" className="px-2 py-0.5 text-[10px]">
                          <Star className="mr-1 size-3 fill-current" />
                          Best Seller
                        </Badge>
                        <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug">{product.name}</h3>
                        <p className="mt-1 line-clamp-1 text-xs leading-4 text-muted-foreground">{product.description}</p>
                      </div>
                      <ProductPrice product={product} size="sm" showBadge showSavings={false} />
                    </div>
                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition group-hover:scale-105">
                      <Plus className="size-4" />
                    </span>
                  </button>

                  <button
                    className="premium-press group hidden min-w-0 overflow-hidden rounded-3xl border border-border/90 bg-card/96 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-panel sm:flex sm:h-full sm:flex-col"
                    onClick={() => handleProductAction(product)}
                    disabled={product.availability === "sold-out"}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                      <Image
                        src={productImage}
                        alt={product.name}
                        fill
                        sizes="(min-width: 1024px) 33vw, 50vw"
                        className="object-cover transition duration-300 group-hover:scale-[1.035]"
                        unoptimized={shouldUnoptimizeProductImage(productImage)}
                      />
                      <Badge variant="warning" className="absolute left-3 top-3 px-2.5 py-1 text-[11px] shadow-sm">
                        <Star className="mr-1 size-3 fill-current" />
                        Best Seller
                      </Badge>
                    </div>
                    <div className="flex min-h-[156px] flex-1 flex-col justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <h3 className="line-clamp-2 text-base font-semibold leading-snug">{product.name}</h3>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-muted-foreground">{product.description}</p>
                      </div>
                      <div className="flex min-w-0 items-end justify-between gap-3">
                        <ProductPrice product={product} size="md" showBadge showSavings={false} />
                        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition group-hover:scale-105">
                          <Plus className="size-4" />
                        </span>
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="mx-auto flex max-w-7xl min-w-0 flex-col gap-2 px-3 pb-[calc(8.5rem+env(safe-area-inset-bottom))] sm:grid sm:grid-cols-2 sm:gap-4 sm:px-4 sm:pb-5 lg:grid-cols-3 lg:gap-5 lg:px-8 2xl:grid-cols-4 xl:px-10">
        {filteredProducts.map((product) => {
          const canAddProduct = product.availability !== "sold-out";
          const productImage = resolveProductImage(product);

          return (
            <div key={product.id} className="contents">
              <article
                className={cn(
                  "premium-press group grid w-full min-w-0 grid-cols-[84px_minmax(0,1fr)_44px] items-center gap-2 overflow-hidden rounded-2xl border border-border/90 bg-card/96 p-2 shadow-soft transition hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-panel sm:hidden",
                  canAddProduct ? "cursor-pointer select-none active:scale-[0.99]" : "cursor-not-allowed"
                )}
                role={canAddProduct ? "button" : undefined}
                tabIndex={canAddProduct ? 0 : undefined}
                aria-label={canAddProduct ? `Tambah ${product.name} ke keranjang` : undefined}
                onClick={canAddProduct ? () => handleProductAction(product) : undefined}
                onKeyDown={canAddProduct ? (event) => handleProductCardKeyDown(event, product) : undefined}
              >
                <div className="relative size-20 overflow-hidden rounded-xl bg-stone-100">
                  <Image
                    src={productImage}
                    alt={product.name}
                    fill
                    sizes="84px"
                    className="object-cover transition duration-300 group-hover:scale-[1.035]"
                    loading="lazy"
                    unoptimized={shouldUnoptimizeProductImage(productImage)}
                  />
                  {product.availability === "sold-out" ? (
                    <div className="premium-dim absolute inset-0 flex items-center justify-center text-popover-foreground">
                      <span className="rounded-full bg-popover/72 px-2.5 py-1 text-xs font-semibold backdrop-blur-sm">
                        Sold Out
                      </span>
                    </div>
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-col justify-center gap-1 py-1">
                  <div>
                    <h2 className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</h2>
                    <p className="mt-1 line-clamp-1 text-xs leading-4 text-muted-foreground">{product.description}</p>
                  </div>
                  <ProductPrice product={product} size="sm" showBadge showSavings={false} />
                </div>
                <Button
                  size="iconSm"
                  className="size-11 shrink-0 rounded-full shadow-sm"
                  disabled={product.availability === "sold-out"}
                  onClick={(event) => {
                    event.stopPropagation();
                    handleProductAction(product);
                  }}
                  onKeyDown={(event) => event.stopPropagation()}
                  aria-label={`Tambah ${product.name}`}
                >
                  <Plus className="size-4" />
                </Button>
              </article>

              <article
                className={cn(
                  "premium-press group hidden min-w-0 overflow-hidden rounded-3xl border border-border/90 bg-card/96 shadow-soft transition hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-panel sm:flex sm:h-full sm:flex-col",
                  canAddProduct ? "cursor-pointer select-none active:scale-[0.99]" : "cursor-not-allowed"
                )}
                role={canAddProduct ? "button" : undefined}
                tabIndex={canAddProduct ? 0 : undefined}
                aria-label={canAddProduct ? `Tambah ${product.name} ke keranjang` : undefined}
                onClick={canAddProduct ? () => handleProductAction(product) : undefined}
                onKeyDown={canAddProduct ? (event) => handleProductCardKeyDown(event, product) : undefined}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                  <Image
                    src={productImage}
                    alt={product.name}
                    fill
                    sizes="(min-width: 1536px) 25vw, (min-width: 1024px) 33vw, 50vw"
                    className="object-cover transition duration-300 group-hover:scale-[1.035]"
                    loading="lazy"
                    unoptimized={shouldUnoptimizeProductImage(productImage)}
                  />
                  <div className="absolute left-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1.5">
                    {product.badges.slice(0, 2).map((badge) => (
                      <Badge
                        key={badge}
                        className={`max-w-full truncate px-2 py-0.5 text-[10px] shadow-sm backdrop-blur-sm sm:text-xs ${productBadgeToneClass(badge)}`}
                        variant="secondary"
                      >
                        {isBestSellerBadge(badge) ? <Star className="mr-1 size-3 fill-current" /> : null}
                        {formatProductBadgeLabel(badge)}
                      </Badge>
                    ))}
                  </div>
                  {product.availability === "sold-out" ? (
                    <div className="premium-dim absolute inset-0 flex items-center justify-center text-popover-foreground">
                      <span className="rounded-full bg-popover/72 px-4 py-2 text-sm font-semibold backdrop-blur-sm">
                        Sold Out
                      </span>
                    </div>
                  ) : null}
                </div>
                <div className="flex min-h-[156px] flex-1 flex-col justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <h2 className="line-clamp-2 text-base font-semibold leading-snug">{product.name}</h2>
                    <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-muted-foreground">{product.description}</p>
                  </div>
                  <div className="flex min-w-0 items-end justify-between gap-3">
                    <ProductPrice product={product} size="md" showBadge showSavings={false} />
                    <Button
                      size="iconSm"
                      className="size-10 shrink-0 rounded-full shadow-sm"
                      disabled={product.availability === "sold-out"}
                      onClick={(event) => {
                        event.stopPropagation();
                        handleProductAction(product);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Tambah ${product.name}`}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                </div>
              </article>
            </div>
          );
        })}
        {!filteredProducts.length ? (
          <div className="rounded-[24px] border border-dashed border-border bg-card/90 p-6 text-center shadow-soft sm:col-span-2 lg:col-span-3 2xl:col-span-4">
            <p className="font-semibold">Menu tidak ditemukan</p>
            <p className="mt-1 text-sm text-muted-foreground">Coba kata kunci lain atau pilih kategori berbeda.</p>
          </div>
        ) : null}
      </section>

      {items.length ? (
        <div className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-30 mx-auto max-w-md sm:bottom-[calc(1rem+env(safe-area-inset-bottom))]">
          <AnimatedSection key={`${itemCount()}-${cartSubtotal}`} y={10}>
            <button
              className="premium-press flex w-full items-center justify-between rounded-[22px] border border-primary/20 bg-card/92 px-3 py-2 text-left text-foreground shadow-panel backdrop-blur-xl transition hover:bg-card sm:px-4 sm:py-2.5"
              onClick={() => setCartOpen(true)}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground sm:size-10 sm:rounded-2xl">
                  <ShoppingBag className="size-4 sm:size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold sm:text-sm">{itemCount()} item di keranjang</span>
                  <span className="block truncate text-[11px] text-muted-foreground sm:text-xs">
                    Lanjut bayar
                  </span>
                </span>
              </span>
              <span className="ml-3 shrink-0 text-sm font-semibold tabular-nums sm:text-base">{formatCurrency(totals.subtotal)}</span>
            </button>
          </AnimatedSection>
        </div>
      ) : null}

      {cartOpen ? (
        <div className="premium-dim fixed inset-0 z-40 flex items-end backdrop-blur-[2px]">
          <AnimatedSection className="max-h-[calc(92dvh-env(safe-area-inset-bottom))] w-full overflow-auto rounded-t-[28px] border border-border bg-popover shadow-panel" y={18}>
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-popover/96 p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-primary">Pesanan {tableLabel}</p>
                <h2 className="mt-1 text-lg font-semibold">Keranjang {tableLabel}</h2>
                <p className="text-sm text-muted-foreground">Review pilihan sebelum lanjut bayar.</p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Tutup keranjang" onClick={() => setCartOpen(false)}>
                <X className="size-5" />
              </Button>
            </div>

            <div className="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5">
              {items.map((item) => (
                <div key={item.id} className="flex gap-3 rounded-[22px] border border-border bg-card/72 p-3 shadow-sm">
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.productName}
                      width={64}
                      height={64}
                      className="size-16 rounded-xl object-cover"
                      loading="lazy"
                      unoptimized={shouldUnoptimizeProductImage(item.image)}
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{item.productName}</p>
                    {item.modifiers.length ? (
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {formatModifiers(item)}
                      </p>
                    ) : null}
                    {item.note ? <p className="mt-1 text-xs text-muted-foreground">Catatan: {item.note}</p> : null}
                    <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                      {formatCurrency(item.totalPrice)} / item
                    </p>
                    <button className="mt-2 text-xs font-semibold text-destructive" onClick={() => removeItem(item.id)}>
                      Hapus
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="icon" aria-label="Kurangi item" onClick={() => decreaseItem(item.id)}>
                      <Minus className="size-4" />
                    </Button>
                    <span className="w-6 text-center font-semibold tabular-nums">{item.quantity}</span>
                    <Button variant="outline" size="icon" aria-label="Tambah item" onClick={() => increaseItem(item.id)}>
                      <Plus className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}

              <div className="rounded-[22px] border border-border bg-secondary/80 p-4 text-sm">
                <PriceRow label="Subtotal" value={totals.subtotal} />
                <PriceRow label={`Service ${outlet.serviceChargePercent}%`} value={totals.serviceCharge} />
                <PriceRow label={`Pajak ${outlet.taxPercent}%`} value={totals.tax} />
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-base font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatCurrency(totals.total)}</span>
                </div>
              </div>

              <div className="rounded-[22px] border border-border bg-card/72 p-4 text-sm">
                {registeredMember ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold">Saldo tersedia</span>
                      <span className="font-semibold tabular-nums">{formatCurrency(memberBalance)}</span>
                    </div>
                    {memberBalanceInsufficient ? (
                      <p className="mt-2 text-xs leading-5 text-destructive">
                        Saldo tidak cukup. Silakan top up saldo atau pilih metode pembayaran lain.
                      </p>
                    ) : (
                      <p className="mt-2 text-xs leading-5 text-muted-foreground">
                        Bayar dengan Saldo Member bisa dipilih di checkout.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="flex items-start gap-3">
                    <WalletCards className="mt-0.5 size-5 text-primary" />
                    <p className="text-sm leading-6 text-muted-foreground">Masuk sebagai member untuk memakai saldo.</p>
                  </div>
                )}
              </div>

              <Button className="w-full" size="lg" disabled={!items.length} onClick={() => setCheckoutOpen(true)}>
                {accessExpired ? "Scan ulang QR meja" : "Lanjut checkout"}
              </Button>
            </div>
          </AnimatedSection>
        </div>
      ) : null}

      <Modal
        open={memberRegisterOpen}
        title={registeredMember ? "Akun member" : "Masuk / Daftar"}
        description={
          registeredMember
            ? "Status member aktif untuk sesi QR meja ini."
            : "Daftar member untuk menyimpan riwayat pesanan dan promo."
        }
        onClose={() => {
          setMemberRegisterOpen(false);
          setMemberRegisterError("");
        }}
      >
        <div className="space-y-4 p-4 sm:p-5">
          {registeredMember ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-success/20 bg-success/10 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
                    <UserCheck className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">Halo, {registeredMember.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{registeredMember.email ?? "Member Outletmu"}</p>
                  </div>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Button type="button" variant="outline" size="lg" onClick={() => setMemberRegisterOpen(false)}>
                  Tutup
                </Button>
                <Link
                  href={`/menu/${encodeURIComponent(outlet.slug)}/member`}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-base font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setMemberRegisterOpen(false)}
                >
                  <UserCheck className="size-4" />
                  Dashboard
                </Link>
                <Button type="button" size="lg" onClick={handleMemberLogout}>
                  <LogOut className="size-4" />
                  Keluar
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 rounded-2xl bg-secondary p-1">
                <button
                  type="button"
                  className={cn(
                    "h-10 rounded-xl text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    memberAuthTab === "login" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => {
                    setMemberAuthTab("login");
                    setMemberOtpSent(false);
                    setMemberOtpCode("");
                    setMemberOtpCooldownSeconds(0);
                    setMemberRegisterError("");
                    setMemberFormStartedAt(Date.now());
                  }}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  className={cn(
                    "h-10 rounded-xl text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    memberAuthTab === "register" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => {
                    setMemberAuthTab("register");
                    setMemberOtpSent(false);
                    setMemberOtpCode("");
                    setMemberOtpCooldownSeconds(0);
                    setMemberRegisterError("");
                    setMemberFormStartedAt(Date.now());
                  }}
                >
                  Daftar
                </button>
              </div>

              <form className="space-y-4" onSubmit={handleMemberOtpSubmit}>
                <div className="rounded-2xl bg-secondary p-4 text-sm leading-6 text-muted-foreground">
                  {memberAuthTab === "login"
                    ? "Masuk memakai OTP email yang terdaftar sebagai member outlet ini. Anda tetap bisa pesan sebagai guest tanpa masuk."
                    : "Register member hanya aktif dari sesi QR meja ini. Anda tetap bisa pesan sebagai guest tanpa daftar."}
                </div>
                {memberAuthTab === "register" ? (
                  <label className="block space-y-2" htmlFor="member-name">
                    <span className="text-sm font-medium">
                      Nama <span className="text-destructive">*</span>
                    </span>
                    <Input
                      id="member-name"
                      value={memberForm.name}
                      onChange={(event) => {
                        setMemberForm((current) => ({ ...current, name: event.target.value }));
                        if (memberRegisterError) setMemberRegisterError("");
                      }}
                      placeholder="Contoh: Raka"
                      autoComplete="name"
                    />
                  </label>
                ) : null}
                <label className="block space-y-2" htmlFor="member-email">
                  <span className="text-sm font-medium">
                    Email <span className="text-destructive">*</span>
                  </span>
                  <Input
                    id="member-email"
                    value={memberForm.email}
                    onChange={(event) => {
                      setMemberForm((current) => ({ ...current, email: event.target.value }));
                      if (memberRegisterError) setMemberRegisterError("");
                    }}
                    placeholder="nama@email.com"
                    type="email"
                    autoComplete="email"
                    disabled={memberOtpSent}
                  />
                </label>
                {memberAuthTab === "register" ? (
                  <label className="block space-y-2" htmlFor="member-phone">
                    <span className="text-sm font-medium">Nomor WhatsApp opsional</span>
                    <Input
                      id="member-phone"
                      value={memberForm.phone}
                      onChange={(event) => {
                        setMemberForm((current) => ({ ...current, phone: event.target.value }));
                        if (memberRegisterError) setMemberRegisterError("");
                      }}
                      placeholder="Contoh: 081234567890"
                      inputMode="tel"
                      autoComplete="tel"
                    />
                  </label>
                ) : null}
                <input
                  aria-hidden="true"
                  className="hidden"
                  tabIndex={-1}
                  autoComplete="off"
                  value={memberForm.website}
                  onChange={(event) => setMemberForm((current) => ({ ...current, website: event.target.value }))}
                  name="website"
                />
                {/* TODO: WhatsApp OTP resmi memerlukan WhatsApp Business Platform/BSP dan biasanya berbayar per authentication template message. */}
                {memberOtpSent ? (
                  <div className="space-y-3 rounded-2xl border border-border bg-background p-3">
                    <label className="block space-y-2" htmlFor="member-otp-code">
                      <span className="text-sm font-medium">
                        Kode OTP <span className="text-destructive">*</span>
                      </span>
                      <Input
                        id="member-otp-code"
                        value={memberOtpCode}
                        onChange={(event) => {
                          setMemberOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                          if (memberRegisterError) setMemberRegisterError("");
                        }}
                        placeholder="6 digit"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                      />
                    </label>
                    <button
                      type="button"
                      className="text-xs font-semibold text-primary transition hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-muted-foreground"
                      onClick={sendMemberOtp}
                      disabled={memberRegisterLoading || memberOtpCooldownSeconds > 0}
                    >
                      {memberOtpCooldownSeconds > 0
                        ? `Tunggu ${memberOtpCooldownSeconds} detik sebelum kirim ulang.`
                        : "Kirim ulang kode"}
                    </button>
                  </div>
                ) : null}
                {memberRegisterError ? (
                  <div className="rounded-2xl bg-destructive/10 p-3 text-sm leading-6 text-destructive">
                    <div className="flex items-start gap-2">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" />
                      <span>{memberRegisterError}</span>
                    </div>
                  </div>
                ) : null}
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setMemberRegisterOpen(false)}
                    disabled={memberRegisterLoading}
                  >
                    Nanti saja
                  </Button>
                  <Button type="submit" size="lg" disabled={memberRegisterLoading || accessExpired}>
                    {memberRegisterLoading ? "Memproses..." : memberOtpSent ? "Verifikasi OTP" : "Kirim kode OTP"}
                  </Button>
                </div>
              </form>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={checkoutOpen}
        title="Konfirmasi pesanan"
        description="Pastikan nama dan pesanan sudah benar sebelum dikirim ke kasir."
        onClose={() => setCheckoutOpen(false)}
      >
        <div className="space-y-4 p-4 sm:p-5">
          <div className="rounded-2xl bg-secondary p-4">
            <div className="flex items-start gap-3">
              <ReceiptText className="mt-0.5 size-5 text-primary" />
              <div>
                <p className="font-semibold">Pesanan dari {tableLabel}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Pilih metode pembayaran. Order masuk kitchen setelah pembayaran berhasil.
                </p>
                <p className="mt-2 text-xs font-semibold text-muted-foreground">
                  {accessExpired
                    ? "Sesi menu sudah habis. Silakan scan QR ulang."
                    : `Sesi menu berlaku 2 jam${menuSessionExpiresAt ? `, sampai ${formatAccessExpiry(menuSessionExpiresAt)}` : "."}`}
                </p>
              </div>
            </div>
          </div>
          <label className="block space-y-2" htmlFor="customer-name">
            <span className="text-sm font-medium">
              Nama pelanggan <span className="text-destructive">*</span>
            </span>
            <Input
              id="customer-name"
              value={customerName}
              onChange={(event) => {
                setCustomerName(event.target.value);
                if (checkoutError) setCheckoutError("");
              }}
              placeholder="Contoh: Raka"
              autoComplete="name"
            />
          </label>
          {checkoutError ? (
            <div className="rounded-2xl bg-destructive/10 p-3 text-sm leading-6 text-destructive">
              <div className="flex items-start gap-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <span>{checkoutError}</span>
              </div>
              {isStaleCartError(checkoutError) ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 border-destructive/30 bg-background text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    clearCart();
                    setCheckoutError("");
                    setCheckoutOpen(false);
                    setCartOpen(false);
                  }}
                >
                  Perbarui keranjang
                </Button>
              ) : null}
            </div>
          ) : null}
          <label className="block space-y-2" htmlFor="order-notes">
            <span className="text-sm font-medium">Catatan order opsional</span>
            <Input
              id="order-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Less ice, tidak pedas, dsb."
            />
          </label>
          <div className="space-y-2">
            <p className="text-sm font-medium">Metode pembayaran</p>
            <div className="grid gap-2">
              <button
                type="button"
                className={cn(
                  "flex min-h-16 items-center justify-between gap-3 rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  checkoutPaymentMethod === "qris"
                    ? "border-primary bg-primary/10"
                    : "border-border bg-background hover:bg-secondary"
                )}
                onClick={() => {
                  setCheckoutPaymentMethod("qris");
                  if (checkoutError) setCheckoutError("");
                }}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">QRIS Demo</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">Scan QR demo untuk melanjutkan order.</span>
                </span>
                <span className={cn("size-3 rounded-full border", checkoutPaymentMethod === "qris" ? "border-primary bg-primary" : "border-border")} />
              </button>

              <button
                type="button"
                className={cn(
                  "flex min-h-16 items-center justify-between gap-3 rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                  checkoutPaymentMethod === "member-balance"
                    ? "border-primary bg-primary/10"
                    : "border-border bg-background hover:bg-secondary disabled:hover:bg-background"
                )}
                onClick={() => {
                  if (!canUseMemberBalance) return;
                  setCheckoutPaymentMethod("member-balance");
                  if (checkoutError) setCheckoutError("");
                }}
                disabled={!canUseMemberBalance}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">Saldo Member</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {registeredMember
                      ? `Saldo tersedia ${formatCurrency(memberBalance)}`
                      : "Masuk sebagai member untuk memakai saldo."}
                  </span>
                  {memberBalanceInsufficient ? (
                    <span className="mt-1 block text-xs leading-5 text-destructive">
                      Saldo tidak cukup. Silakan top up saldo atau pilih metode pembayaran lain.
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    "size-3 rounded-full border",
                    checkoutPaymentMethod === "member-balance" ? "border-primary bg-primary" : "border-border"
                  )}
                />
              </button>
            </div>
          </div>
          <div className="rounded-2xl border border-border p-4 dark:border-white/10">
            <div className="mb-3 rounded-2xl bg-secondary/70 p-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Nama</span>
                <span className="font-semibold">{customerName.trim() || "Belum diisi"}</span>
              </div>
            </div>
            <div className="mb-3 rounded-2xl bg-secondary/70 p-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Meja</span>
                <span className="font-semibold">{tableLabel}</span>
              </div>
            </div>
            <div className="mb-3 max-h-40 space-y-2 overflow-y-auto rounded-2xl bg-secondary/70 p-3 text-sm">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.quantity}x {item.productName}</span>
                    {item.modifiers.length ? (
                      <span className="block truncate text-xs text-muted-foreground">{formatModifiers(item)}</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">{formatCurrency(item.totalPrice * item.quantity)}</span>
                </div>
              ))}
            </div>
            <PriceRow label={checkoutPaymentMethod === "member-balance" ? "Total Saldo Member" : "Total QRIS Demo"} value={totals.total} strong />
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {checkoutPaymentMethod === "member-balance"
                ? "Saldo Member akan dipotong setelah transaksi berhasil."
                : "Ini bukan pembayaran asli. Scan QRIS Demo diperlukan untuk melanjutkan pesanan."}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" size="lg" onClick={() => setCheckoutOpen(false)} disabled={checkoutLoading}>
              Kembali
            </Button>
            <Button size="lg" onClick={handleCheckout} disabled={!items.length || checkoutLoading || accessExpired || isStaleCartError(checkoutError)}>
              {accessExpired
                ? "Scan ulang QR meja"
                : checkoutLoading
                  ? checkoutPaymentMethod === "member-balance"
                    ? "Memproses..."
                    : "Menyiapkan QR..."
                  : checkoutPaymentMethod === "member-balance"
                    ? "Bayar dengan Saldo Member"
                    : "Bayar QRIS Demo"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={paymentOpen}
        title="QRIS Demo"
        description="Scan QR demo untuk melanjutkan pesanan."
        onClose={closePayment}
      >
        <div className="space-y-5 p-4 sm:p-5">
          <div className={cn("rounded-2xl border p-4", paymentCopy.panelClass)}>
            <div className="flex items-start gap-3">
              <PaymentStatusIcon className={cn("mt-0.5 size-6", paymentCopy.iconClass)} />
              <div>
                <p className="font-semibold">{paymentCopy.title}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {lastOrder?.code ? `Order ${lastOrder.code} · ` : ""}
                  Nama: {lastOrder?.customerName} · {tableLabel}
                </p>
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-[276px] rounded-[28px] border border-border bg-white p-4 shadow-soft">
            {mockPayment?.qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mockPayment.qrDataUrl}
                alt="QRIS Demo untuk konfirmasi order"
                className="aspect-square w-full rounded-[18px] object-contain"
              />
            ) : (
              <div className="flex aspect-square w-full items-center justify-center rounded-[18px] bg-secondary text-primary">
                <QrCode className="size-14" />
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-secondary p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <WalletCards className="size-5 text-primary" />
                Total QRIS Demo
              </span>
              <span className="font-semibold tabular-nums">{formatCurrency(lastOrder?.total ?? 0)}</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Scan QR demo untuk melanjutkan pesanan.
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Pesanan otomatis dibatalkan jika tidak dikonfirmasi dalam 10 menit.
            </p>
            {mockPayment?.status === "waiting" ? (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-background/70 px-3 py-2 text-xs font-semibold">
                <span className="text-muted-foreground">Waktu tersisa</span>
                <span className="font-mono text-base tabular-nums text-foreground">{formatPaymentCountdown(paymentSecondsLeft)}</span>
              </div>
            ) : null}
            {mockPayment?.expiresAt ? (
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                Kedaluwarsa: {formatMockPaymentExpiry(mockPayment.expiresAt)}
              </p>
            ) : null}
          </div>

          <div className="grid gap-2">
            {mockPayment?.status === "expired" ? (
              <Button
                className="w-full"
                onClick={() => {
                  setPaymentOpen(false);
                  setCheckoutOpen(true);
                }}
              >
                Buat pesanan ulang
              </Button>
            ) : (
              <div className={cn("grid gap-2", mockPayment?.status === "confirmed" && lastOrder?.receiptToken ? "sm:grid-cols-2" : "")}>
                {mockPayment?.status === "confirmed" && lastOrder?.receiptToken ? (
                  <Link
                    href={`/receipt/${encodeURIComponent(lastOrder.receiptToken)}`}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ReceiptText className="size-4" />
                    Lihat Struk
                  </Link>
                ) : null}
                <Button className="w-full" variant={mockPayment?.status === "confirmed" && lastOrder?.receiptToken ? "outline" : "default"} onClick={closePayment}>
                  {mockPayment?.status === "confirmed" ? "Selesai" : "Kembali ke menu"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ProductOptionSheet
        product={selectedProduct}
        open={Boolean(selectedProduct)}
        contextLabel="Menu pelanggan"
        onClose={() => setSelectedProduct(null)}
        onAdd={handleConfiguredAdd}
      />
    </main>
  );
}

function sanitizeMenuProduct(product: Product): Product {
  const replacement = blockedDemoProductNames.get(product.name.trim().toLowerCase());

  if (!replacement) {
    return product;
  }

  return {
    ...product,
    name: replacement.name,
    description: replacement.description
  };
}

function getMenuCategoryLabel(category: Category) {
  const key = `${category.slug} ${category.name}`.toLowerCase();

  if (key.includes("coffee-milk") || key.includes("coffee milk") || key.includes("kopi susu")) {
    return "Kopi Susu";
  }

  if (key.includes("black-coffee") || key.includes("black coffee") || key.includes("kopi hitam")) {
    return "Kopi Hitam";
  }

  if (key.includes("tea") || key.includes("fresh") || key.includes("non coffee")) {
    return "Non Coffee";
  }

  if (key.includes("main") || key.includes("food") || key.includes("makanan")) {
    return "Makanan";
  }

  if (key.includes("dessert")) {
    return "Dessert";
  }

  if (key.includes("bundle") || key.includes("paket")) {
    return "Paket";
  }

  return category.name;
}

function getCustomerTableLabel(table: Table) {
  const match = table.name.match(/^Meja\s+\d+/i)?.[0];
  if (match) return match.replace(/^meja/i, "Meja");
  return `Meja ${table.number}`;
}

function HeroMetric({
  icon: Icon,
  label,
  value
}: {
  icon: typeof Clock3;
  label: string;
  value: string;
}) {
  return (
    <div data-metric-item className="premium-glass premium-press min-w-[116px] rounded-xl p-2 backdrop-blur-sm hover:-translate-y-0.5 hover:border-primary/25 sm:min-w-0 sm:rounded-2xl sm:p-3">
      <Icon className="size-3.5 text-muted-foreground sm:size-4" />
      <p className="mt-1 text-[10px] font-medium uppercase text-muted-foreground sm:mt-2 sm:text-[11px]">{label}</p>
      <p className="mt-0.5 truncate text-xs font-semibold capitalize sm:mt-1 sm:text-sm">{value}</p>
    </div>
  );
}

function CategoryChip({
  active,
  label,
  onClick
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={cn(
        "premium-press h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition sm:h-10 sm:px-4 sm:text-sm",
        active
          ? "-translate-y-0.5 border-primary bg-primary text-primary-foreground shadow-soft"
          : "border-border bg-background/86 text-muted-foreground hover:-translate-y-0.5 hover:border-primary/25 hover:bg-secondary hover:text-foreground"
      )}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function PriceRow({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between py-1 ${strong ? "font-semibold" : "text-muted-foreground"}`}>
      <span>{label}</span>
      <span className="tabular-nums text-foreground">{formatCurrency(value)}</span>
    </div>
  );
}

function ReceiptHistoryPanel({
  entries,
  open,
  onToggle
}: {
  entries: ReceiptHistoryEntry[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <section className="mx-auto max-w-7xl px-3 pt-3 sm:px-4 sm:pt-5 lg:px-8 xl:px-10">
      <div className="overflow-hidden rounded-[22px] border border-border bg-card/92 shadow-soft dark:border-white/10">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 p-3 text-left transition hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
          onClick={onToggle}
          aria-expanded={open}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/10 sm:size-10">
              <ReceiptText className="size-4 sm:size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">Struk pesanan terakhir</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                {entries.length} struk tersimpan di perangkat ini.
              </span>
            </span>
          </span>
          <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition", open ? "rotate-180" : "")} />
        </button>

        {open ? (
          <div className="space-y-2 border-t border-border p-2.5 dark:border-white/10 sm:p-3">
            {entries.map((entry) => (
              <div
                key={entry.orderCode}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/80 p-3 dark:border-white/10"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Order {entry.orderCode}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {formatCurrency(entry.total)} · {formatReceiptHistoryTime(entry.paidAt)}
                  </p>
                </div>
                <Link
                  href={`/receipt/${encodeURIComponent(entry.receiptToken)}`}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ReceiptText className="size-4" />
                  <span className="hidden min-[380px]:inline">Lihat struk</span>
                </Link>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function formatModifiers(item: CartItem) {
  return item.modifiers.map((modifier) => modifier.valueName).join(" · ");
}

function formatApiError(data: { message?: string; error?: string; details?: unknown }, fallback: string) {
  const detail = Array.isArray(data.details) && data.details[0] && typeof data.details[0] === "object"
    ? "message" in data.details[0]
      ? String((data.details[0] as { message?: unknown }).message)
      : ""
    : "";

  return detail ? `${data.message ?? data.error ?? fallback}: ${detail}` : data.message ?? data.error ?? fallback;
}

function isStaleCartError(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("perbarui keranjang") ||
    normalized.includes("menu berubah") ||
    normalized.includes("keranjang diperbarui") ||
    normalized.includes("keranjang sudah tidak valid")
  );
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isInvalidCartResponse(data: { code?: string; message?: string; error?: string }) {
  const message = `${data.message ?? data.error ?? ""}`.toLowerCase();
  return (
    data.code === invalidCartItemCode ||
    message.includes("produk tidak valid") ||
    message.includes("keranjang sudah tidak valid") ||
    message.includes("menu berubah")
  );
}

function isInvalidMenuSessionResponse(data: { code?: string; message?: string; error?: string }) {
  return data.code === invalidMenuSessionCode || data.code === expiredMenuSessionCode;
}

function getInvalidProductIds(data: { invalidProductIds?: unknown }) {
  return Array.isArray(data.invalidProductIds)
    ? data.invalidProductIds.filter((productId): productId is string => typeof productId === "string" && productId.length > 0)
    : [];
}

function getMockPaymentCopy(status: MockPaymentState["status"], message?: string) {
  if (status === "confirmed") {
    return {
      icon: CheckCircle2,
      title: "Order berhasil dikirim ke kitchen",
      panelClass: "border-success/25 bg-success/10",
      iconClass: "text-success"
    };
  }

  if (status === "expired") {
    return {
      icon: CircleAlert,
      title: message ?? paymentExpiredMessage,
      panelClass: "border-destructive/25 bg-destructive/10",
      iconClass: "text-destructive"
    };
  }

  if (status === "error") {
    return {
      icon: CircleAlert,
      title: message ?? "Status QR demo belum bisa dicek",
      panelClass: "border-destructive/25 bg-destructive/10",
      iconClass: "text-destructive"
    };
  }

  return {
    icon: QrCode,
    title: "Menunggu scan QR demo...",
    panelClass: "border-warning/25 bg-warning/10",
    iconClass: "text-amber-700 dark:text-amber-200"
  };
}

function formatMockPaymentExpiry(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "10 menit setelah checkout";

  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function formatPaymentCountdown(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  const minutesPart = Math.floor(safeSeconds / 60);
  const secondsPart = safeSeconds % 60;
  return `${minutesPart}:${secondsPart.toString().padStart(2, "0")}`;
}

function formatAccessExpiry(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "2 jam setelah scan";

  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function getReceiptHistoryStorageKey(outletSlug: string) {
  return `tokomu:receipt-history:${outletSlug}`;
}

function readReceiptHistory(outletSlug: string): ReceiptHistoryEntry[] {
  if (typeof window === "undefined") return [];

  try {
    const rawValue = window.localStorage.getItem(getReceiptHistoryStorageKey(outletSlug));
    if (!rawValue) return [];

    const parsed = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(isReceiptHistoryEntry)
      .sort(sortReceiptHistory)
      .slice(0, receiptHistoryLimit);
  } catch {
    return [];
  }
}

function upsertReceiptHistory(outletSlug: string, entry: ReceiptHistoryEntry) {
  if (typeof window === "undefined") return [];

  const current = readReceiptHistory(outletSlug);
  const updated = [
    entry,
    ...current.filter((item) => item.orderCode !== entry.orderCode)
  ]
    .sort(sortReceiptHistory)
    .slice(0, receiptHistoryLimit);

  try {
    window.localStorage.setItem(getReceiptHistoryStorageKey(outletSlug), JSON.stringify(updated));
  } catch {
    // Receipt history is a convenience cache only; the token link remains usable from current state.
  }

  return updated;
}

function isReceiptHistoryEntry(value: unknown): value is ReceiptHistoryEntry {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Partial<ReceiptHistoryEntry>;
  return (
    typeof candidate.orderCode === "string" &&
    typeof candidate.receiptToken === "string" &&
    typeof candidate.paidAt === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.total === "number" &&
    Number.isFinite(candidate.total)
  );
}

function sortReceiptHistory(left: ReceiptHistoryEntry, right: ReceiptHistoryEntry) {
  return getReceiptHistoryTime(right) - getReceiptHistoryTime(left);
}

function getReceiptHistoryTime(entry: ReceiptHistoryEntry) {
  const paidAt = Date.parse(entry.paidAt);
  if (Number.isFinite(paidAt)) return paidAt;

  const createdAt = Date.parse(entry.createdAt);
  return Number.isFinite(createdAt) ? createdAt : 0;
}

function isReceiptHistoryFresh(paidAt: string) {
  const time = Date.parse(paidAt);
  return Number.isFinite(time) && Date.now() - time <= receiptHistoryCollapseAfterMs;
}

function formatReceiptHistoryTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "baru saja";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}
