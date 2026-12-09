"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

export type TeamMember = {
  id: string;
  email: string;
  full_name: string;
  nickname: string;
  team_role: string;
  perms: string[];
};

type TeamValue = {
  members: TeamMember[];
  loading: boolean;
  reload: () => Promise<void>;
  setMembers: React.Dispatch<React.SetStateAction<TeamMember[]>>;
};

const TeamContext = createContext<TeamValue | null>(null);

export function TeamProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const data = await api<{ members: TeamMember[] }>("/api/functions/listTeamMembers", { method: "POST", body: {} });
    setMembers(data.members);
    setLoading(false);
  }, []);
  useEffect(() => {
    reload().catch(() => setLoading(false));
  }, [reload]);
  return <TeamContext.Provider value={{ members, loading, reload, setMembers }}>{children}</TeamContext.Provider>;
}

export function useTeam() {
  const value = useContext(TeamContext);
  if (!value) throw new Error("team");
  return value;
}
