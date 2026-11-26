"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PremiumInput } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { storeReauthSession } from "@/lib/reauth-client";

type ReauthDialogProps = {
  open: boolean;
  title?: string;
  description?: string;
  onCancel: () => void;
  onVerified: () => void;
  cancelLabel?: string;
};

type ReauthResponse = {
  ok?: boolean;
  message?: string;
  error?: string;
  reauthToken?: string;
  reauthUntil?: string;
};

export function ReauthDialog({
  open,
  title = "Verifikasi ulang",
  description = "Masukkan password akun Anda untuk melanjutkan action sensitif.",
  onCancel,
  onVerified,
  cancelLabel = "Batal"
}: ReauthDialogProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/reauth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = (await response.json().catch(() => ({}))) as ReauthResponse;

      if (!response.ok || !data.reauthToken || !data.reauthUntil) {
        setError(data.message ?? data.error ?? "Password tidak valid.");
        return;
      }

      storeReauthSession(data.reauthToken, data.reauthUntil);
      setPassword("");
      onVerified();
    } catch {
      setError("Verifikasi ulang gagal. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} title={title} description={description} onClose={onCancel}>
      <form className="space-y-4 p-4 sm:p-5" onSubmit={submit}>
        <div className="rounded-2xl border border-primary/15 bg-primary/10 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
            <p className="text-sm leading-6 text-muted-foreground">
              Sesi verifikasi berlaku 10 menit di perangkat ini. Jangan tinggalkan dashboard dalam keadaan terbuka.
            </p>
          </div>
        </div>
        <label className="block space-y-2">
          <span className="text-sm font-semibold">Password</span>
          <PremiumInput
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError("");
            }}
            autoComplete="current-password"
            autoFocus
          />
        </label>
        {error ? (
          <p className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button type="submit" disabled={loading || password.length < 1}>
            {loading ? "Memeriksa..." : "Verifikasi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
