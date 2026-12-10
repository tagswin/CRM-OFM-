"use client";

import { User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { displayName } from "@/lib/user-public";
import type { TeamMember } from "./team-context";
import { useI18n } from "./providers";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return `${parts[0]!.slice(0, 1).toUpperCase()}.`;
  return `${parts[0]!.slice(0, 1).toUpperCase()}. ${parts[parts.length - 1]!.slice(0, 1).toUpperCase()}.`;
}

export function ManagerSelect({
  members,
  value,
  onChange,
  disabled,
  compact,
}: {
  members: TeamMember[];
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const manager = members.find((member) => member.id === value);
  const name = manager ? displayName(manager) : "";

  useEffect(() => {
    const onDoc = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        disabled={disabled}
        title={manager ? t("Manager : {name}", { name }) : t("Aucun manager")}
        onClick={() => setOpen((current) => !current)}
        className={`inline-flex items-center gap-1 rounded px-1 text-sm disabled:opacity-60 ${manager ? "text-primary" : "text-muted-foreground"}`}
      >
        {manager ? (
          compact ? (
            <span className="font-semibold">{initials(name)}</span>
          ) : (
            <>
              <User className="h-4 w-4" />
              <span className="max-w-[140px] truncate font-medium">{name}</span>
            </>
          )
        ) : (
          <User className="h-4 w-4" />
        )}
      </button>
      {open && !disabled ? (
        <div className="absolute left-0 top-full z-30 mt-1 max-h-64 w-52 overflow-auto rounded-xl border border-border bg-card p-1 shadow-lg">
          <button
            type="button"
            className="block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-secondary"
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
          >
            {t("Aucun manager")}
          </button>
          {members.map((member) => {
            const label = displayName(member);
            return (
              <button
                key={member.id}
                type="button"
                className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm hover:bg-secondary"
                onClick={() => {
                  onChange(member.id);
                  setOpen(false);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
