"use client";

import { Menu, MessageCircle, X } from "lucide-react";
import { useState } from "react";
import { CoffeeLanguageToggle } from "@/components/coffee/coffee-language-toggle";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import { buildCoffeeWhatsAppUrl } from "@/lib/coffee/coffee-whatsapp";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

type CoffeeNavbarProps = {
  data: CoffeeLandingData;
  lang: CoffeeLanguage;
  onLangChange: (lang: CoffeeLanguage) => void;
};

export function CoffeeNavbar({ data, lang, onLangChange }: CoffeeNavbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const copy = getCoffeeCopy(lang);
  const whatsappUrl = buildCoffeeWhatsAppUrl({
    phone: data.outlet.whatsappPhone,
    outletName: data.outlet.name,
    lang
  });
  const navItems = [
    { label: copy.navHome, href: "#home" },
    { label: copy.navStory, href: "#story" },
    { label: copy.navMenu, href: "#menu" },
    { label: copy.navGallery, href: "#gallery" },
    { label: copy.navLocation, href: "#location" }
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-[#f1d19a]/15 bg-[#1b110c]/86 px-4 py-3 shadow-[0_18px_60px_rgba(0,0,0,0.28)] backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <a href="#home" className="flex min-w-0 items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]">
          <span
            className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#f1d19a]/35 bg-[#f1d19a]/12 bg-cover bg-center text-sm font-black text-[#f1d19a]"
            style={
              data.outlet.logoUrl
                ? {
                    backgroundImage: `linear-gradient(180deg, rgba(27,17,12,0.02), rgba(27,17,12,0.16)), url("${data.outlet.logoUrl.replace(/"/g, "%22")}")`
                  }
                : undefined
            }
          >
            {data.outlet.logoUrl ? <span className="sr-only">{data.outlet.name} logo</span> : data.outlet.name.slice(0, 2).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold tracking-normal text-[#fff7e8]">{data.outlet.name}</span>
            <span className="block truncate text-xs text-[#d7b985]">Coffee House</span>
          </span>
        </a>

        <nav className="hidden items-center gap-1 rounded-full border border-[#fff7e8]/10 bg-[#fff7e8]/6 p-1 md:flex">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-full px-4 py-2 text-sm font-medium text-[#fff7e8]/78 transition hover:bg-[#fff7e8]/10 hover:text-[#fff7e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <CoffeeLanguageToggle lang={lang} onChange={onLangChange} />
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#f1d19a] px-5 text-sm font-bold text-[#21150f] shadow-[0_16px_36px_rgba(241,209,154,0.2)] transition hover:bg-[#ffdfa6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
          >
            <MessageCircle className="size-4" />
            {copy.whatsapp}
          </a>
        </div>

        <button
          type="button"
          aria-label={isOpen ? "Tutup menu" : "Buka menu"}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((current) => !current)}
          className="inline-flex size-11 items-center justify-center rounded-full border border-[#fff7e8]/14 bg-[#fff7e8]/8 text-[#fff7e8] transition hover:bg-[#fff7e8]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a] md:hidden"
        >
          {isOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {isOpen ? (
        <div className="mx-auto mt-3 max-w-7xl rounded-2xl border border-[#f1d19a]/18 bg-[#2a1a12]/95 p-3 shadow-[0_22px_60px_rgba(0,0,0,0.34)] md:hidden">
          <nav className="grid gap-1">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className="rounded-xl px-3 py-3 text-sm font-semibold text-[#fff7e8]/86 transition hover:bg-[#fff7e8]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CoffeeLanguageToggle lang={lang} onChange={onLangChange} />
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#f1d19a] px-4 text-sm font-bold text-[#21150f] transition hover:bg-[#ffdfa6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
            >
              <MessageCircle className="size-4" />
              {copy.whatsapp}
            </a>
          </div>
        </div>
      ) : null}
    </header>
  );
}
