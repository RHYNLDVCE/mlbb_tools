"use client";

import React, { useEffect, useMemo, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_SCHEDULE_STATE,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import type { ScheduleItem, ScheduleState } from "@/types/tournament";

export interface ScheduleOverlayProps {
  data?: ScheduleState;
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

function getScheduleTeamNameClass(name?: string): string {
  const len = (name ?? "").trim().length;
  if (len > 18) return "text-[13px] leading-tight tracking-wide";
  if (len > 11) return "text-[15px] leading-tight tracking-wide";
  return "text-[18px] leading-tight tracking-wider";
}

function ScheduleCard({ item }: { item: ScheduleItem }) {
  const isLive = item.status === "live";
  const isFinished = item.status === "finished";

  return (
    <div
      className={`relative flex h-[200px] w-[500px] flex-col overflow-hidden border bg-[#0A0A0A]/95 shadow-2xl transition-all ${
        isLive ? "border-white" : "border-white/25"
      }`}
    >
      {/* Razor-thin 3px top accent on LIVE match */}
      {isLive && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px] bg-[#EF4444]" />
      )}

      {/* 50px Match Header — Solid White Plate */}
      <div className="flex h-[50px] items-center justify-between border-b border-white/20 bg-white px-5">
        <span
          className="text-[28px] leading-none font-bold tracking-[0.12em] text-black"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {item.time || "TBA"}
        </span>

        {isLive ? (
          <span className="bg-[#EF4444] px-3 py-0.5 text-[11px] font-black uppercase tracking-[0.22em] text-white">
            LIVE NOW
          </span>
        ) : isFinished ? (
          <span className="border border-black/25 bg-black/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.22em] text-black/70">
            FINAL
          </span>
        ) : (
          <span className="bg-black px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.22em] text-white">
            UPCOMING
          </span>
        )}
      </div>

      {/* 150px Match Body */}
      <div className="grid h-[150px] grid-cols-[1fr_116px_1fr] items-center px-5">
        {/* Team 1 */}
        <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 px-1">
          <div className="relative flex h-14 w-14 items-center justify-center overflow-hidden border border-white/25 bg-[#121212] p-1.5">
            <SafeImg
              src={item.logo1}
              alt={item.team1}
              className="h-full w-full object-contain"
              fallbackNode={
                <span
                  className="text-[22px] leading-none font-bold uppercase tracking-wider text-white/75"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {(item.team1 || "T1").slice(0, 3)}
                </span>
              }
            />
            <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#3B82F6]" />
          </div>
          <span
            className={`w-full line-clamp-2 break-words text-center font-bold uppercase text-white ${getScheduleTeamNameClass(
              item.team1
            )}`}
            style={{ fontFamily: "var(--font-display)" }}
          >
            {item.team1 || "TEAM 1"}
          </span>
        </div>

        {/* Score VS Score */}
        <div className="flex flex-col items-center justify-center">
          <div className="flex items-center gap-2.5">
            <span
              className="text-[44px] leading-none font-bold text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {item.score1 ?? "0"}
            </span>
            <span
              className="bg-white px-2 py-0.5 text-[18px] leading-none font-black tracking-widest text-black"
              style={{ fontFamily: "var(--font-display)" }}
            >
              VS
            </span>
            <span
              className="text-[44px] leading-none font-bold text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {item.score2 ?? "0"}
            </span>
          </div>
        </div>

        {/* Team 2 */}
        <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 px-1">
          <div className="relative flex h-14 w-14 items-center justify-center overflow-hidden border border-white/25 bg-[#121212] p-1.5">
            <SafeImg
              src={item.logo2}
              alt={item.team2}
              className="h-full w-full object-contain"
              fallbackNode={
                <span
                  className="text-[22px] leading-none font-bold uppercase tracking-wider text-white/75"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {(item.team2 || "T2").slice(0, 3)}
                </span>
              }
            />
            <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EF4444]" />
          </div>
          <span
            className={`w-full line-clamp-2 break-words text-center font-bold uppercase text-white ${getScheduleTeamNameClass(
              item.team2
            )}`}
            style={{ fontFamily: "var(--font-display)" }}
          >
            {item.team2 || "TEAM 2"}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ScheduleOverlay({ data }: ScheduleOverlayProps) {
  const { state } = useRealtimeState({ enabled: !data });
  const schedule = data ?? state?.schedule ?? DEFAULT_SCHEDULE_STATE;

  const visibleItems = useMemo(
    () => (schedule.items ?? []).filter((item) => item.show),
    [schedule.items]
  );

  const pages = useMemo(() => {
    const chunks: ScheduleItem[][] = [];
    for (let i = 0; i < visibleItems.length; i += 4) {
      chunks.push(visibleItems.slice(i, i + 4));
    }
    return chunks;
  }, [visibleItems]);

  const [pageIndex, setPageIndex] = useState(0);
  const [fading, setFading] = useState(false);

  // Keep pageIndex in bounds when pages shrink
  useEffect(() => {
    if (pageIndex >= pages.length) {
      setPageIndex(0);
    }
  }, [pages.length, pageIndex]);

  // Auto-rotate pages every rotateSeconds (default 10s) with 500ms fade
  useEffect(() => {
    if (pages.length <= 1) return;

    const intervalMs = Math.max(3, schedule.rotateSeconds || 10) * 1000;
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;

    const interval = setInterval(() => {
      setFading(true);
      fadeTimer = setTimeout(() => {
        setPageIndex((prev) => (prev + 1) % pages.length);
        setFading(false);
      }, 500);
    }, intervalMs);

    return () => {
      clearInterval(interval);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [pages.length, schedule.rotateSeconds]);

  const currentCards = pages[pageIndex] ?? [];
  const isVertical = schedule.layout === "vertical";

  return (
    <OverlayViewport>
      <div className="relative flex h-[1080px] w-[1920px] flex-col items-center justify-center overflow-hidden bg-transparent px-16 py-10 text-white select-none">
        {/* Crisp monochrome header */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="bg-white px-6 py-1.5 text-black shadow-lg">
            <span className="text-xs font-black uppercase tracking-[0.32em] text-black">
              {schedule.subtitle || "TODAY'S LINEUP"}
            </span>
          </div>
          <h1
            className="mt-3 text-[68px] leading-none font-bold uppercase tracking-[0.14em] text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {schedule.title || "MATCH SCHEDULE"}
          </h1>
        </div>

        {/* Cards Container with 0.5s fade transition */}
        <div
          className={`transition-opacity duration-500 ${
            fading ? "opacity-0" : "opacity-100"
          }`}
        >
          {currentCards.length === 0 ? (
            <div className="border border-white/25 bg-[#0A0A0A]/95 px-12 py-8 text-xl font-bold uppercase tracking-[0.25em] text-white/60">
              NO SCHEDULED MATCHES
            </div>
          ) : isVertical ? (
            <div className="flex flex-col items-center gap-5">
              {currentCards.map((item) => (
                <ScheduleCard key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-10">
              {currentCards.map((item) => (
                <ScheduleCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>

        {/* Page indicator segments when rotating */}
        {pages.length > 1 && (
          <div className="mt-8 flex items-center gap-2 border border-white/25 bg-[#0A0A0A]/95 px-4 py-2">
            {pages.map((_, idx) => (
              <div
                key={`page-seg-${idx}`}
                className={`h-1.5 transition-all duration-300 ${
                  idx === pageIndex ? "w-8 bg-white" : "w-3 bg-white/25"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </OverlayViewport>
  );
}
