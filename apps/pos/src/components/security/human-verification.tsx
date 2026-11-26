"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type HumanVerificationPanelProps = {
  action: string;
  title?: string;
  description?: string;
  className?: string;
  compact?: boolean;
  onVerified?: () => void;
};

type HumanVerificationGateProps = {
  action: string;
  title: string;
  description: string;
  children: ReactNode;
};

type VerificationState = "checking" | "ready" | "verifying" | "verified" | "error" | "setup";

type TurnstileApi = {
  ready: (callback: () => void) => void;
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action?: string;
      theme?: "auto" | "light" | "dark";
      size?: "normal" | "compact" | "flexible";
      callback?: (token: string) => void;
      "error-callback"?: () => void;
      "expired-callback"?: () => void;
    }
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    __tokomuTurnstileScript?: Promise<void>;
  }
}

export function HumanVerificationPanel({
  action,
  title = "Verifikasi keamanan",
  description = "Verifikasi singkat ini membantu mencegah bot tanpa mengganggu sesi dashboard.",
  className,
  compact = false,
  onVerified
}: HumanVerificationPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [state, setState] = useState<VerificationState>("checking");
  const [message, setMessage] = useState("Memeriksa status verifikasi...");
  const [siteKey, setSiteKey] = useState("");

  useEffect(() => {
    let active = true;

    fetch("/api/human-verification/status", { cache: "no-store" })
      .then((response) => response.json() as Promise<{ enabled?: boolean; verified?: boolean; siteKey?: string }>)
      .then((data) => {
        if (!active) return;
        if (data.verified || data.enabled === false) {
          setState("verified");
          setMessage("Perangkat sudah terverifikasi.");
          return;
        }
        if (!data.siteKey) {
          setState("verified");
          setMessage("Perangkat sudah terverifikasi.");
          return;
        }
        setSiteKey(data.siteKey);
        setState("ready");
        setMessage("Selesaikan verifikasi untuk melanjutkan.");
      })
      .catch(() => {
        if (!active) return;
        setState("error");
        setMessage("Status verifikasi belum bisa dibaca. Coba refresh verifikasi.");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (state === "verified") onVerified?.();
  }, [onVerified, state]);

  const handleToken = useCallback(async (token: string) => {
    setState("verifying");
    setMessage("Memvalidasi verifikasi...");

    try {
      const response = await fetch("/api/human-verification/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action })
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };

      if (!response.ok) {
        setState("error");
        setMessage(data.message ?? data.error ?? "Verifikasi gagal. Silakan coba lagi.");
        if (widgetIdRef.current) window.turnstile?.reset(widgetIdRef.current);
        return;
      }

      setState("verified");
      setMessage("Perangkat sudah terverifikasi.");
    } catch {
      setState("error");
      setMessage("Verifikasi belum bisa diproses. Coba lagi nanti.");
      if (widgetIdRef.current) window.turnstile?.reset(widgetIdRef.current);
    }
  }, [action]);

  useEffect(() => {
    if (state !== "ready" || !containerRef.current || widgetIdRef.current || !siteKey) return;
    let cancelled = false;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !window.turnstile || !containerRef.current || widgetIdRef.current) return;
        window.turnstile.ready(() => {
          if (cancelled || !window.turnstile || !containerRef.current || widgetIdRef.current) return;
          widgetIdRef.current = window.turnstile.render(containerRef.current, {
            sitekey: siteKey,
            action,
            theme: "auto",
            size: compact ? "compact" : "flexible",
            callback: handleToken,
            "error-callback": () => {
              setState("error");
              setMessage("Verifikasi gagal dimuat. Coba ulangi.");
            },
            "expired-callback": () => {
              setState("ready");
              setMessage("Verifikasi kedaluwarsa. Silakan ulangi.");
              if (widgetIdRef.current) window.turnstile?.reset(widgetIdRef.current);
            }
          });
        });
      })
      .catch(() => {
        setState("error");
        setMessage("Script verifikasi belum bisa dimuat. Periksa koneksi lalu coba lagi.");
      });

    return () => {
      cancelled = true;
    };
  }, [action, compact, handleToken, siteKey, state]);

  useEffect(() => {
    return () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, []);

  function retry() {
    if (state === "setup") return;
    setState(siteKey ? "ready" : "verified");
    setMessage(siteKey ? "Selesaikan verifikasi untuk melanjutkan." : "Perangkat sudah terverifikasi.");
    if (widgetIdRef.current) window.turnstile?.reset(widgetIdRef.current);
  }

  if (state === "verified") {
    return compact ? (
      <div className={cn("inline-flex min-h-10 items-center gap-2 rounded-2xl border border-success/20 bg-success/10 px-3 text-sm font-semibold text-success", className)}>
        <ShieldCheck className="size-4" />
        Terverifikasi
      </div>
    ) : null;
  }

  return (
    <section className={cn("rounded-[24px] border border-border bg-card/92 p-4 shadow-soft dark:border-white/10", className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <ShieldCheck className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="mt-4 min-h-[68px] rounded-2xl border border-border/70 bg-background/72 p-2 dark:border-white/10">
        {state === "checking" || state === "verifying" ? (
          <div className="flex min-h-[52px] items-center justify-center text-center text-sm font-semibold text-muted-foreground">
            {message}
          </div>
        ) : state === "setup" ? (
          <div className="rounded-xl bg-warning/10 px-3 py-2 text-sm leading-6 text-muted-foreground">
            {message}
          </div>
        ) : (
          <div ref={containerRef} className="min-h-[52px] w-full" />
        )}
      </div>
      {state === "error" ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6 text-destructive">{message}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            <RefreshCcw className="size-4" />
            Ulangi
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">{message}</p>
      )}
    </section>
  );
}

export function HumanVerificationGate({
  action,
  title,
  description,
  children
}: HumanVerificationGateProps) {
  const [verified, setVerified] = useState(false);

  if (verified) return <>{children}</>;

  return (
    <main className="min-h-dvh bg-background px-5 py-8 text-foreground">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-md flex-col justify-center">
        <HumanVerificationPanel
          action={action}
          title={title}
          description={description}
          onVerified={() => setVerified(true)}
        />
      </div>
    </main>
  );
}

function loadTurnstileScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("Window unavailable"));
  if (window.turnstile) return Promise.resolve();
  if (window.__tokomuTurnstileScript) return window.__tokomuTurnstileScript;

  window.__tokomuTurnstileScript = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById("tokomu-turnstile-script") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Turnstile script failed")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = "tokomu-turnstile-script";
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Turnstile script failed"));
    document.head.appendChild(script);
  });

  return window.__tokomuTurnstileScript;
}
