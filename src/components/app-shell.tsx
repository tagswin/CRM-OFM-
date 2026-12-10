"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AtSign,
  CircleUser,
  Languages,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  Users,
  UsersRound,
} from "lucide-react";
import { api } from "@/lib/api";
import { displayName, type PublicUser } from "@/lib/user-public";
import { planLabel } from "@/lib/i18n";
import { Logo } from "./ui";
import { toggleTheme, useI18n, useTheme } from "./providers";
import { FeedbackWidget } from "./feedback-widget";
import { Popups } from "./popups";
import { TeamProvider } from "./team-context";

const LINKS = [
  { href: "/app/recrutement", label: "Recrutement", icon: Users },
  { href: "/app/campagnes", label: "Campagnes", icon: Megaphone },
  { href: "/app/comptes", label: "Comptes", icon: AtSign },
  { href: "/app/fd", label: "FakeDash", icon: MessageSquare },
  { href: "/app/outreach-gpt", label: "Outreach GPT", icon: Sparkles },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const theme = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [peek, setPeek] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const isFd = pathname === "/app/fd";

  useEffect(() => {
    let cancelled = false;
    api<{ user: PublicUser | null }>("/api/auth/me")
      .then((data) => {
        if (cancelled) return;
        if (!data.user) {
          router.replace(`/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          return;
        }
        setUser(data.user);
        if (data.user.language === "fr" || data.user.language === "en") setLang(data.user.language);
      })
      .catch(() => {
        router.replace(`/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [router, setLang]);

  useEffect(() => {
    setMobileOpen(false);
    setPeek(false);
  }, [pathname]);

  useEffect(() => {
    if (!user) return;
    try {
      const raw = localStorage.getItem("roster_feedback_sync_at");
      const last = raw ? Number(raw) : 0;
      if (!last || Date.now() - last > 6 * 60 * 60 * 1000) {
        localStorage.setItem("roster_feedback_sync_at", String(Date.now()));
        api("/api/functions/syncFeedback", { body: { app_host: window.location.host } }).catch(() => undefined);
      }
    } catch {
      /* ignore */
    }
  }, [user]);

  function showPeek() {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    setPeek(true);
  }
  function armPeek() {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setPeek(false), 200);
  }

  if (!user) return <div className="min-h-screen bg-background" />;

  const name = displayName(user);
  const plan = t(planLabel(user.plan));
  const wide = !collapsed;

  const sidebar = (
    <div className="flex h-full flex-col px-2 py-3">
      <div className={`flex items-center gap-2 ${wide ? "px-2" : "justify-center"}`}>
        <Logo className="h-8 w-8 shrink-0" />
        {wide ? <span className="font-semibold">Roster</span> : null}
      </div>
      <button
        type="button"
        title={wide ? t("Replier le menu") : t("Déplier le menu")}
        aria-label={wide ? t("Replier le menu") : t("Déplier le menu")}
        className="mt-3 flex h-9 items-center justify-center rounded-[10px] hover:bg-secondary"
        onClick={() => setCollapsed((value) => !value)}
      >
        <Menu className="h-5 w-5" />
      </button>
      <nav className="mt-2 flex flex-1 flex-col gap-1">
        {LINKS.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              title={t(link.label)}
              className={`flex h-10 items-center gap-3 rounded-[10px] px-2 ${wide ? "" : "justify-center"} ${active ? "bg-sidebar-active font-semibold" : "hover:bg-secondary"}`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {wide ? <span className="truncate text-sm">{t(link.label)}</span> : null}
            </Link>
          );
        })}
        <a
          href="https://6figureofm.com/call-gratuit"
          target="_blank"
          rel="noopener noreferrer"
          className="neon-button mt-4 h-9 w-full px-4"
        >
          {wide ? t("Rejoindre 6FO") : "6FO"}
        </a>
      </nav>
      <div className={`mt-3 flex gap-1 ${wide ? "flex-col" : "flex-col items-center"}`}>
        {wide ? (
          <p className="truncate px-2 text-xs text-muted-foreground" title={`${name} · ${plan}`}>
            {name} · {plan}
          </p>
        ) : null}
        <FooterButton title={t("Déconnexion")} label={t("Déconnexion")} wide={wide} icon={<LogOut className="h-5 w-5" />} onClick={async () => { await api("/api/auth/logout", { method: "POST" }); router.replace("/"); }} />
        <FooterButton
          title={theme === "dark" ? t("Mode clair") : t("Mode sombre")}
          label={theme === "dark" ? t("Mode clair") : t("Mode sombre")}
          wide={wide}
          icon={theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          onClick={toggleTheme}
        />
        <FooterButton
          title={lang === "fr" ? t("English") : t("Français")}
          label={lang === "fr" ? t("English") : t("Français")}
          wide={wide}
          icon={<Languages className="h-5 w-5" />}
          onClick={() => setLang(lang === "fr" ? "en" : "fr")}
        />
        <FooterLink href="/app/equipe" title={t("Équipe")} label={t("Équipe")} wide={wide} active={pathname.startsWith("/app/equipe")} icon={<UsersRound className="h-5 w-5" />} />
        <FooterLink href="/app/mon-compte" title={t("Mon compte")} label={t("Mon compte")} wide={wide} active={pathname.startsWith("/app/mon-compte")} icon={<CircleUser className="h-5 w-5" />} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Popups user={user} lang={lang} />
      <div className="flex min-h-screen">
        {isFd ? (
          <>
            <div className="fixed left-0 top-0 z-30 hidden h-screen w-3 md:block" onMouseEnter={showPeek} onMouseLeave={armPeek} />
            <aside
              className={`fixed left-0 top-0 z-40 hidden h-screen border-r border-border bg-sidebar transition-transform md:block ${wide ? "w-60" : "w-16"} ${peek ? "translate-x-0" : "-translate-x-full"}`}
              onMouseEnter={showPeek}
              onMouseLeave={armPeek}
              onFocus={showPeek}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) armPeek();
              }}
            >
              {sidebar}
            </aside>
          </>
        ) : (
          <aside className={`sticky top-0 hidden h-screen shrink-0 border-r border-border bg-sidebar md:block ${wide ? "w-60" : "w-16"}`}>{sidebar}</aside>
        )}
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 md:hidden">
            <button type="button" aria-label={t("Fermer")} className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
            <aside className="relative h-full w-60 bg-sidebar">{sidebar}</aside>
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex h-14 items-center border-b border-border px-4 md:hidden">
            <button type="button" title={t("Menu")} aria-label={t("Menu")} onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </button>
            <span className="ml-3 font-semibold">Roster</span>
          </div>
          <TeamProvider>{isFd ? <div className="md:h-screen md:overflow-hidden">{children}</div> : <div className="p-6">{children}</div>}</TeamProvider>
        </div>
      </div>
      <FeedbackWidget user={user} />
    </div>
  );
}

function FooterButton({
  title,
  label,
  wide,
  icon,
  onClick,
}: {
  title: string;
  label: string;
  wide: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" title={title} onClick={onClick} className={`flex h-9 items-center gap-2 rounded-[10px] px-2 text-sm hover:bg-secondary ${wide ? "w-full" : "w-9 justify-center"}`}>
      {icon}
      {wide ? <span className="truncate">{label}</span> : null}
    </button>
  );
}

function FooterLink({
  href,
  title,
  label,
  wide,
  icon,
  active,
}: {
  href: string;
  title: string;
  label: string;
  wide: boolean;
  icon: React.ReactNode;
  active: boolean;
}) {
  return (
    <Link href={href} title={title} className={`flex h-9 items-center gap-2 rounded-[10px] px-2 text-sm hover:bg-secondary ${wide ? "w-full" : "w-9 justify-center"} ${active ? "bg-sidebar-active font-semibold" : ""}`}>
      {icon}
      {wide ? <span className="truncate">{label}</span> : null}
    </Link>
  );
}

export function PageTitle({ title }: { title: string }) {
  const { t } = useI18n();
  return <h1 className="text-2xl font-semibold">{t(title)}</h1>;
}

export function useCurrentUser() {
  const [user, setUser] = useState<PublicUser | null>(null);
  useEffect(() => {
    api<{ user: PublicUser }>("/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => undefined);
  }, []);
  return user;
}
