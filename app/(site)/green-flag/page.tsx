"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Green Flag bo'limi olib tashlandi — eski havolalar bosh sahifaga o'tadi
export default function Redirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/");
  }, [router]);
  return null;
}
