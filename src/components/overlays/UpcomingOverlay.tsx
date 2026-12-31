"use client";

import React, { useEffect, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_UPCOMING_STATE,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import type { UpcomingState } from "@/types/tournament";

export interface UpcomingOverlayProps {
  data?: UpcomingState;
}

function SafeImg({
  src,
  alt,
  className,
  fallbackSrc,
  fallbackNode,
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackSrc?: string;
  fallbackNode?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  const cleanSrc = sanitizeOverlayAssetUrl(src);
  const cleanFallback = sanitizeOverlayAssetUrl(fallbackSrc);

  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
  }, [cleanSrc, cleanFallback]);

  const activeSrc =
    !failed && cleanSrc
      ? cleanSrc
      : !fallbackFailed && cleanFallback
        ? cleanFallback
        : null;

  if (!activeSrc) return fallbackNode ? <>{fallbackNode}</> : null;

  return (
    <img
      src={activeSrc}
      alt={alt}
      className={className}
      onError={() => {
        if (!failed && cleanSrc) {
          setFailed(true);
        } else {
          setFallbackFailed(true);
        }
      }}
    />
  );
}

function computeRemainingSeconds(timer: UpcomingState["timer"]): number {
  const base = Math.max(0, Number(timer.seconds) || 0);
  if (!timer.running || !timer.updatedAt) return base;
  const elapsed = Math.floor((Date.now() - timer.updatedAt) / 1000);
  return Math.max(0, base - elapsed);
}

function formatCountdown(
  seconds: number,
  format: UpcomingState["timerFormat"]
): string {
  if (seconds <= 0) return "STARTING SOON";
  if (format === "min") {
    const mins = Math.ceil(seconds / 60);
    return `${mins} MIN`;
  }
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function UpcomingOverlay({ data }: UpcomingOverlayProps) {
  const { state } = useRealtimeState();
  const upcoming = data ?? state?.upcoming ?? DEFAULT_UPCOMING_STATE;

  const [remaining, setRemaining] = useState(() =>
    computeRemainingSeconds(upcoming.timer)
  );

  useEffect(() => {
    setRemaining(computeRemainingSeconds(upcoming.timer));
    if (!upcoming.timer.running) return;

    const interval = setInterval(() => {
      setRemaining(computeRemainingSeconds(upcoming.timer));
    }, 250);

    return () => clearInterval(interval);
  }, [
    upcoming.timer.seconds,
    upcoming.timer.running,
    upcoming.timer.updatedAt,
  ]);

  const countdownText = formatCountdown(remaining, upcoming.timerFormat);
  const isStartingSoon = remaining <= 0;
  const tournamentLogoSrc = sanitizeOverlayAssetUrl(upcoming.tournamentLogo);

  return (
    <OverlayViewport>
      <div className="relative h-[1080px] w-[1920px] overflow-hidden bg-[#000000] px-20 py-14 text-white select-none">
        {/* Clean 60-30-10 Monochrome Architectural Broadcast Grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, #DCE0E6 0px, #DCE0E6 1px, transparent 1px, transparent 28px)",
          }}
        />

        <div className="relative z-10 flex h-full flex-col gap-10">
          {/* TOP BROADCAST STRIP (92px) */}
          <header className="flex h-[92px] items-center justify-between border border-white/25 bg-[#0A0A0A] px-10">
            <div className="flex items-center gap-4">
              <span className="h-8 w-[4px] bg-white" />
              <span
                className="text-[40px] leading-none font-bold uppercase tracking-[0.18em] text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {upcoming.matchTimeLabel || "UPCOMING MATCH"}
              </span>
            </div>

            <div className="flex items-center gap-4">
              {tournamentLogoSrc && (
                <div className="flex h-14 w-14 items-center justify-center">
                  <SafeImg
                    src={tournamentLogoSrc}
                    alt={upcoming.tournamentName}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <span
                className="text-[36px] leading-none font-bold uppercase tracking-[0.18em] text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {upcoming.tournamentName || "MLBB CHAMPIONSHIP"}
              </span>
            </div>

            <div className="flex items-center border-l-[4px] border-l-[#EF4444] bg-white px-5 py-2 text-black">
              <span className="text-sm font-black uppercase tracking-[0.26em] text-black">
                {upcoming.badgeText || "LIVE BROADCAST"}
              </span>
            </div>
          </header>

          {/* 2x2 BORDERED BROADCAST GRID WITH CENTERED VS EMBLEM */}
          <div className="relative grid flex-1 grid-cols-2 grid-rows-2 overflow-hidden border border-white/30 bg-[#0A0A0A]">
            {/* Center VS Emblem (116x116) — Solid White Plate */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
              <div className="flex h-[116px] w-[116px] rotate-45 items-center justify-center border-2 border-white bg-white shadow-[0_0_40px_rgba(0,0,0,0.85)]">
                <span
                  className="-rotate-45 text-[62px] leading-none font-black tracking-wider text-black"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  VS
                </span>
              </div>
            </div>

            {/* TOP-LEFT: TEAM 1 */}
            <div className="relative flex items-center gap-9 border-b border-r border-white/20 bg-[#0A0A0A] p-12">
              {/* Razor-thin 3px Blue Side stripe */}
              <div className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[#3B82F6]" />

              <div className="relative flex h-[210px] w-[210px] shrink-0 items-center justify-center overflow-hidden border border-white/25 bg-[#121212] p-5">
                <SafeImg
                  src={upcoming.team1.logo}
                  alt={upcoming.team1.name}
                  className="h-full w-full object-contain"
                  fallbackNode={
                    <span
                      className="text-[72px] leading-none font-bold uppercase tracking-wider text-white/75"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {(upcoming.team1.shortName || upcoming.team1.name || "T1").slice(0, 3)}
                    </span>
                  }
                />
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#3B82F6]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5 text-sm font-bold uppercase tracking-[0.3em] text-white/60">
                  <span className="h-3.5 w-[3px] bg-[#3B82F6]" />
                  BLUE SIDE • {upcoming.team1.shortName || "T1"}
                </div>
                <h2
                  className="mt-1 truncate text-[86px] leading-[0.95] font-bold uppercase tracking-wide text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {upcoming.team1.name}
                </h2>
              </div>
            </div>

            {/* TOP-RIGHT: GAME STARTS IN COUNTDOWN */}
            <div className="flex flex-col items-center justify-center border-b border-white/20 bg-[#0A0A0A] p-12 text-center">
              <span className="text-sm font-bold uppercase tracking-[0.35em] text-white/60">
                GAME STARTS IN
              </span>
              <div className="mt-4 flex min-w-[380px] items-center justify-center border-2 border-white bg-white px-10 py-5">
                <span
                  className={`leading-none font-bold uppercase tracking-[0.12em] text-black ${
                    isStartingSoon ? "text-[76px]" : "text-[112px]"
                  }`}
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {countdownText}
                </span>
              </div>
              <span className="mt-3 text-xs font-semibold uppercase tracking-[0.28em] text-white/50">
                {upcoming.timer.running ? "COUNTDOWN LIVE" : "STANDBY"}
              </span>
            </div>

            {/* BOTTOM-LEFT: MATCH SERIES */}
            <div className="flex flex-col items-center justify-center border-r border-white/20 bg-[#0A0A0A] p-12 text-center">
              <span className="text-sm font-bold uppercase tracking-[0.35em] text-white/60">
                MATCH SERIES
              </span>
              <div
                className="mt-3 text-[96px] leading-none font-bold uppercase tracking-[0.12em] text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {upcoming.matchFormat || "BEST OF 3"}
              </div>
              {(upcoming.team1.score > 0 || upcoming.team2.score > 0) && (
                <div className="mt-4 flex items-center gap-4 border border-white/25 border-l-[3px] border-l-[#3B82F6] border-r-[3px] border-r-[#EF4444] bg-[#121212] px-6 py-1.5">
                  <span className="text-sm font-bold uppercase tracking-widest text-white">
                    {upcoming.team1.shortName || "T1"} {upcoming.team1.score}
                  </span>
                  <span className="text-white/40">—</span>
                  <span className="text-sm font-bold uppercase tracking-widest text-white">
                    {upcoming.team2.score} {upcoming.team2.shortName || "T2"}
                  </span>
                </div>
              )}
            </div>

            {/* BOTTOM-RIGHT: TEAM 2 (RIGHT-ALIGNED) */}
            <div className="relative flex flex-row-reverse items-center gap-9 bg-[#0A0A0A] p-12">
              {/* Razor-thin 3px Red Side stripe */}
              <div className="pointer-events-none absolute inset-y-0 right-0 w-[3px] bg-[#EF4444]" />

              <div className="relative flex h-[210px] w-[210px] shrink-0 items-center justify-center overflow-hidden border border-white/25 bg-[#121212] p-5">
                <SafeImg
                  src={upcoming.team2.logo}
                  alt={upcoming.team2.name}
                  className="h-full w-full object-contain"
                  fallbackNode={
                    <span
                      className="text-[72px] leading-none font-bold uppercase tracking-wider text-white/75"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {(upcoming.team2.shortName || upcoming.team2.name || "T2").slice(0, 3)}
                    </span>
                  }
                />
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#EF4444]" />
              </div>
              <div className="min-w-0 flex-1 text-right">
                <div className="flex items-center justify-end gap-2.5 text-sm font-bold uppercase tracking-[0.3em] text-white/60">
                  {upcoming.team2.shortName || "T2"} • RED SIDE
                  <span className="h-3.5 w-[3px] bg-[#EF4444]" />
                </div>
                <h2
                  className="mt-1 truncate text-[86px] leading-[0.95] font-bold uppercase tracking-wide text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {upcoming.team2.name}
                </h2>
              </div>
            </div>
          </div>
        </div>
      </div>
    </OverlayViewport>
  );
}
