"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Chrome, Eye, EyeOff, LockKeyhole, ShieldCheck, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PremiumInput } from "@/components/ui/form";
import { AnimatedSection } from "@/components/ui/animated-section";
import { HumanVerificationPanel } from "@/components/security/human-verification";
import { getSafeInternalPath } from "@/lib/safe-callback";
import { getTwoFactorLoginPath } from "@/lib/two-factor-status";

const roleHome: Record<string, string> = {
  ADMIN: "/dashboard",
  OWNER: "/dashboard",
  MANAGER: "/dashboard",
  CASHIER: "/kasir",
  KITCHEN: "/kitchen",
  STAFF: "/dashboard"
};

const highlights = [
  { title: "Akses aman", icon: ShieldCheck },
  { title: "Verifikasi tambahan", icon: LockKeyhole },
  { title: "Akun terdaftar", icon: Store }
];
const defaultMenuUrl = "/";

export function LoginForm() {
  const searchParams = useSearchParams();
  const rawCallbackUrl = searchParams.get("callbackUrl");
  const expired = searchParams.get("expired") === "1";
  const authError = searchParams.get("error");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(getLoginErrorMessage(authError, expired));
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [humanVerified, setHumanVerified] = useState(false);

  const callbackUrl = getSafeInternalPath(rawCallbackUrl, "/dashboard");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading || googleLoading) return;
    if (!humanVerified) {
      setError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password.trim()) {
      setError("Email dan password wajib diisi.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email: trimmedEmail,
        password,
        redirect: false,
        callbackUrl
      });

      if (!result || result.error || !result.ok) {
        setError(
          result?.error === "Terlalu banyak percobaan login. Akun terkunci sementara. Coba lagi nanti."
            ? result.error
            : "Email atau password salah."
        );
        return;
      }

      const session = (await fetch("/api/auth/session", { cache: "no-store" })
        .then((response) => response.json())
        .catch(() => null)) as {
        twoFactorRequired?: boolean;
        twoFactorEnabled?: boolean;
        twoFactorVerified?: boolean;
        user?: { role?: string };
      } | null;

      if (!session?.user?.role) {
        setError("Login belum berhasil. Silakan coba lagi.");
        return;
      }

      const defaultTarget = roleHome[session.user.role] ?? "/dashboard";
      const target = getSafeInternalPath(rawCallbackUrl, defaultTarget);
      window.location.href = getTwoFactorLoginPath(session, target) ?? target;
    } catch {
      setError("Login gagal diproses. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (loading || googleLoading) return;
    if (!humanVerified) {
      setError("Selesaikan verifikasi keamanan terlebih dahulu.");
      return;
    }

    setError("");
    setGoogleLoading(true);

    try {
      await signIn("google", { callbackUrl });
    } catch {
      setError("Login Google gagal diproses. Silakan coba lagi.");
      setGoogleLoading(false);
    }
  };

  return (
    <main className="premium-page grid min-h-dvh text-foreground lg:grid-cols-[0.9fr_1.1fr]">
      <section className="hidden p-5 lg:flex">
        <AnimatedSection className="premium-surface flex min-h-[calc(100dvh-2.5rem)] w-full flex-col justify-between rounded-[28px] p-8">
          <Link data-animate-item href={defaultMenuUrl} className="flex w-fit items-center gap-3">
            <span className="flex flex-col gap-1">
              <Image
                src="/branding/outletmu-full-light.png"
                alt="Outletmu"
                width={1945}
                height={395}
                priority
                sizes="180px"
                className="h-9 w-auto object-contain"
              />
              <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Akses akun</span>
            </span>
          </Link>

          <div data-animate-item className="max-w-lg">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background/72 px-3 py-1 text-xs font-semibold text-muted-foreground">
              <ShieldCheck className="size-3.5 text-primary" />
              Akses aman
            </span>
            <h1 className="mt-5 text-4xl font-semibold leading-tight">Outletmu POS</h1>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              Kelola kasir, order, dapur, stok, laporan, dan staff dari satu workspace internal.
            </p>
          </div>

          <div data-animate-item className="grid gap-3">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="premium-press flex items-center gap-3 rounded-2xl border border-border bg-background/64 p-3 hover:-translate-y-0.5 hover:border-primary/25">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10">
                    <Icon className="size-4 text-primary" />
                  </span>
                  <span className="text-sm font-semibold">{item.title}</span>
                </div>
              );
            })}
          </div>
        </AnimatedSection>
      </section>

      <section className="flex min-h-dvh items-center justify-center px-5 py-8">
        <AnimatedSection className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-between gap-3">
            <Link href={defaultMenuUrl} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-foreground">
              <ArrowLeft className="size-4" />
              Lihat menu pelanggan
            </Link>
          </div>

          <form data-animate-item onSubmit={handleSubmit} className="premium-elevated rounded-[28px] p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <LockKeyhole className="size-5" />
                </div>
                <h1 className="mt-5 text-2xl font-semibold">Masuk akun</h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Masuk untuk melanjutkan.</p>
              </div>
            </div>

            <Button
              className="mt-6 w-full rounded-2xl shadow-sm"
              size="lg"
              type="button"
              variant="outline"
              disabled={loading || googleLoading || !humanVerified}
              onClick={handleGoogleSignIn}
            >
              <Chrome className="size-4" />
              {googleLoading ? "Mengarahkan ke Google..." : "Masuk dengan Google"}
            </Button>

            <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span>atau</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <div className="mt-6 space-y-4">
              <label className="block space-y-2">
                <span className="text-sm font-medium">Email</span>
                <PremiumInput
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  type="email"
                  autoComplete="email"
                  required
                  aria-invalid={Boolean(error)}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Password</span>
                <div className="relative">
                  <PremiumInput
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className="pr-12"
                    required
                    aria-invalid={Boolean(error)}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                    className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </label>
            </div>

            <HumanVerificationPanel
              action="login"
              compact
              className="mt-5"
              title="Verifikasi login"
              description="Cukup sekali untuk sesi ini, lalu login bisa dilanjutkan."
              onVerified={() => setHumanVerified(true)}
            />

            {error ? (
              <p className="mt-4 rounded-2xl border border-destructive/20 bg-destructive/10 p-3 text-sm leading-6 text-destructive">
                {error}
              </p>
            ) : null}

            <Button className="mt-5 w-full rounded-2xl shadow-sm" size="lg" type="submit" disabled={loading || googleLoading || !humanVerified}>
              {loading ? "Memproses..." : "Login"}
            </Button>

            <div className="mt-5 rounded-2xl bg-secondary p-3 text-center text-xs leading-5 text-muted-foreground">
              Butuh akses? Hubungi pengelola akun.
            </div>
          </form>
        </AnimatedSection>
      </section>
    </main>
  );
}

function getLoginErrorMessage(error: string | null, expired: boolean) {
  if (expired) return "Sesi login berakhir. Silakan login ulang.";

  switch (error) {
    case "GoogleAccountNotRegistered":
      return "Akun Google ini belum terdaftar.";
    case "GoogleEmailNotVerified":
      return "Email Google belum terverifikasi.";
    case "GoogleAccountInactive":
      return "Akun tidak aktif. Hubungi pengelola akun.";
    case "GoogleNoEmail":
      return "Akun Google tidak mengirimkan email. Gunakan akun Google lain.";
    case "AccessDenied":
      return "Login Google ditolak. Pastikan akun sudah terdaftar.";
    default:
      return "";
  }
}
