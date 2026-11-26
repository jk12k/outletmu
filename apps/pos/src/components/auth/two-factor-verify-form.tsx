"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { KeyRound, ShieldCheck, TriangleAlert } from "lucide-react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { PremiumInput } from "@/components/ui/form";
import { AnimatedSection } from "@/components/ui/animated-section";

type VerifyMode = "totp" | "recovery";

type VerifyResponse = {
  error?: string;
  message?: string;
  recoveryCodeUsed?: boolean;
};

export function TwoFactorVerifyForm({ callbackUrl }: { callbackUrl: string }) {
  const [mode, setMode] = useState<VerifyMode>("totp");
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [recoveryWarning, setRecoveryWarning] = useState(false);

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading || recoveryWarning) return;

    const normalizedCode = code.replace(/\s+/g, "");
    if (mode === "totp" && !/^\d{6}$/.test(normalizedCode)) {
      setError("Masukkan kode 6 digit dari aplikasi authenticator.");
      return;
    }

    if (mode === "recovery" && recoveryCode.trim().length < 8) {
      setError("Masukkan recovery code yang valid.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          code: normalizedCode,
          recoveryCode
        })
      });
      const data = (await response.json().catch(() => ({}))) as VerifyResponse;

      if (response.status === 401) {
        window.location.href = `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;
        return;
      }

      if (response.status === 403) {
        window.location.href = `/login/2fa/setup?callbackUrl=${encodeURIComponent(callbackUrl)}`;
        return;
      }

      if (!response.ok) {
        setError(data.error ?? data.message ?? "Kode 2FA tidak valid.");
        return;
      }

      if (data.recoveryCodeUsed) {
        setRecoveryWarning(true);
        return;
      }

      window.location.href = callbackUrl;
    } catch {
      setError("Verifikasi 2FA gagal diproses.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="premium-page flex min-h-dvh items-center justify-center px-5 py-8 text-foreground">
      <AnimatedSection className="w-full max-w-md">
        <div className="premium-elevated rounded-[28px] p-6">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <ShieldCheck className="size-6" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Verifikasi login</p>
              <h1 className="mt-2 text-2xl font-semibold">Masukkan kode 2FA</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Masukkan kode 6 digit dari aplikasi authenticator.
              </p>
            </div>
          </div>

          {recoveryWarning ? (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm leading-6">
                <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-warning">
                  <TriangleAlert className="size-4" />
                  Recovery code dipakai
                </div>
                <p className="mt-2 text-muted-foreground">
                  Kode recovery ini sudah hangus. Setelah masuk, simpan recovery code yang tersisa dan minta reset 2FA jika stok kode habis.
                </p>
              </div>
              <Button className="w-full" size="lg" onClick={() => (window.location.href = callbackUrl)}>
                Lanjut ke dashboard
              </Button>
            </div>
          ) : (
            <form className="mt-6 space-y-5" onSubmit={verifyCode}>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary p-1">
                <button
                  type="button"
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    mode === "totp" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                  onClick={() => {
                    setMode("totp");
                    setError("");
                  }}
                >
                  Authenticator
                </button>
                <button
                  type="button"
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    mode === "recovery" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                  onClick={() => {
                    setMode("recovery");
                    setError("");
                  }}
                >
                  Recovery code
                </button>
              </div>

              {mode === "totp" ? (
                <label className="block space-y-2">
                  <span className="text-sm font-medium">Kode 6 digit</span>
                  <PremiumInput
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    aria-invalid={Boolean(error)}
                  />
                </label>
              ) : (
                <label className="block space-y-2">
                  <span className="text-sm font-medium">Recovery code</span>
                  <PremiumInput
                    value={recoveryCode}
                    onChange={(event) => setRecoveryCode(event.target.value)}
                    autoComplete="one-time-code"
                    placeholder="ABCD1234-EFGH5678"
                    aria-invalid={Boolean(error)}
                  />
                </label>
              )}

              {error ? (
                <p className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3 text-sm leading-6 text-destructive">
                  {error}
                </p>
              ) : null}

              <Button className="w-full" size="lg" type="submit" disabled={loading}>
                <KeyRound className="size-4" />
                {loading ? "Memverifikasi..." : "Verifikasi 2FA"}
              </Button>
            </form>
          )}

          <div className="mt-5 flex justify-center">
            <Link
              href="/login"
              className="text-sm font-semibold text-muted-foreground transition hover:text-foreground"
              onClick={(event) => {
                event.preventDefault();
                signOut({ callbackUrl: "/login" });
              }}
            >
              Keluar dan login dengan akun lain
            </Link>
          </div>
        </div>
      </AnimatedSection>
    </main>
  );
}
