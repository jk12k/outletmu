"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ModalProps = {
  open: boolean;
  title: string;
  description?: string;
  children: React.ReactNode;
  onClose: () => void;
  className?: string;
};

export function Modal({ open, title, description, children, onClose, className }: ModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="premium-dim fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center">
      <div
        className={cn(
          "max-h-[88dvh] w-full max-w-lg overflow-auto rounded-[28px] border border-border bg-popover shadow-panel dark:border-white/10 sm:max-h-[92dvh]",
          className
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-popover/96 p-4 backdrop-blur-xl sm:p-5">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label="Tutup modal"
            onClick={onClose}
          >
            <X className="size-5" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
