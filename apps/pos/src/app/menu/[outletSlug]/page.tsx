import Link from "next/link";
import { AlertTriangle, LogIn, QrCode } from "lucide-react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CustomerMenu } from "@/components/menu/customer-menu";
import { ClearMenuSessionCookie } from "@/components/menu/clear-menu-session-cookie";
import { HumanVerificationGate } from "@/components/security/human-verification";
import { isTurnstileConfigured } from "@/lib/human-verification";
import { getMenuData } from "@/lib/menu-data";
import { MENU_SESSION_COOKIE_NAME, MENU_SESSION_EXPIRED_CODE } from "@/lib/menu-session";

type MenuPageProps = {
  params: Promise<{ outletSlug: string }>;
  searchParams: Promise<{ session?: string | string[] }>;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function MenuPage({ params, searchParams }: MenuPageProps) {
  const { outletSlug } = await params;
  const query = await searchParams;
  const legacyQueryToken = Array.isArray(query.session) ? query.session[0] : query.session;

  if (legacyQueryToken) {
    redirect(`/menu/${encodeURIComponent(outletSlug)}`);
  }

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(MENU_SESSION_COOKIE_NAME)?.value;

  if (!sessionToken) {
    return (
      <MenuSessionMessage
        title="Sesi menu sudah habis"
        description="Sesi menu sudah habis. Silakan scan QR ulang."
      />
    );
  }

  const menuResult = await getMenuData(outletSlug, sessionToken);

  if (!menuResult.ok) {
    return (
      <MenuSessionMessage
        title={menuResult.code === MENU_SESSION_EXPIRED_CODE ? "Sesi menu sudah habis" : "Sesi menu tidak valid"}
        description={menuResult.message}
      />
    );
  }

  const { data } = menuResult;
  const menu = (
    <CustomerMenu
      outlet={data.outlet}
      table={data.table}
      categories={data.categories}
      products={data.products}
      menuSessionExpiresAt={data.menuSessionExpiresAt}
    />
  );

  if (!isTurnstileConfigured()) {
    return menu;
  }

  return (
    <HumanVerificationGate
      action="menu_checkout"
      title="Verifikasi menu"
      description="Verifikasi singkat ini hanya diminta saat sesi publik belum dikenali. Setelah lolos, menu dan checkout tetap lancar."
    >
      {menu}
    </HumanVerificationGate>
  );
}

function MenuSessionMessage({ title, description }: { title: string; description: string }) {
  return (
    <main className="min-h-dvh bg-background px-5 py-8 text-foreground">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-md flex-col justify-center">
        <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-soft">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangle className="size-7" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
          <ClearMenuSessionCookie />
          <div className="mt-6 grid gap-2">
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-border bg-background px-4 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <QrCode className="size-4" />
              Instruksi scan QR
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogIn className="size-4" />
              Masuk
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
