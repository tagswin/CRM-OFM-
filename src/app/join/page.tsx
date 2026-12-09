"use client";

import { LangSwitch } from "@/components/public-header";
import { Logo } from "@/components/ui";
import Link from "next/link";

export default function JoinPage() {
  return (
    <div className="min-h-screen">
      <header className="flex h-16 items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Logo />
          <span>Roster</span>
        </Link>
        <LangSwitch />
      </header>
    </div>
  );
}
