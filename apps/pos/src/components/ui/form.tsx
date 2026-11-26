"use client";

import * as React from "react";
import { Check, ChevronDown, Minus, Plus, Search } from "lucide-react";
import { CollapsibleMotion } from "@/components/ui/collapsible-motion";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
};

export function FormField({
  label,
  helper,
  error,
  children,
  className
}: {
  label: string;
  helper?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("block space-y-2", className)}>
      <span className="text-sm font-semibold text-foreground">{label}</span>
      {children}
      {error ? (
        <span className="block rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </span>
      ) : helper ? (
        <span className="block text-xs leading-5 text-muted-foreground">{helper}</span>
      ) : null}
    </div>
  );
}

export function PremiumInput({ className, ...props }: InputProps) {
  return <Input className={cn("min-h-11", className)} {...props} />;
}

export const PremiumTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "premium-field min-h-28 w-full resize-y rounded-2xl border px-4 py-3 text-sm",
      "placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));

PremiumTextarea.displayName = "PremiumTextarea";

export function SearchInput({
  className,
  iconClassName,
  inputClassName,
  ...props
}: InputProps & { iconClassName?: string; inputClassName?: string }) {
  return (
    <label className={cn("relative block", className)}>
      <Search className={cn("pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground", iconClassName)} />
      <Input className={cn("h-12 pl-11", inputClassName)} {...props} />
    </label>
  );
}

export function PremiumSelect({
  value,
  options,
  onChange,
  placeholder = "Pilih opsi",
  className
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        className="premium-field flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border px-4 text-left text-sm font-semibold outline-none"
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        aria-expanded={open}
      >
        <span className={selected ? "text-foreground" : "text-muted-foreground"}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition duration-200", open ? "rotate-180" : "")} />
      </button>
      <CollapsibleMotion open={open} duration={0.22} className="absolute left-0 right-0 z-30 mt-2">
        <div className="max-h-72 overflow-auto rounded-2xl border border-border bg-popover p-1 text-sm shadow-panel">
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                className={cn(
                  "premium-press flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition",
                  isSelected ? "bg-primary/10 text-primary" : "text-foreground hover:-translate-y-0.5 hover:bg-secondary"
                )}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <span>
                  <span className="block font-semibold">{option.label}</span>
                  {option.description ? (
                    <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{option.description}</span>
                  ) : null}
                </span>
                {isSelected ? <Check className="size-4 shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      </CollapsibleMotion>
    </div>
  );
}

export function SegmentedChoice({
  value,
  options,
  onChange,
  className
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex max-w-full flex-wrap gap-2", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={cn(
              "premium-press min-h-10 rounded-2xl border px-3 text-xs font-semibold transition sm:min-h-11 sm:text-sm",
              active
                ? "-translate-y-0.5 border-primary bg-primary/10 text-primary shadow-soft ring-1 ring-primary/20"
                : "border-border bg-background/72 text-muted-foreground hover:-translate-y-0.5 hover:border-primary/25 hover:bg-secondary hover:text-foreground"
            )}
            onClick={() => onChange(option.value)}
            aria-pressed={active}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function NumberStepper({
  value,
  onChange,
  min = 0,
  max = 999,
  label,
  valueLabel = String,
  className
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  valueLabel?: (value: number) => string;
  className?: string;
}) {
  const safeValue = clamp(value, min, max);
  return (
    <div className={cn("space-y-2", className)}>
      <span className="block text-sm font-semibold text-foreground">{label}</span>
      <div className="grid h-12 grid-cols-[52px_1fr_52px] overflow-hidden rounded-2xl border border-input bg-background/72 shadow-sm">
        <button
          type="button"
          className="premium-press flex items-center justify-center text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          disabled={safeValue <= min}
          onClick={() => onChange(clamp(safeValue - 1, min, max))}
          aria-label={`Kurangi ${label}`}
        >
          <Minus className="size-4" />
        </button>
        <div className="flex items-center justify-center border-x border-border">
          <span key={safeValue} className="rounded-full bg-card px-4 py-1.5 text-base font-semibold leading-none tabular-nums shadow-sm">
            {valueLabel(safeValue)}
          </span>
        </div>
        <button
          type="button"
          className="premium-press flex items-center justify-center text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          disabled={safeValue >= max}
          onClick={() => onChange(clamp(safeValue + 1, min, max))}
          aria-label={`Tambah ${label}`}
        >
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function ToggleSwitch({
  label,
  checked,
  onChange
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="premium-press flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-border bg-background/72 px-3 text-left text-sm transition hover:border-primary/25 hover:bg-secondary"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
    >
      <span className="font-semibold">{label}</span>
      <span className={cn("relative h-6 w-11 rounded-full transition", checked ? "bg-primary" : "bg-muted-foreground/28")}>
        <span
          className={cn(
            "absolute top-1 size-4 rounded-full bg-card shadow-sm transition",
            checked ? "left-6" : "left-1"
          )}
        />
      </span>
    </button>
  );
}

export function FormFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 -mx-4 -mb-4 border-t border-border bg-popover/96 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur-xl sm:-mx-5 sm:-mb-5 sm:p-5",
        className
      )}
    >
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{children}</div>
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  const numericValue = Math.floor(Number(value));
  if (!Number.isFinite(numericValue)) return min;
  return Math.min(max, Math.max(min, numericValue));
}
