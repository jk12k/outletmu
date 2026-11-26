"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ConfirmVariant = "default" | "warning" | "danger" | "success";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
  requireCheckbox?: boolean;
  checkboxLabel?: string;
  requireTypedText?: boolean;
  typedTextExpected?: string;
};

const variantStyles: Record<
  ConfirmVariant,
  {
    iconWrap: string;
    icon: typeof ShieldCheck;
    confirm: string;
    panel: string;
  }
> = {
  default: {
    iconWrap: "border-primary/20 bg-primary/10 text-primary",
    icon: ShieldCheck,
    confirm: "bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-primary/30",
    panel: "border-primary/12 bg-primary/5"
  },
  warning: {
    iconWrap: "border-warning/25 bg-warning/15 text-amber-700 dark:text-amber-300",
    icon: CircleAlert,
    confirm: "bg-warning text-amber-950 hover:bg-warning/90 focus-visible:ring-warning/40",
    panel: "border-warning/20 bg-warning/10"
  },
  danger: {
    iconWrap: "border-destructive/25 bg-destructive/10 text-destructive",
    icon: AlertTriangle,
    confirm: "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/30",
    panel: "border-destructive/20 bg-destructive/10"
  },
  success: {
    iconWrap: "border-success/25 bg-success/10 text-success",
    icon: CheckCircle2,
    confirm: "bg-success text-white hover:bg-success/90 focus-visible:ring-success/30 dark:text-background",
    panel: "border-success/20 bg-success/10"
  }
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Batal",
  variant = "default",
  isLoading = false,
  onConfirm,
  onCancel,
  children,
  requireCheckbox = false,
  checkboxLabel,
  requireTypedText = false,
  typedTextExpected = ""
}: ConfirmDialogProps) {
  const checkboxId = useId();
  const typedTextId = useId();
  const [checked, setChecked] = useState(false);
  const [typedText, setTypedText] = useState("");
  const styles = variantStyles[variant];
  const Icon = styles.icon;

  useEffect(() => {
    if (!open) {
      setChecked(false);
      setTypedText("");
    }
  }, [open]);

  const typedExpected = typedTextExpected.trim();
  const typedValid = !requireTypedText || typedText.trim() === typedExpected;
  const checkboxValid = !requireCheckbox || checked;
  const canConfirm = !isLoading && checkboxValid && typedValid;

  const typedHint = useMemo(() => {
    if (!requireTypedText) return "";
    return typedExpected ? `Ketik ${typedExpected} untuk melanjutkan.` : "Ketik teks konfirmasi untuk melanjutkan.";
  }, [requireTypedText, typedExpected]);

  if (!open) return null;

  return (
    <div className="premium-dim fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center">
      <section
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-border bg-popover text-popover-foreground shadow-panel dark:border-white/10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border bg-popover/96 p-5 backdrop-blur-xl">
          <div className="flex min-w-0 gap-3">
            <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl border", styles.iconWrap)}>
              <Icon className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 id="confirm-dialog-title" className="text-lg font-semibold leading-6">
                {title}
              </h2>
              <p id="confirm-dialog-description" className="mt-1 text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="iconSm"
            className="shrink-0"
            aria-label="Tutup dialog"
            disabled={isLoading}
            onClick={onCancel}
          >
            <X className="size-4" />
          </Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {children ? <div className={cn("rounded-2xl border p-4", styles.panel)}>{children}</div> : null}

          {(requireCheckbox || requireTypedText) ? (
            <div className="mt-4 space-y-3">
              {requireCheckbox ? (
                <label
                  htmlFor={checkboxId}
                  className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-card/72 p-3 text-sm leading-6"
                >
                  <input
                    id={checkboxId}
                    type="checkbox"
                    className="mt-1 size-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    checked={checked}
                    disabled={isLoading}
                    onChange={(event) => setChecked(event.target.checked)}
                  />
                  <span>{checkboxLabel ?? "Saya sudah memeriksa detail dan ingin melanjutkan."}</span>
                </label>
              ) : null}

              {requireTypedText ? (
                <label className="block space-y-2" htmlFor={typedTextId}>
                  <span className="text-sm font-medium">{typedHint}</span>
                  <input
                    id={typedTextId}
                    value={typedText}
                    disabled={isLoading}
                    onChange={(event) => setTypedText(event.target.value)}
                    className="premium-field h-11 w-full rounded-2xl border px-3 text-base font-semibold outline-none"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
              ) : null}
            </div>
          ) : null}
        </div>

        <footer className="grid shrink-0 gap-2 border-t border-border bg-popover/96 p-4 sm:grid-cols-2">
          <Button variant="outline" disabled={isLoading} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button className={cn("focus-visible:ring-2", styles.confirm)} disabled={!canConfirm} onClick={onConfirm}>
            {isLoading ? "Memproses..." : confirmLabel}
          </Button>
        </footer>
      </section>
    </div>
  );
}
