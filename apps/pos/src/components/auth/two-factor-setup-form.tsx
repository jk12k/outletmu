"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, KeyRound, QrCode, ShieldCheck } from "lucide-react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { PremiumInput } from "@/components/ui/form";
import { AnimatedSection } from "@/components/ui/animated-section";

type SetupResponse = {
  error?: string;
  message?: string;
  qrDataUrl?: string;
  otpauthUrl?: string;
  recoveryCodes?: string[];
};

export function TwoFactorSetupForm({ callbackUrl }: { callbackUrl: string }) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loadingQr, setLoadingQr] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  useEffect(() => {
    let ignore = false;

    async function startSetup() {
      setLoadingQr(true);
      setError("");

      try {
        const response = await fetch("/api/account/2fa/setup/start", { method: "POST" });
        const data = (await response.json().catch(() => ({}))) as SetupResponse;

        if (ignore) return;

        if (response.status === 401) {
          window.location.href = `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;
          return;
        }

        if (response.status === 409) {
          window.location.href = `/login/2fa?callbackUrl=${encodeURIComponent(callbackUrl)}`;
          return;
        }

        if (!response.ok || !data.qrDataUrl) {
          setError(data.error ?? data.message ?? "Gagal menyiapkan QR 2FA.");
          return;
        }

        setQrDataUrl(data.qrDataUrl);
      } catch {
        if (!ignore) setError("Gagal menghubungi server 2FA.");
      } finally {
        if (!ignore) setLoadingQr(false);
      }
    }

    startSetup();

    return () => {
      ignore = true;
    };
  }, [callbackUrl]);

  const confirmSetup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (confirming || recoveryCodes.length) return;

    const normalizedCode = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(normalizedCode)) {
      setError("Masukkan kode 6 digit dari aplikasi authenticator.");
      return;
    }

    setConfirming(true);
    setError("");

    try {
      const response = await fetch("/api/account/2fa/setup/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalizedCode })
      });
      const data = (await response.json().catch(() => ({}))) as SetupResponse;

      if (response.status === 401) {
        window.location.href = `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;
        return;
      }

      if (!response.ok || !Array.isArray(data.recoveryCodes)) {
        setError(data.error ?? data.message ?? "Kode 2FA tidak valid.");
        return;
      }

      setRecoveryCodes(data.recoveryCodes);
    } catch {
      setError("Setup 2FA gagal diproses.");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <main className="premium-page flex min-h-dvh items-center justify-center px-5 py-8 text-foreground">
      <AnimatedSection className="w-full max-w-lg">
        <div className="premium-elevated rounded-[28px] p-6">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <ShieldCheck className="size-6" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Wajib untuk akun</p>
              <h1 className="mt-2 text-2xl font-semibold">Setup 2FA</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Scan QR ini dengan Google Authenticator atau aplikasi authenticator lain.
              </p>
            </div>
          </div>

          {recoveryCodes.length ? (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-success/20 bg-success/10 p-4 text-sm leading-6">
                <div className="flex items-center gap-2 font-semibold text-success">
                  <CheckCircle2 className="size-4" />
                  2FA aktif
                </div>
                <p className="mt-2 text-muted-foreground">
                  Simpan recovery codes ini sekarang. Kode hanya ditampilkan sekali dan masing-masing hanya bisa dipakai satu kali.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {recoveryCodes.map((recoveryCode) => (
                  <code key={recoveryCode} className="rounded-xl border border-border bg-background px-3 py-2 text-center text-sm font-semibold">
                    {recoveryCode}
                  </code>
                ))}
              </div>
              <Button className="w-full" size="lg" onClick={() => (window.location.href = callbackUrl)}>
                Lanjut ke dashboard
              </Button>
            </div>
          ) : (
            <form className="mt-6 space-y-5" onSubmit={confirmSetup}>
              <div className="flex min-h-64 items-center justify-center rounded-3xl border border-border bg-background/70 p-4">
                {loadingQr ? (
                  <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
                    <QrCode className="size-8 animate-pulse" />
                    Menyiapkan QR 2FA...
                  </div>
                ) : qrDataUrl ? (
                  <Image
                    src={qrDataUrl}
                    alt="QR setup 2FA"
                    width={224}
                    height={224}
                    unoptimized
                    className="size-56 rounded-2xl bg-white p-2"
                  />
                ) : (
                  <div className="text-center text-sm text-muted-foreground">QR belum tersedia.</div>
                )}
              </div>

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

              {error ? (
                <p className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3 text-sm leading-6 text-destructive">
                  {error}
                </p>
              ) : null}

              <Button className="w-full" size="lg" type="submit" disabled={confirming || loadingQr || !qrDataUrl}>
                <KeyRound className="size-4" />
                {confirming ? "Memverifikasi..." : "Aktifkan 2FA"}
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
              Keluar dan login nanti
            </Link>
          </div>
        </div>
      </AnimatedSection>
    </main>
  );
}
