"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Green Flag bo'limi olib tashlandi — eski havolalar admin panelga o'tadi
export default function Redirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin");
  }, [router]);
  return null;
}
