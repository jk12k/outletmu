"use client";

import { useEffect } from "react";

export function ClearMenuSessionCookie() {
  useEffect(() => {
    fetch("/api/menu/session/clear", { method: "POST" }).catch(() => undefined);
  }, []);

  return null;
}
