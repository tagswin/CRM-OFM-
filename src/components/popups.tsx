"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/components/providers";
import { api } from "@/lib/api";
import type { PublicUser } from "@/lib/user-public";

type Popup = {
  id: string;
  title_fr?: string;
  title_en?: string;
  text_fr?: string;
  text_en?: string;
  button_fr?: string;
  button_en?: string;
  link: string;
  image_url?: string;
  dismiss_fr?: string;
  dismiss_en?: string;
  min_days?: number;
  repeat_hours?: number;
};

function pick(popup: Popup, lang: string, key: "title" | "text" | "button" | "dismiss") {
  const fr = popup[`${key}_fr` as const] || "";
  const en = popup[`${key}_en` as const] || "";
  return lang === "en" ? en || fr : fr || en;
}

export function Popups({ user, lang }: { user: PublicUser | null; lang: string }) {
  const { t } = useI18n();
  const [popup, setPopup] = useState<Popup | null>(null);

  useEffect(() => {
    if (!popup) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPopup(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popup]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let wait = 0;
    const timer = window.setTimeout(() => {
      wait = window.setInterval(async () => {
        const typing = document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
        const dialog = document.querySelector("[role=dialog]");
        if (typing || dialog || cancelled) return;
        window.clearInterval(wait);
        let list: Popup[] = [];
        try {
          const cached = JSON.parse(localStorage.getItem("roster_popups") || "null") as { at: number; popups: Popup[] } | null;
          if (cached && Date.now() - cached.at < 3600_000) list = cached.popups;
          else {
            const data = await api<{ popups: Popup[] }>("/api/functions/getPopups", { body: {} });
            list = data.popups || [];
            localStorage.setItem("roster_popups", JSON.stringify({ at: Date.now(), popups: list }));
          }
        } catch {
          list = [];
        }
        const state = user.popup_state || {};
        const ageDays = (Date.now() - new Date(user.created_at).getTime()) / 86400000;
        const chosen = list.find((item) => {
          const entry = state[item.id] || {};
          if (entry.dismissed) return false;
          const repeat = (item.repeat_hours || 36) * 3600_000;
          if (entry.shown_at && Date.now() - new Date(entry.shown_at).getTime() < repeat) return false;
          if (ageDays < (item.min_days || 1)) return false;
          return true;
        });
        if (!chosen || cancelled) return;
        setPopup(chosen);
        const shown_at = new Date().toISOString();
        api("/api/me", { method: "PATCH", body: { popup_state: { [chosen.id]: { ...state[chosen.id], shown_at } } } }).catch(() => undefined);
      }, 500);
    }, 3000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (wait) window.clearInterval(wait);
    };
  }, [user]);

  if (!popup) return null;
  const title = pick(popup, lang, "title");
  const text = pick(popup, lang, "text");
  const button = pick(popup, lang, "button");
  const dismiss = pick(popup, lang, "dismiss");
  function close() { setPopup(null); }
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onMouseDown={close}>
      <div role="dialog" className="w-full max-w-[420px] overflow-hidden rounded-xl bg-card text-foreground" onMouseDown={(event) => event.stopPropagation()}>
        {popup.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={popup.image_url} alt="" className="max-h-[260px] w-full rounded-t-xl object-cover" />
        ) : null}
        <div className="p-4 text-center">
          <button type="button" className="float-right" onClick={close}>×</button>
          {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
          {text ? <p className="mt-2 whitespace-pre-wrap text-sm">{text}</p> : null}
          {button ? (
            <a className="neon-button mt-4 inline-flex h-10 w-full items-center justify-center" href={popup.link} target="_blank" rel="noopener noreferrer" onClick={close}>{button}</a>
          ) : null}
          <button type="button" className="mt-3 block w-full text-xs text-muted-foreground" onClick={close}>{t("Plus tard")}</button>
          {dismiss ? (
            <button type="button" className="mt-1 block w-full text-xs text-muted-foreground" onClick={() => {
              api("/api/me", { method: "PATCH", body: { popup_state: { [popup.id]: { shown_at: new Date().toISOString(), dismissed: true } } } }).catch(() => undefined);
              close();
            }}>{dismiss}</button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
