"use client";

import { Suspense } from "react";
import { LoginScreen } from "@/components/auth-screen";

export default function Page() {
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  );
}
