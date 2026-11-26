"use client";

import { useEffect } from "react";

/**
 * Dark mode dimatikan sepenuhnya — komponen ini sengaja tidak merender apa-apa
 * supaya call site existing (mis. dashboard-shell, mobile header) tetap kompil
 * tanpa harus mengubah importnya. Ada juga side effect ringan untuk
 * memastikan kalau user sebelumnya pernah menyimpan preferensi "dark", kelas
 * `dark` dilepas saat komponen mount.
 */
export function ThemeToggle(_: {
  variant?: "default" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg" | "icon" | "iconSm";
}) {
  useEffect(() => {
    try {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("poskasir-theme", "light");
    } catch (_err) {
      // ignore
    }
  }, []);

  return null;
}
