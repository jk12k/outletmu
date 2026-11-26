import Link from "next/link";
import { PaymentStatus, TransactionStatus } from "@prisma/client";
import { AlertTriangle, ArrowLeft, QrCode, UserRound } from "lucide-react";
import { cookies } from "next/headers";
import { MemberDashboard } from "@/components/menu/member-dashboard";
import { HumanVerificationGate } from "@/components/security/human-verification";
import { getMemberAccessByTokens, serializeMemberBalanceLedger, serializeMemberProfile } from "@/lib/member-access";
import { isTurnstileConfigured } from "@/lib/human-verification";
import { MEMBER_SESSION_COOKIE_NAME } from "@/lib/member-session";
import { serializeMemberTopUpTransaction } from "@/lib/member-topup";
import { MENU_SESSION_COOKIE_NAME, MENU_SESSION_EXPIRED_CODE } from "@/lib/menu-session";
import { prisma } from "@/lib/prisma";
import { serializeTransaction } from "@/lib/serializers";

type MemberDashboardPageProps = {
  params: Promise<{ outletSlug: string }>;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const transactionInclude = {
  order: {
    include: {
      table: true,
      items: {
        orderBy: { createdAt: "asc" as const },
        include: { modifiers: true }
      }
    }
  }
};

export default async function MemberDashboardPage({ params }: MemberDashboardPageProps) {
  const { outletSlug } = await params;
  const cookieStore = await cookies();
  const menuSessionToken = cookieStore.get(MENU_SESSION_COOKIE_NAME)?.value;
  const memberSessionToken = cookieStore.get(MEMBER_SESSION_COOKIE_NAME)?.value;

  const access = await getMemberAccessByTokens({
    outletSlug,
    menuSessionToken,
    memberSessionToken
  });

  if (!access.ok) {
    if (access.reason === "menu") {
      return (
        <MemberGateMessage
          title={access.code === MENU_SESSION_EXPIRED_CODE ? "Sesi menu sudah habis" : "Sesi menu tidak valid"}
          description={access.message}
          actionHref="/"
          actionLabel="Instruksi scan QR"
          icon="qr"
        />
      );
    }

    return (
      <MemberGateMessage
        title="Masuk member diperlukan"
        description="Buka menu dari QR meja, lalu masuk member memakai OTP email yang terdaftar."
        actionHref={`/menu/${encodeURIComponent(outletSlug)}`}
        actionLabel="Kembali ke menu"
        icon="member"
      />
    );
  }

  const [transactions, ledger, topUps] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        outletId: access.member.outletId,
        status: TransactionStatus.SUCCESS,
        order: {
          paymentStatus: PaymentStatus.PAID,
          customerMemberId: access.member.id
        }
      },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 50,
      include: transactionInclude
    }),
    prisma.customerMemberBalanceLedger.findMany({
      where: {
        outletId: access.member.outletId,
        memberId: access.member.id
      },
      orderBy: { createdAt: "desc" },
      take: 100
    }),
    prisma.topUpTransaction.findMany({
      where: {
        outletId: access.member.outletId,
        memberId: access.member.id
      },
      orderBy: { createdAt: "desc" },
      take: 20
    })
  ]);

  const cashiers = await prisma.user.findMany({
    where: {
      id: {
        in: transactions.map((transaction) => transaction.cashierId).filter(Boolean) as string[]
      }
    },
    select: { id: true, name: true, email: true }
  });
  const cashierById = new Map(cashiers.map((cashier) => [cashier.id, cashier]));
  const dashboard = (
    <MemberDashboard
      outlet={{
        id: access.outlet.id,
        slug: access.outlet.slug,
        name: access.outlet.name
      }}
      table={{
        number: access.table?.number ?? "",
        name: access.table?.name ?? "Meja"
      }}
      member={serializeMemberProfile(access.member)}
      transactions={transactions.map((transaction) =>
        serializeTransaction(transaction, transaction.cashierId ? cashierById.get(transaction.cashierId) : null)
      )}
      ledger={ledger.map(serializeMemberBalanceLedger)}
      topUps={topUps.map(serializeMemberTopUpTransaction)}
      menuSessionExpiresAt={access.menuSession.expiresAt.toISOString()}
    />
  );

  if (!isTurnstileConfigured()) {
    return dashboard;
  }

  return (
    <HumanVerificationGate
      action="member_dashboard"
      title="Verifikasi member"
      description="Verifikasi singkat ini menjaga dashboard member dan top up saldo dari request otomatis."
    >
      {dashboard}
    </HumanVerificationGate>
  );
}

function MemberGateMessage({
  title,
  description,
  actionHref,
  actionLabel,
  icon
}: {
  title: string;
  description: string;
  actionHref: string;
  actionLabel: string;
  icon: "qr" | "member";
}) {
  const Icon = icon === "qr" ? QrCode : UserRound;

  return (
    <main className="min-h-dvh bg-background px-5 py-8 text-foreground">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-md flex-col justify-center">
        <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-soft">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="size-7" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
          <div className="mt-6 grid gap-2">
            <Link
              href={actionHref}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {icon === "qr" ? <QrCode className="size-4" /> : <ArrowLeft className="size-4" />}
              {actionLabel}
            </Link>
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-border bg-background px-4 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <AlertTriangle className="size-4" />
              Bantuan scan QR
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
