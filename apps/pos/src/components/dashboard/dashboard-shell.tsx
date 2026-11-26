"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BadgeDollarSign,
  Boxes,
  ChefHat,
  ClipboardCheck,
  HandCoins,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Table2,
  Users,
  X
} from "lucide-react";
import { signOut } from "next-auth/react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ReauthDialog } from "@/components/ui/reauth-dialog";
import { ThemeToggle } from "@/components/dashboard/theme-toggle";
import {
  clearReauthLock,
  clearReauthSession,
  clearStoredLastActivity,
  getStoredLastActivity,
  getStoredReauthUntil,
  isReauthLockRequired,
  setReauthLock,
  setStoredLastActivity
} from "@/lib/reauth-client";
import { roleHome } from "@/lib/route-access";
import { getTwoFactorLoginPath } from "@/lib/two-factor-status";
import { cn } from "@/lib/utils";

type DashboardRole = "ADMIN" | "OWNER" | "MANAGER" | "CASHIER" | "KITCHEN" | "STAFF";

const navItems: Array<{ href: string; label: string; icon: typeof LayoutDashboard; roles: DashboardRole[] }> = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/kasir", label: "POS Kasir", icon: ShoppingCart, roles: ["ADMIN", "OWNER", "MANAGER", "CASHIER"] },
  { href: "/orders", label: "Orders", icon: ReceiptText, roles: ["ADMIN", "OWNER", "MANAGER", "CASHIER"] },
  { href: "/kitchen", label: "Kitchen", icon: ChefHat, roles: ["ADMIN", "OWNER", "MANAGER", "KITCHEN"] },
  { href: "/transactions", label: "Transaksi", icon: History, roles: ["ADMIN", "OWNER", "MANAGER", "CASHIER"] },
  { href: "/members", label: "Member", icon: BadgeDollarSign, roles: ["ADMIN", "OWNER", "MANAGER", "CASHIER"] },
  { href: "/products", label: "Produk", icon: Package, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/inventory", label: "Inventory", icon: Boxes, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/tables", label: "QR Meja", icon: Table2, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/reports", label: "Reports", icon: BarChart3, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/expenses", label: "Pengeluaran", icon: HandCoins, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/audit-logs", label: "Audit Log", icon: ShieldCheck, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/staff", label: "Staff", icon: Users, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/staff/attendance", label: "Absensi", icon: ClipboardCheck, roles: ["ADMIN", "OWNER", "MANAGER"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["ADMIN", "OWNER", "MANAGER"] }
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<DashboardRole | null>(null);
  const [idleReauthOpen, setIdleReauthOpen] = useState(false);
  const visibleNavItems = useMemo(
    () => (role ? navItems.filter((item) => item.roles.includes(role)) : []),
    [role]
  );
  const homeHref = role ? roleHome[role] : "/dashboard";
  const quickLink = role === "KITCHEN" ? { href: "/kitchen", label: "Kitchen" } : { href: "/kasir", label: "POS" };

  const handleLogout = () => {
    clearReauthLock();
    clearReauthSession();
    clearStoredLastActivity();
    signOut({ callbackUrl: "/login" });
  };

  useEffect(() => {
    let active = true;
    let expiryTimeout: number | undefined;

    const redirectToLogin = () => {
      const callbackUrl = pathname || "/dashboard";
      window.location.href = `/login?callbackUrl=${encodeURIComponent(callbackUrl)}&expired=1`;
    };

    fetch("/api/auth/session", { cache: "no-store" })
      .then(
        (response) =>
          response.json() as Promise<{
            sessionExpired?: boolean;
            sessionExpiresAt?: string;
            twoFactorRequired?: boolean;
            twoFactorEnabled?: boolean;
            twoFactorVerified?: boolean;
            user?: { role?: DashboardRole };
          }>
      )
      .then((data) => {
        if (!active) return;

        if (data.sessionExpired) {
          redirectToLogin();
          return;
        }

        if (data.sessionExpiresAt) {
          const msUntilExpiry = new Date(data.sessionExpiresAt).getTime() - Date.now();
          if (msUntilExpiry <= 0) {
            redirectToLogin();
            return;
          }

          expiryTimeout = window.setTimeout(redirectToLogin, msUntilExpiry);
        }

        const callbackUrl = pathname || "/dashboard";
        const twoFactorPath = getTwoFactorLoginPath(data, callbackUrl);
        if (twoFactorPath) {
          window.location.href = twoFactorPath;
          return;
        }

        setRole(data.user?.role ?? null);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (expiryTimeout) window.clearTimeout(expiryTimeout);
    };
  }, [pathname]);

  useEffect(() => {
    const idleMs = 15 * 60 * 1000;
    const checkIntervalMs = 30 * 1000;
    let timeout: number | undefined;

    const showIdleReauth = () => {
      clearReauthSession();
      setIdleReauthOpen(true);
    };

    const triggerIdleIfStale = () => {
      if (isReauthLockRequired()) {
        showIdleReauth();
        return;
      }

      const last = getStoredLastActivity();
      if (last > 0 && Date.now() - last > idleMs) {
        if (getStoredReauthUntil() <= Date.now()) {
          setReauthLock();
          showIdleReauth();
        }
      }
    };

    const bumpActivity = () => {
      if (isReauthLockRequired()) {
        showIdleReauth();
        return;
      }

      setStoredLastActivity();
      if (timeout) window.clearTimeout(timeout);
      timeout = window.setTimeout(triggerIdleIfStale, idleMs);
    };

    // On mount: kalau sudah lama idle sebelum refresh, langsung trigger modal
    triggerIdleIfStale();
    if (!isReauthLockRequired() && getStoredLastActivity() === 0) {
      setStoredLastActivity();
    }
    if (timeout) window.clearTimeout(timeout);
    timeout = window.setTimeout(triggerIdleIfStale, idleMs);

    const events = ["mousemove", "keydown", "pointerdown", "touchstart", "scroll"];
    events.forEach((event) => window.addEventListener(event, bumpActivity, { passive: true }));

    const onVisibility = () => {
      if (document.visibilityState === "visible") triggerIdleIfStale();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const interval = window.setInterval(triggerIdleIfStale, checkIntervalMs);

    return () => {
      if (timeout) window.clearTimeout(timeout);
      window.clearInterval(interval);
      events.forEach((event) => window.removeEventListener(event, bumpActivity));
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border/80 bg-card/92 px-3 shadow-soft backdrop-blur-xl xl:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="iconSm" aria-label="Buka navigasi" onClick={() => setOpen(true)}>
            <Menu className="size-5" />
          </Button>
          <Link href={homeHref} className="flex min-w-0 items-center gap-2 font-semibold">
            <Image
              src="/branding/outletmu-full-light.png"
              alt="Outletmu"
              width={1945}
              height={395}
              priority
              sizes="108px"
              className="h-6 w-auto object-contain"
            />
          </Link>
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href={quickLink.href}
            prefetch
            onMouseEnter={() => router.prefetch(quickLink.href)}
            onFocus={() => router.prefetch(quickLink.href)}
            className="inline-flex h-9 items-center rounded-xl bg-secondary px-3 text-xs font-semibold text-secondary-foreground"
          >
            {quickLink.label}
          </Link>
          <ThemeToggle size="iconSm" />
          <Button variant="ghost" size="iconSm" aria-label="Logout" onClick={handleLogout}>
            <LogOut className="size-4" />
          </Button>
        </div>
      </header>

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[min(88vw,320px)] flex-col border-r border-border bg-card/96 px-3 py-4 shadow-panel backdrop-blur-xl transition-transform xl:w-[268px] xl:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3">
          <Link href={homeHref} className="flex items-center gap-3">
            <Image
              src="/branding/outletmu-full-light.png"
              alt="Outletmu"
              width={1945}
              height={395}
              priority
              sizes="128px"
              className="h-7 w-auto object-contain"
            />
          </Link>
          <Button className="xl:hidden" variant="ghost" size="icon" aria-label="Tutup navigasi" onClick={() => setOpen(false)}>
            <X className="size-5" />
          </Button>
        </div>

        <nav className="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {visibleNavItems.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                onMouseEnter={() => router.prefetch(item.href)}
                onFocus={() => router.prefetch(item.href)}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className="size-[18px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 shrink-0 space-y-3 rounded-xl border border-border bg-background/72 p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Kopi Senja</p>
              <span className="mt-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                POS Basic
              </span>
            </div>
            <ThemeToggle size="iconSm" />
          </div>
          <Link
            href="/scan/K7F9A2P9"
            prefetch
            onMouseEnter={() => router.prefetch("/scan/K7F9A2P9")}
            onFocus={() => router.prefetch("/scan/K7F9A2P9")}
            className="inline-flex h-9 w-full items-center justify-center rounded-xl border border-border text-xs font-semibold transition hover:bg-secondary"
          >
            Lihat QR menu
          </Link>
          <Button className="h-9 w-full justify-center rounded-xl" variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="size-4" />
            Logout
          </Button>
        </div>
      </aside>

      {open ? (
        <button
          aria-label="Tutup navigasi"
          className="premium-dim fixed inset-0 z-40 xl:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <main className="min-w-0 overflow-x-clip xl:pl-[268px]">
        <div className="mx-auto max-w-7xl px-3 py-4 pb-24 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
      <ReauthDialog
        open={idleReauthOpen}
        title="Sesi idle terlalu lama"
        description="Untuk keamanan outlet, masukkan password lagi sebelum lanjut memakai dashboard."
        cancelLabel="Logout"
        onCancel={() => {
          handleLogout();
        }}
        onVerified={() => {
          clearReauthLock();
          setStoredLastActivity();
          setIdleReauthOpen(false);
        }}
      />
    </div>
  );
}
