"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translate, type Lang } from "@/lib/i18n";

type I18nValue = {
  lang: Lang;
  ready: boolean;
  t: (text: string, vars?: Record<string, string | number>) => string;
  setLang: (lang: Lang) => void;
};

const I18nContext = createContext<I18nValue | null>(null);
const ToastContext = createContext<(title: string, description?: string) => void>(() => undefined);

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("i18n");
  return value;
}

export function useToast() {
  return useContext(ToastContext);
}

function detectLang(): Lang {
  try {
    const stored = localStorage.getItem("roster_language");
    if (stored === "fr" || stored === "en") return stored;
    const next = (navigator.language || "").toLowerCase().startsWith("fr") ? "fr" : "en";
    localStorage.setItem("roster_language", next);
    document.cookie = `roster_language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    return next;
  } catch {
    return "fr";
  }
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("fr");
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [toast, setToast] = useState<{ title: string; description?: string } | null>(null);

  useEffect(() => {
    const next = detectLang();
    setLangState(next);
    document.documentElement.lang = next;
    const saved = localStorage.getItem("roster_theme");
    const mode = saved === "dark" ? "dark" : "light";
    setTheme(mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
    setReady(true);
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem("roster_language", next);
    document.cookie = `roster_language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: next }),
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const mode = (event as CustomEvent<"light" | "dark">).detail;
      if (mode === "light" || mode === "dark") setTheme(mode);
    };
    window.addEventListener("roster-theme", handler);
    return () => window.removeEventListener("roster-theme", handler);
  }, []);

  const showToast = useCallback((title: string, description?: string) => {
    setToast({ title, description });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      ready,
      t: (text, vars) => translate(lang, text, vars),
      setLang,
    }),
    [lang, ready, setLang],
  );

  return (
    <I18nContext.Provider value={value}>
      <ToastContext.Provider value={showToast}>
        <div data-theme={theme} className="min-h-screen">
          {ready ? children : <div className="min-h-screen bg-background" />}
          {toast ? (
            <div className="fixed bottom-6 left-1/2 z-[70] w-[min(92vw,380px)] -translate-x-1/2 rounded-xl border border-border bg-card p-4 shadow-lg">
              <p className="font-semibold">{toast.title}</p>
              {toast.description ? <p className="mt-1 text-sm text-muted-foreground">{toast.description}</p> : null}
            </div>
          ) : null}
        </div>
      </ToastContext.Provider>
    </I18nContext.Provider>
  );
}

export function toggleTheme() {
  const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
  document.documentElement.classList.toggle("dark", next === "dark");
  localStorage.setItem("roster_theme", next);
  window.dispatchEvent(new CustomEvent("roster-theme", { detail: next }));
}

export function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const read = () => setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    read();
    const handler = () => read();
    window.addEventListener("roster-theme", handler);
    return () => window.removeEventListener("roster-theme", handler);
  }, []);
  return theme;
}
