"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { cn } from "@/lib/utils";
import { prefersReducedMotion, quickEase } from "@/lib/animation";

type CollapsibleMotionProps = {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  duration?: number;
};

export function CollapsibleMotion({ open, children, className, duration = 0.32 }: CollapsibleMotionProps) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const element = ref.current;
      if (!element) return;

      gsap.killTweensOf(element);

      if (prefersReducedMotion()) {
        gsap.set(element, {
          height: open ? "auto" : 0,
          autoAlpha: open ? 1 : 0,
          y: 0,
          overflow: open ? "visible" : "hidden"
        });
        return;
      }

      if (open) {
        gsap.set(element, { height: 0, autoAlpha: 0, y: -6, overflow: "hidden" });
        gsap.to(element, {
          height: "auto",
          autoAlpha: 1,
          y: 0,
          duration,
          ease: quickEase,
          onComplete: () => {
            gsap.set(element, { height: "auto", overflow: "visible" });
          }
        });
        return;
      }

      gsap.set(element, { height: element.scrollHeight, overflow: "hidden" });
      gsap.to(element, {
        height: 0,
        autoAlpha: 0,
        y: -6,
        duration: Math.max(0.2, duration - 0.08),
        ease: "power2.inOut"
      });
    },
    { dependencies: [open, duration], scope: ref }
  );

  return (
    <div ref={ref} className={cn("overflow-hidden", className)} aria-hidden={!open}>
      {children}
    </div>
  );
}
