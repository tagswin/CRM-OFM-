"use client";

import { Suspense } from "react";
import { ForgotScreen } from "@/components/auth-screen";

export default function Page() {
  return (
    <Suspense>
      <ForgotScreen />
    </Suspense>
  );
}
