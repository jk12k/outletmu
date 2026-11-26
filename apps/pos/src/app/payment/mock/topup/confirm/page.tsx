import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Clock3, QrCode } from "lucide-react";
import { cookies } from "next/headers";
import { getMemberAccessByTokens } from "@/lib/member-access";
import { MEMBER_SESSION_COOKIE_NAME } from "@/lib/member-session";
import { MENU_SESSION_COOKIE_NAME } from "@/lib/menu-session";
import {
  confirmMemberTopUpMockPayment,
  normalizeMemberTopUpToken
} from "@/lib/member-topup";
import { prisma } from "@/lib/prisma";
import { formatCurrency } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MemberTopUpConfirmPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function MemberTopUpConfirmPage({ searchParams }: MemberTopUpConfirmPageProps) {
  const params = await searchParams;
  const token = normalizeMemberTopUpToken(Array.isArray(params.token) ? params.token[0] : params.token);

  if (!token) {
    return <MemberTopUpResult status="error" title="QRIS Demo tidak valid" description="Token top up tidak valid." />;
  }

  try {
    const topUp = await prisma.topUpTransaction.findFirst({
      where: { providerReference: token },
      include: {
        outlet: { select: { id: true, slug: true, name: true } },
        member: { select: { id: true, name: true } }
      }
    });

    if (!topUp) {
      return <MemberTopUpResult status="error" title="QRIS Demo tidak valid" description="Top up saldo tidak ditemukan." />;
    }

    const cookieStore = await cookies();
    const access = await getMemberAccessByTokens({
      outletSlug: topUp.outlet.slug,
      menuSessionToken: cookieStore.get(MENU_SESSION_COOKIE_NAME)?.value,
      memberSessionToken: cookieStore.get(MEMBER_SESSION_COOKIE_NAME)?.value
    });

    if (!access.ok || access.member.id !== topUp.memberId || access.member.outletId !== topUp.outletId) {
      return (
        <MemberTopUpResult
          status="error"
          title="Masuk member diperlukan"
          description="Buka dashboard member dari perangkat yang sama untuk mengonfirmasi Top Up Saldo Member."
        />
      );
    }

    const result = await confirmMemberTopUpMockPayment({
      tokenInput: token,
      outletId: access.member.outletId,
      memberId: access.member.id
    });

    if (!result.ok) {
      return <MemberTopUpResult status="error" title={getErrorTitle(result.status)} description={result.message} />;
    }

    return (
      <MemberTopUpResult
        status="success"
        title="Top up berhasil"
        description="Saldo Member bertambah setelah QRIS Demo dikonfirmasi."
      >
        <div className="mt-5 grid gap-3 rounded-[24px] border border-border bg-secondary/65 p-4 text-left text-sm">
          <InfoRow label="Outlet" value={topUp.outlet.name} />
          <InfoRow label="Member" value={topUp.member.name} />
          <InfoRow label="Nominal" value={formatCurrency(topUp.amount)} />
          <InfoRow label="Saldo Member" value={formatCurrency(result.member?.balance ?? access.member.balance)} />
        </div>
      </MemberTopUpResult>
    );
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Member top up mock page failed:", error);
    }

    return (
      <MemberTopUpResult
        status="error"
        title="Konfirmasi top up gagal"
        description="Terjadi kesalahan saat membaca token. Coba ulangi dari dashboard member."
      />
    );
  }
}

function MemberTopUpResult({
  status,
  title,
  description,
  children
}: {
  status: "success" | "error";
  title: string;
  description: string;
  children?: ReactNode;
}) {
  const isSuccess = status === "success";
  const Icon = isSuccess ? CheckCircle2 : AlertTriangle;

  return (
    <main className="min-h-dvh bg-background px-4 py-8 text-foreground">
      <section className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-md items-center">
        <div className="w-full rounded-[32px] border border-border bg-card p-5 text-center shadow-panel sm:p-6">
          <div className="mx-auto flex size-16 items-center justify-center rounded-[24px] bg-primary/10 text-primary">
            <QrCode className="size-8" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-primary">QRIS Demo</p>
          <div
            className={`mx-auto mt-4 flex size-14 items-center justify-center rounded-2xl ${
              isSuccess ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
            }`}
          >
            <Icon className="size-7" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold leading-tight">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
          {children}
          <div className="mt-5 rounded-2xl border border-warning/25 bg-warning/10 p-3 text-left text-xs leading-5 text-amber-800 dark:text-amber-200">
            <span className="font-semibold">Catatan demo:</span> QRIS Demo ini bukan pembayaran production. Top up hanya menambah
            Saldo Member internal outlet setelah konfirmasi berhasil.
          </div>
          <div className="mt-5 grid gap-2">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-border bg-background px-4 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Clock3 className="size-4" />
              Kembali
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  );
}

function getErrorTitle(status: "INVALID" | "EXPIRED" | "FAILED") {
  if (status === "EXPIRED") return "Waktu pembayaran top up habis";
  if (status === "FAILED") return "Top up gagal";
  return "QRIS Demo tidak valid";
}
