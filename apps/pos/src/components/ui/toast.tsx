"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ToastType = "success" | "error";

type Toast = {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
};

type ToastContextValue = {
  toast: (toast: Omit<Toast, "id">) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const value = useMemo<ToastContextValue>(() => {
    const addToast = (toast: Omit<Toast, "id">) => {
      const id = crypto.randomUUID();
      setToasts((current) => [...current, { ...toast, id }].slice(-4));
      window.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== id));
      }, 4200);
    };

    return {
      toast: addToast,
      success: (title, description) => addToast({ type: "success", title, description }),
      error: (title, description) => addToast({ type: "error", title, description })
    };
  }, []);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed inset-x-3 top-3 z-[80] flex max-w-sm flex-col gap-3 sm:left-auto sm:right-5 sm:top-5 sm:w-[calc(100%-2rem)]">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              "flex items-start gap-3 rounded-2xl border bg-popover/96 p-3 text-sm shadow-panel backdrop-blur-xl dark:border-white/10 sm:p-4",
              toast.type === "success" ? "border-success/25" : "border-destructive/25"
            )}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
            ) : (
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{toast.title}</p>
              {toast.description ? (
                <p className="mt-1 leading-5 text-muted-foreground">{toast.description}</p>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="iconSm"
              aria-label="Tutup notifikasi"
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
            >
              <X className="size-4" />
            </Button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return value;
}
