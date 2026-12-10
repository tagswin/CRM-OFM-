"use client";

import { Suspense } from "react";
import { SignupScreen } from "@/components/auth-screen";

export default function Page() {
  return (
    <Suspense>
      <SignupScreen />
    </Suspense>
  );
}
