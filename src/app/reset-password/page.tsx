"use client";

import { Suspense } from "react";
import { ResetScreen } from "@/components/auth-screen";

export default function Page() {
  return (
    <Suspense>
      <ResetScreen />
    </Suspense>
  );
}
