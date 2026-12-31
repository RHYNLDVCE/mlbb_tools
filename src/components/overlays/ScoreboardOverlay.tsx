"use client";

import React, { useEffect, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_SCOREBOARD_STATE,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import type {
  ScoreboardBannerConfig,
  ScoreboardState,
} from "@/types/tournament";

export interface ScoreboardOverlayProps {
  data?: ScoreboardState;
}

function SafeImage({
  src,
  alt,
  className,
  fallbackSrc,
  fallbackNode,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackSrc?: string;
  fallbackNode?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  const cleanSrc = sanitizeOverlayAssetUrl(src);
  const cleanFallback = sanitizeOverlayAssetUrl(fallbackSrc);

  useEffect(() => {
    setFailed(false);
  }, [cleanSrc]);

  const resolvedSrc = !failed && cleanSrc ? cleanSrc : cleanFallback;
  if (!resolvedSrc) return fallbackNode ? <>{fallbackNode}</> : null;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      draggable={false}
      onError={() => {
        if (!failed) setFailed(true);
      }}
    />
  );
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatGold(gold: number, goldDisplay?: string): string {
  if (goldDisplay && goldDisplay.trim().length > 0) return goldDisplay.trim();
  if (gold >= 1000) return `${(gold / 1000).toFixed(1)}k`;
  return String(gold);
}

function StatBadge({
  iconSrc,
  value,
  label,
  highlight = false,
}: {
  iconSrc: string;
  value: string | number;
  label: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5 px-1.5">
      <SafeImage
        src={iconSrc}
        alt={label}
        className="w-5 h-5 object-contain shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
      />
      <span
        className={`font-display font-bold text-[27px] leading-none tracking-wider tabular-nums ${
          highlight ? "text-white" : "text-white/90"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function LeftBannerUnderMinimap({
  banner,
}: {
  banner: ScoreboardBannerConfig;
}) {
  const accent = banner.accentColor || "#DCE0E6";
  const bannerLogoSrc = sanitizeOverlayAssetUrl(banner.imageUrl);

  return (
    <div
      className="absolute top-[348px] left-[12px] w-[316px] h-[94px] flex items-center gap-3.5 px-4 bg-[#09090B]/95 border border-white/25 shadow-[0_12px_32px_rgba(0,0,0,0.85)] overflow-hidden"
      style={{
        borderLeft: `3px solid ${accent}`,
      }}
    >
      {bannerLogoSrc && (
        <div className="relative z-10 w-[62px] h-[62px] bg-[#000000] border border-white/20 p-1.5 flex items-center justify-center shrink-0">
          <SafeImage
            src={bannerLogoSrc}
            alt={banner.title || "Sponsor"}
            className="w-full h-full object-contain"
          />
        </div>
      )}

      <div className="relative z-10 min-w-0 flex-1 flex flex-col justify-center">
        {banner.sponsor && (
          <span className="truncate text-[10px] font-extrabold tracking-[0.22em] uppercase text-white/60">
            {banner.sponsor}
          </span>
        )}
        <span className="truncate font-display font-bold text-[30px] leading-tight tracking-wider uppercase text-white">
          {banner.title || "MLBB PRO"}
        </span>
        {banner.subtitle && (
          <span className="truncate text-[11px] font-semibold tracking-[0.16em] uppercase text-white/70">
            {banner.subtitle}
          </span>
        )}
      </div>
    </div>
  );
}

export function ScoreboardOverlay({ data }: ScoreboardOverlayProps) {
  const { state } = useRealtimeState();
  const scoreboard = data ?? state?.scoreboard ?? DEFAULT_SCOREBOARD_STATE;

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    scoreboard.timer.seconds
  );

  // Live incrementing in-game match timer
  useEffect(() => {
    const computeSeconds = () => {
      if (scoreboard.timer.running && scoreboard.timer.updatedAt) {
        const delta = Math.floor(
          (Date.now() - scoreboard.timer.updatedAt) / 1000
        );
        return Math.max(0, scoreboard.timer.seconds + delta);
      }
      return Math.max(0, scoreboard.timer.seconds);
    };

    setElapsedSeconds(computeSeconds());
    if (!scoreboard.timer.running) return;

    const interval = setInterval(() => {
      setElapsedSeconds(computeSeconds());
    }, 250);
    return () => clearInterval(interval);
  }, [
    scoreboard.timer.seconds,
    scoreboard.timer.running,
    scoreboard.timer.updatedAt,
  ]);

  const banner = scoreboard.leftBanner;
  const showUnderMinimapBanner = Boolean(banner?.visible);

  const blueGold = formatGold(scoreboard.blue.gold, scoreboard.blue.goldDisplay);
  const redGold = formatGold(scoreboard.red.gold, scoreboard.red.goldDisplay);

  return (
    <OverlayViewport>
      {/*
        Top-Center Broadcast Container:
        Centered at left: 336px with width: 1248px (symmetric 336px clearance on left & right)
        so the top-left 337x337px MLBB minimap is ALWAYS 100% unobstructed.
      */}
      <div className="absolute top-0 left-[336px] w-[1248px] h-[102px] flex items-stretch shadow-[0_12px_36px_rgba(0,0,0,0.85)]">
        {/* Main Monochrome Broadcast HUD Bar (60% Black / 30% White / 10% Accent) */}
        <div className="flex-1 h-[102px] flex items-stretch bg-[#09090B] border-b border-white/30 overflow-hidden">
          {/* Blue Team Logo Box */}
          <div className="w-[92px] h-full shrink-0 bg-[#000000] border-r border-white/20 p-2 flex items-center justify-center relative">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[#3B82F6]" />
            <SafeImage
              src={scoreboard.blueTeam.logo}
              alt={scoreboard.blueTeam.name}
              className="w-full h-full object-contain"
              fallbackNode={
                <span className="font-display font-bold text-[30px] tracking-wider uppercase text-white/75">
                  {(scoreboard.blueTeam.shortName || scoreboard.blueTeam.name || "BLU").slice(0, 3)}
                </span>
              }
            />
          </div>

          {/* Center Stack (Upper 62px Stats + Kills | Lower 40px Names + Series + Timer) */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* UPPER ROW (62px) */}
            <div className="h-[62px] flex items-stretch border-b border-white/20">
              {/* Blue Objective & Gold Stats */}
              <div className="flex-1 flex items-center justify-evenly px-2 bg-[#111113]">
                <StatBadge
                  iconSrc="/assets/Other/lord.png"
                  value={scoreboard.blue.lords}
                  label="Blue Lords"
                />
                <StatBadge
                  iconSrc="/assets/Other/turtle.png"
                  value={scoreboard.blue.turtles}
                  label="Blue Turtles"
                />
                <StatBadge
                  iconSrc="/assets/Other/tower.png"
                  value={scoreboard.blue.turrets}
                  label="Blue Turrets"
                />
                <StatBadge
                  iconSrc="/assets/Other/gold.png"
                  value={blueGold}
                  label="Blue Gold"
                  highlight
                />
              </div>

              {/* Center Kill Score Plate (196px) */}
              <div className="w-[196px] shrink-0 flex items-center justify-between px-4 bg-[#000000] border-x border-white/25">
                <div className="flex flex-col items-center">
                  <span className="font-display font-bold text-[46px] leading-none tracking-wider text-white tabular-nums">
                    {scoreboard.blue.kills}
                  </span>
                  <span className="w-6 h-[2px] bg-[#3B82F6] mt-0.5" />
                </div>
                <span className="font-display font-bold text-[14px] tracking-widest text-white/45">
                  VS
                </span>
                <div className="flex flex-col items-center">
                  <span className="font-display font-bold text-[46px] leading-none tracking-wider text-white tabular-nums">
                    {scoreboard.red.kills}
                  </span>
                  <span className="w-6 h-[2px] bg-[#EF4444] mt-0.5" />
                </div>
              </div>

              {/* Red Objective & Gold Stats (Mirrored) */}
              <div className="flex-1 flex items-center justify-evenly px-2 bg-[#111113]">
                <StatBadge
                  iconSrc="/assets/Other/gold.png"
                  value={redGold}
                  label="Red Gold"
                  highlight
                />
                <StatBadge
                  iconSrc="/assets/Other/tower.png"
                  value={scoreboard.red.turrets}
                  label="Red Turrets"
                />
                <StatBadge
                  iconSrc="/assets/Other/turtle.png"
                  value={scoreboard.red.turtles}
                  label="Red Turtles"
                />
                <StatBadge
                  iconSrc="/assets/Other/lord.png"
                  value={scoreboard.red.lords}
                  label="Red Lords"
                />
              </div>
            </div>

            {/* LOWER ROW (40px) */}
            <div className="h-[40px] flex items-stretch">
              {/* Blue Team Name */}
              <div className="relative flex-1 min-w-0 px-3 flex items-center justify-between bg-[#09090B]">
                <div className="flex items-center gap-1.5 shrink-0 mr-2">
                  <span className="w-1.5 h-3.5 bg-[#3B82F6]" />
                  <span className="text-[10px] font-extrabold tracking-[0.2em] uppercase text-white/60">
                    {scoreboard.blueTeam.shortName || "BLU"}
                  </span>
                </div>
                <span className="truncate font-display font-bold text-[25px] leading-none tracking-wider uppercase text-white">
                  {scoreboard.blueTeam.name}
                </span>
              </div>

              {/* Blue Series Score */}
              <div className="relative w-[46px] shrink-0 flex items-center justify-center bg-[#000000] border-x border-white/25">
                <span className="font-display font-bold text-[28px] leading-none text-white tabular-nums">
                  {scoreboard.blueTeam.score}
                </span>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[#3B82F6]" />
              </div>

              {/* Sharp White Match Timer Box with Black Digits (196px) */}
              <div className="w-[196px] shrink-0 bg-white text-black flex flex-col items-center justify-center px-2">
                <span className="font-display font-bold text-[28px] leading-none tracking-[0.1em] tabular-nums">
                  {formatTimer(elapsedSeconds)}
                </span>
                <span className="text-[9px] font-black tracking-[0.22em] uppercase text-black/65 leading-none mt-0.5">
                  GAME {scoreboard.gameNumber} • {scoreboard.matchFormat}
                </span>
              </div>

              {/* Red Series Score */}
              <div className="relative w-[46px] shrink-0 flex items-center justify-center bg-[#000000] border-x border-white/25">
                <span className="font-display font-bold text-[28px] leading-none text-white tabular-nums">
                  {scoreboard.redTeam.score}
                </span>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[#EF4444]" />
              </div>

              {/* Red Team Name */}
              <div className="relative flex-1 min-w-0 px-3 flex items-center justify-between bg-[#09090B]">
                <span className="truncate font-display font-bold text-[25px] leading-none tracking-wider uppercase text-white">
                  {scoreboard.redTeam.name}
                </span>
                <div className="flex items-center gap-1.5 shrink-0 ml-2">
                  <span className="text-[10px] font-extrabold tracking-[0.2em] uppercase text-white/60">
                    {scoreboard.redTeam.shortName || "RED"}
                  </span>
                  <span className="w-1.5 h-3.5 bg-[#EF4444]" />
                </div>
              </div>
            </div>
          </div>

          {/* Red Team Logo Box */}
          <div className="w-[92px] h-full shrink-0 bg-[#000000] border-l border-white/20 p-2 flex items-center justify-center relative">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[#EF4444]" />
            <SafeImage
              src={scoreboard.redTeam.logo}
              alt={scoreboard.redTeam.name}
              className="w-full h-full object-contain"
              fallbackNode={
                <span className="font-display font-bold text-[30px] tracking-wider uppercase text-white/75">
                  {(scoreboard.redTeam.shortName || scoreboard.redTeam.name || "RED").slice(0, 3)}
                </span>
              }
            />
          </div>
        </div>
      </div>

      {/* Optional Under-Minimap Left-Side Banner (top: 348px, cleanly below 337x337 minimap) */}
      {showUnderMinimapBanner && <LeftBannerUnderMinimap banner={banner} />}
    </OverlayViewport>
  );
}
