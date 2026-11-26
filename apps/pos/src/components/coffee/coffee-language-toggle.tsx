"use client";

import type { CoffeeLanguage } from "@/types/coffee";

type CoffeeLanguageToggleProps = {
  lang: CoffeeLanguage;
  onChange: (lang: CoffeeLanguage) => void;
};

export function CoffeeLanguageToggle({ lang, onChange }: CoffeeLanguageToggleProps) {
  return (
    <div className="inline-flex rounded-full border border-[#f1d19a]/25 bg-[#fff7e8]/8 p-1 text-xs font-semibold text-[#fff7e8] shadow-[0_10px_30px_rgba(0,0,0,0.18)] backdrop-blur">
      <button
        type="button"
        aria-pressed={lang === "id"}
        onClick={() => onChange("id")}
        className={`h-9 min-w-11 rounded-full px-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a] ${
          lang === "id" ? "bg-[#f1d19a] text-[#21150f]" : "text-[#fff7e8]/78 hover:bg-[#fff7e8]/10"
        }`}
      >
        ID
      </button>
      <button
        type="button"
        aria-pressed={lang === "en"}
        onClick={() => onChange("en")}
        className={`h-9 min-w-11 rounded-full px-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a] ${
          lang === "en" ? "bg-[#f1d19a] text-[#21150f]" : "text-[#fff7e8]/78 hover:bg-[#fff7e8]/10"
        }`}
      >
        EN
      </button>
    </div>
  );
}
