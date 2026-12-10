import type { User } from "@prisma/client";

export const POPUP_FEED_URL = "https://roster-pop-flow.base44.app/functions/popupFeed";

type Popup = {
  id: string;
  title_fr?: string;
  title_en?: string;
  text_fr?: string;
  text_en?: string;
  button_fr?: string;
  button_en?: string;
  link?: string;
  image_url?: string;
  dismiss_fr?: string;
  dismiss_en?: string;
  min_days?: number;
  repeat_hours?: number;
  audience?: string;
};

function isHttp(value: string) {
  return value.startsWith("http://") || value.startsWith("https://");
}

export async function getPopups(user: User) {
  try {
    const res = await fetch(POPUP_FEED_URL, { signal: AbortSignal.timeout(5000) });
    const data = await res.json();
    const list = Array.isArray(data?.popups) ? (data.popups as Popup[]) : [];
    const popups = list.filter((popup) => {
      if (!popup || typeof popup.id !== "string") return false;
      if (popup.audience === "admins" && !user.isAppAdmin) return false;
      if (!popup.link || !isHttp(popup.link)) return false;
      return true;
    });
    return { popups };
  } catch {
    return { popups: [] };
  }
}
