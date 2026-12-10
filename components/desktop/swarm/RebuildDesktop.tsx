"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BootSplash } from "@/components/boot/BootSplash";
import { useI18n } from "@/lib/i18n";
import type { startRebuild } from "./session";

type Session = ReturnType<typeof startRebuild>;
type Playback = { desktop: HTMLElement; intro: boolean };
const control = "cursor-pointer border-2 border-border bg-surface px-2 py-1 font-mono text-xs font-bold hover:bg-accent disabled:opacity-50";

export function RebuildDesktop() {
  const { t } = useI18n();
  const button = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const launch = useCallback((intro = false) => {
    const desktop = button.current?.closest<HTMLElement>("[data-swarm-desktop]");
    if (!desktop) return;
    const active = document.activeElement;
    returnFocus.current = intro ? null : button.current;
    if (active instanceof HTMLElement && active !== document.body) returnFocus.current = active;
    setPlayback({ desktop, intro });
  }, []);
  const launchIntro = useCallback(() => launch(true), [launch]);
  const exit = useCallback(() => setPlayback(null), []);

  useEffect(() => {
    function toggle(event: KeyboardEvent) {
      if (event.repeat || !event.altKey || !event.shiftKey || event.ctrlKey ||
          event.metaKey || event.code !== "KeyS") return;
      if (!playback && document.querySelector(':modal, [aria-modal="true"], [aria-busy="true"]')) return;
      event.preventDefault();
      if (playback) exit();
      else launch();
    }
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, [playback, exit, launch]);

  const label = t("desktop.rebuild.launch");
  return (
    <>
      <BootSplash onRebuild={launchIntro} />
      <button
        ref={button}
        type="button"
        onClick={() => launch()}
        title={`${label} (Alt+Shift+S)`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-keyshortcuts="Alt+Shift+S"
        className="flex h-9 cursor-pointer items-center justify-center gap-1.5 border-[3px] border-border bg-surface px-1.5 font-mono text-xs font-bold shadow-neu-sm hover:bg-accent lg:px-2"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden="true">
          <path d="m3 2 13 9-6 1.1L7 18zM14 12l8 5.5-3.8.6-1.8 3.5z" />
        </svg>
        <span className="hidden lg:inline">{label}</span>
      </button>
      {playback && createPortal(
        <RebuildDialog {...playback} exit={exit} returnFocus={returnFocus} />,
        document.body,
      )}
    </>
  );
}

function RebuildDialog({ desktop, intro, exit, returnFocus }: Playback & {
  exit: () => void;
  returnFocus: { current: HTMLElement | null };
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const session = useRef<Session | null>(null);
  const [run, setRun] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [sound, setSound] = useState(false);
  const complete = progress !== null && progress.done === progress.total;

  useEffect(() => {
    if (!intro || !complete) return;
    const timer = window.setTimeout(exit, 500);
    return () => window.clearTimeout(timer);
  }, [complete, exit, intro]);

  useEffect(() => {
    const modal = dialog.current!;
    const trigger = returnFocus.current;
    modal.showModal();
    // The blueprint is measured in viewport coordinates. Return to the live
    // layout when it changes, including on device rotation.
    window.addEventListener("resize", exit);
    return () => {
      window.removeEventListener("resize", exit);
      modal.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [exit, returnFocus]);

  useEffect(() => {
    const stage = mount.current!;
    let cancelled = false;
    const fail = (error: unknown) => {
      if (cancelled) return;
      console.error("Desktop rebuild failed", error);
      session.current?.stop();
      session.current = null;
      stage.replaceChildren();
      if (intro) exit();
      else setFailed(true);
    };
    import("./session").then(({ startRebuild }) => {
      if (cancelled) return;
      session.current = startRebuild(desktop, stage, (done, total) => setProgress({ done, total }), fail);
    }).catch(fail);
    return () => {
      cancelled = true;
      session.current?.stop();
      session.current = null;
    };
  }, [desktop, exit, intro, run]);

  function replay() {
    setProgress(null);
    setFailed(false);
    setSpeed(1);
    setSound(false);
    setRun((value) => value + 1);
  }
  function toggleSound() {
    setSound(session.current?.setSound(!sound) ?? false);
  }

  return (
    <dialog
      ref={dialog}
      aria-label={t("desktop.rebuild.launch")}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-bg p-0 text-text"
      onCancel={(event) => { event.preventDefault(); exit(); }}
      onKeyDown={(event) => {
        if (event.key.toLowerCase() === "m" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) toggleSound();
      }}
    >
      <div ref={mount} inert aria-hidden="true" className="pointer-events-none absolute inset-0" />
      <div className="absolute inset-x-2 bottom-5 mx-auto flex w-fit max-w-[calc(100%-1rem)] flex-wrap items-center justify-center gap-2 border-[3px] border-border bg-surface px-2 py-1.5 shadow-neu">
        <span className="font-mono text-xs tabular-nums">
          {failed ? t("desktop.rebuild.failed") : complete ? t("desktop.rebuild.complete") :
            progress ? `${t("desktop.rebuild.layers")} ${progress.done}/${progress.total}` : t("desktop.rebuild.scanning")}
        </span>
        {!intro && (complete || failed) && (
          <button type="button" className={control} onClick={replay}>{t("desktop.rebuild.replay")}</button>
        )}
        {!complete && !failed && (
          <button
            type="button" className={control} disabled={!progress}
            aria-label={`${t("desktop.rebuild.speed")} ${speed}×`}
            onClick={() => {
              const next = speed === 3 ? 1 : speed + 1;
              session.current?.setSpeed(next);
              setSpeed(next);
            }}
          >{speed}×</button>
        )}
        <button
          type="button" className={`${control} aria-pressed:bg-accent`}
          disabled={!progress || failed} aria-pressed={sound} aria-keyshortcuts="M" onClick={toggleSound}
        >{t("desktop.rebuild.sound")}</button>
        <button type="button" autoFocus className={control} onClick={exit}>
          {t("desktop.rebuild.exit")}
        </button>
      </div>
    </dialog>
  );
}
