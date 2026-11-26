import Link from "next/link";
import { ShieldAlert } from "lucide-react";

type ForbiddenPageProps = {
  searchParams: Promise<{ home?: string | string[] }>;
};

export default async function ForbiddenPage({ searchParams }: ForbiddenPageProps) {
  const params = await searchParams;
  const home = Array.isArray(params.home) ? params.home[0] : params.home;
  const safeHome = home && home.startsWith("/") && !home.startsWith("//") ? home : "/dashboard";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 text-foreground">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-center shadow-panel">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <ShieldAlert className="size-7" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold">Akses ditolak</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Akun ini tidak punya izin untuk membuka halaman tersebut. Gunakan akun dengan role yang sesuai.
        </p>
        <div className="mt-5 grid gap-2">
          <Link
            href={safeHome}
            className="inline-flex min-h-11 items-center justify-center rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            Kembali ke halaman utama
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-2xl border border-border bg-background px-4 text-sm font-semibold transition hover:bg-secondary"
          >
            Login akun lain
          </Link>
        </div>
      </section>
    </main>
  );
}
