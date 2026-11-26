"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { cn } from "@/lib/utils";
import { prefersReducedMotion, premiumEase } from "@/lib/animation";

type AnimatedSectionProps = {
  children: React.ReactNode;
  className?: string;
  itemSelector?: string;
  y?: number;
  stagger?: number;
};

export function AnimatedSection({
  children,
  className,
  itemSelector = "[data-animate-item]",
  y = 12,
  stagger = 0.05
}: AnimatedSectionProps) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = ref.current;
      if (!root || prefersReducedMotion()) return;

      const items = root.querySelectorAll(itemSelector);
      gsap.fromTo(
        items.length ? items : root,
        { autoAlpha: 0, y },
        { autoAlpha: 1, y: 0, duration: 0.42, stagger, ease: premiumEase }
      );
    },
    { scope: ref }
  );

  return (
    <div ref={ref} className={cn(className)}>
      {children}
    </div>
  );
}
