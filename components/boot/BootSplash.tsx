"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { CssPulse } from "./CssPulse";

const SESSION_KEY = "leto-boot-splash";
const REBUILD_INTRO = "swarm";
let seenInDocument = false;

/**
 * Hydration placeholder for the first desktop rebuild. A static loading
 * indicator also serves visitors who prefer reduced motion.
 */
export function BootSplash({ onRebuild }: { onRebuild: () => void }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      let seen = seenInDocument;
      try {
        seen ||= sessionStorage.getItem(SESSION_KEY) === REBUILD_INTRO;
        if (!seen) sessionStorage.setItem(SESSION_KEY, REBUILD_INTRO);
      } catch {
        // The in-memory flag still covers client-side navigation.
      }
      seenInDocument = true;
      setVisible(false);
      if (!seen && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) onRebuild();
    });
    return () => cancelAnimationFrame(frame);
  }, [onRebuild]);

  if (!visible) return null;

  return (
    <div
      aria-busy="true"
      aria-label={t("loading.label")}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black"
    >
      <CssPulse />
    </div>
  );
}
