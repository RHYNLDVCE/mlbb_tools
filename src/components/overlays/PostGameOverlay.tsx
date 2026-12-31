"use client";

import React, { useEffect, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_POSTGAME_STATE,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import type {
  HeroSlot,
  LaneRole,
  PlayerPostGameStats,
  PostGameState,
} from "@/types/tournament";

export interface PostGameOverlayProps {
  data?: PostGameState;
}

function formatGold(gold: number): string {
  if (!Number.isFinite(gold)) return "0";
  if (gold > 9999) {
    return `${(gold / 1000).toFixed(2)}k`;
  }
  return gold.toLocaleString("en-US");
}

function resolveItemImg(name: string): string | null {
  if (!name || name === "idle" || name === "none") return null;
  if (name.startsWith("/") || name.startsWith("http") || name.startsWith("data:")) {
    return name;
  }
  return `/assets/Itemandspell/${name}.png`;
}

function resolveHeroImg(hero: string, heroImg: string): string | null {
  if (heroImg) return heroImg;
  if (!hero) return null;
  const slug = hero.toLowerCase().replace(/[^a-z0-9]/g, "");
  return slug ? `/assets/HeroPick/${slug}.png` : null;
}

function resolveLaneImg(lane: LaneRole): string | null {
  if (!lane || lane === "none") return null;
  return `/assets/lane/${lane}.png`;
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

function PlayerRow({
  player,
  side,
  isMvp,
}: {
  player: PlayerPostGameStats;
  side: "blue" | "red";
  isMvp: boolean;
}) {
  const isBlue = side === "blue";
  const heroSrc = resolveHeroImg(player.hero, player.heroImg);
  const spellSrc = resolveItemImg(player.spell);
  const laneSrc = resolveLaneImg(player.lane);
  const kdaText =
    player.kda && player.kda.trim().length > 0
      ? player.kda
      : `${player.kills}/${player.deaths}/${player.assists}`;
  const items = Array.from({ length: 6 }, (_, i) => player.items?.[i] ?? "");

  const rowBorder = isMvp ? "border-white" : "border-white/20";
  const teamStripe = isBlue ? "bg-[#3B82F6]" : "bg-[#EF4444]";

  const heroBlock = (
    <div className="relative h-[108px] w-[108px] shrink-0 overflow-hidden border border-white/25 bg-[#000000]">
      {heroSrc ? (
        <SafeImg
          src={heroSrc}
          alt={player.hero || player.name}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs font-semibold uppercase tracking-wider text-white/35">
          NO HERO
        </div>
      )}
      {laneSrc && (
        <div
          className={`absolute top-1 ${
            isBlue ? "left-1" : "right-1"
          } flex h-6 w-6 items-center justify-center bg-black/85 p-0.5 border border-white/20`}
        >
          <SafeImg src={laneSrc} alt={player.lane} className="h-full w-full object-contain" />
        </div>
      )}
      <div
        className={`absolute bottom-1 ${
          isBlue ? "right-1" : "left-1"
        } bg-black/90 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-white border border-white/35`}
      >
        LV.{player.level}
      </div>
      {isMvp && (
        <div className="absolute inset-x-0 top-0 bg-white py-0.5 text-center text-[10px] font-black tracking-[0.22em] text-black">
          MVP
        </div>
      )}
    </div>
  );

  const infoBlock = (
    <div
      className={`flex min-w-0 flex-1 flex-col justify-center ${
        isBlue ? "items-start text-left" : "items-end text-right"
      }`}
    >
      <div className="flex items-center gap-2 max-w-full">
        <span
          className="truncate text-[28px] leading-none font-bold uppercase tracking-wide text-white"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {player.name || "PLAYER"}
        </span>
      </div>
      <span className="mt-0.5 truncate text-xs font-semibold uppercase tracking-[0.18em] text-white/55">
        {player.hero || "—"}
      </span>
      <div
        className={`mt-2 flex items-center gap-4 ${
          isBlue ? "flex-row" : "flex-row-reverse"
        }`}
      >
        <div className="flex flex-col">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-white/50">
            K / D / A
          </span>
          <span
            className="text-[28px] leading-none font-bold tracking-wider text-white"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {kdaText}
          </span>
        </div>
        <div className="h-7 w-px bg-white/20" />
        <div className="flex flex-col">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-white/50">
            GOLD
          </span>
          <div className="flex items-center gap-1">
            <SafeImg
              src="/assets/Other/gold.png"
              alt="Gold"
              className="h-4 w-4 object-contain"
            />
            <span
              className="text-[26px] leading-none font-bold tracking-wide text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {formatGold(player.gold)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const spellAndItemsBlock = (
    <div
      className={`flex shrink-0 items-center gap-3 ${
        isBlue ? "flex-row" : "flex-row-reverse"
      }`}
    >
      <div className="flex h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#000000]">
        {spellSrc ? (
          <SafeImg
            src={spellSrc}
            alt={player.spell}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-[9px] font-bold uppercase text-white/35">SP</span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {items.map((item, idx) => {
          const itemSrc = resolveItemImg(item);
          return (
            <div
              key={`${player.id}-item-${idx}`}
              className="flex h-[48px] w-[48px] items-center justify-center overflow-hidden border border-white/20 bg-[#000000]"
            >
              {itemSrc ? (
                <SafeImg
                  src={itemSrc}
                  alt={item}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-[2px] w-3 bg-white/15" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className={`relative flex h-[138px] items-center gap-4 overflow-hidden border bg-[#0A0A0A] px-4 ${rowBorder} ${
        isBlue ? "flex-row" : "flex-row-reverse"
      }`}
    >
      <div
        className={`absolute inset-y-0 ${
          isBlue ? "left-0" : "right-0"
        } w-[3px] ${teamStripe}`}
      />
      {heroBlock}
      {infoBlock}
      {spellAndItemsBlock}
    </div>
  );
}

function CenterStatRow({
  label,
  icon,
  blueVal,
  redVal,
  blueDisplay,
  redDisplay,
}: {
  label: string;
  icon: string;
  blueVal: number;
  redVal: number;
  blueDisplay: string;
  redDisplay: string;
}) {
  const total = Math.max(1, blueVal + redVal);
  const bluePct = blueVal === 0 && redVal === 0 ? 50 : (blueVal / total) * 100;

  return (
    <div className="flex flex-col gap-2 border border-white/20 bg-[#121212] px-4 py-3">
      <div className="flex items-center justify-between">
        <span
          className="text-[32px] leading-none font-bold tracking-wide text-white"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {blueDisplay}
        </span>
        <div className="flex items-center gap-2">
          <SafeImg src={icon} alt={label} className="h-5 w-5 object-contain" />
          <span className="text-xs font-bold uppercase tracking-[0.22em] text-white/70">
            {label}
          </span>
        </div>
        <span
          className="text-[32px] leading-none font-bold tracking-wide text-white"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {redDisplay}
        </span>
      </div>
      <div className="flex h-[5px] w-full overflow-hidden bg-white/10">
        <div
          className="h-full bg-[#3B82F6] transition-all duration-500"
          style={{ width: `${bluePct}%` }}
        />
        <div
          className="h-full bg-[#EF4444] transition-all duration-500"
          style={{ width: `${100 - bluePct}%` }}
        />
      </div>
    </div>
  );
}

function BanSlot({ ban, side }: { ban: HeroSlot; side: "blue" | "red" }) {
  const src = resolveHeroImg(ban.hero, ban.img);
  return (
    <div className="relative h-[62px] w-[62px] overflow-hidden border border-white/20 bg-[#000000]">
      {src ? (
        <SafeImg
          src={src}
          alt={ban.hero || "Ban"}
          className="h-full w-full object-cover object-top grayscale brightness-75"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-white/30">
          —
        </div>
      )}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] ${
          side === "blue" ? "bg-[#3B82F6]" : "bg-[#EF4444]"
        }`}
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-[2px] w-[125%] -rotate-45 bg-[#EF4444]/85" />
      </div>
    </div>
  );
}

export function PostGameOverlay({ data }: PostGameOverlayProps) {
  const { state } = useRealtimeState();
  const postgame = data ?? state?.postgame ?? DEFAULT_POSTGAME_STATE;

  const { blueTeam, redTeam, winner, gameNumber, duration, tournamentName, mvpPlayerId } =
    postgame;

  const blueTotalGold =
    blueTeam.totalGold > 0
      ? blueTeam.totalGold
      : blueTeam.players.reduce((sum, p) => sum + (p.gold || 0), 0);
  const redTotalGold =
    redTeam.totalGold > 0
      ? redTeam.totalGold
      : redTeam.players.reduce((sum, p) => sum + (p.gold || 0), 0);

  const blueTotalKills =
    blueTeam.totalKills > 0
      ? blueTeam.totalKills
      : blueTeam.players.reduce((sum, p) => sum + (p.kills || 0), 0);
  const redTotalKills =
    redTeam.totalKills > 0
      ? redTeam.totalKills
      : redTeam.players.reduce((sum, p) => sum + (p.kills || 0), 0);

  const blueBans: HeroSlot[] = Array.from({ length: 5 }, (_, i) => {
    const slot = blueTeam.bans?.[i];
    if (slot && (slot.hero || slot.img)) return slot;
    const p = blueTeam.players?.[i];
    return { hero: p?.banHero ?? "", img: p?.banHeroImg ?? "" };
  });

  const redBans: HeroSlot[] = Array.from({ length: 5 }, (_, i) => {
    const slot = redTeam.bans?.[i];
    if (slot && (slot.hero || slot.img)) return slot;
    const p = redTeam.players?.[i];
    return { hero: p?.banHero ?? "", img: p?.banHeroImg ?? "" };
  });

  return (
    <OverlayViewport>
      <div className="relative h-[1080px] w-[1920px] overflow-hidden bg-[#000000] text-white select-none">
        {/* Clean 60-30-10 Monochrome Architectural Broadcast Grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, #DCE0E6 0px, #DCE0E6 1px, transparent 1px, transparent 28px)",
          }}
        />

        {/* Main Content */}
        <div className="relative z-10 flex h-full flex-col px-10 py-7">
          {/* UPPER HEADER (196px) */}
          <header className="relative grid h-[196px] grid-cols-[1fr_420px_1fr] items-center gap-6 overflow-hidden border border-white/25 bg-[#0A0A0A] px-8">
            {/* Razor-thin top team stripes */}
            <div className="pointer-events-none absolute left-0 top-0 h-[3px] w-1/2 bg-[#3B82F6]" />
            <div className="pointer-events-none absolute right-0 top-0 h-[3px] w-1/2 bg-[#EF4444]" />

            {/* Blue Team Header */}
            <div className="flex items-center gap-6">
              <div className="flex flex-col items-center gap-2">
                {winner !== "none" ? (
                  <span
                    className={`px-4 py-1 text-lg font-black uppercase tracking-[0.22em] ${
                      winner === "blue"
                        ? "bg-[#3B82F6] text-white"
                        : "border border-white/20 bg-[#121212] text-white/45"
                    }`}
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {winner === "blue" ? "VICTORY" : "DEFEAT"}
                  </span>
                ) : (
                  <span className="border border-white/25 border-l-[3px] border-l-[#3B82F6] bg-[#121212] px-3 py-0.5 text-xs font-bold uppercase tracking-[0.22em] text-white">
                    BLUE SIDE
                  </span>
                )}
                <div className="relative flex h-[108px] w-[108px] items-center justify-center overflow-hidden border border-white/25 bg-[#121212] p-2">
                  <SafeImg
                    src={blueTeam.logo}
                    alt={blueTeam.name}
                    className="h-full w-full object-contain"
                    fallbackNode={
                      <span
                        className="text-[36px] leading-none font-bold uppercase tracking-wider text-white/75"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {(blueTeam.shortName || blueTeam.name || "BLU").slice(0, 3)}
                      </span>
                    }
                  />
                  <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#3B82F6]" />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-white/60">
                  <span className="h-3 w-[3px] bg-[#3B82F6]" />
                  {blueTeam.shortName || "BLUE"}
                </div>
                <h2
                  className="truncate text-[64px] leading-none font-bold uppercase tracking-wider text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {blueTeam.name}
                </h2>
                <div className="mt-2 flex items-center gap-4">
                  <span className="border border-white/25 bg-[#121212] px-3 py-1 text-sm font-bold uppercase tracking-widest text-white">
                    SERIES: {blueTeam.score}
                  </span>
                  <span className="text-sm font-semibold uppercase tracking-widest text-white/65">
                    KILLS:{" "}
                    <strong className="text-white text-lg">{blueTotalKills}</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Center Match Meta */}
            <div className="flex flex-col items-center justify-center border-x border-white/20 px-6 text-center">
              <span className="text-xs font-bold uppercase tracking-[0.35em] text-white/60">
                {tournamentName || "MLBB CHAMPIONSHIP"}
              </span>
              <h1
                className="mt-2 bg-white px-7 py-1 text-[64px] leading-none font-bold uppercase tracking-[0.12em] text-black"
                style={{ fontFamily: "var(--font-display)" }}
              >
                GAME {gameNumber}
              </h1>
              <div className="mt-2.5 flex items-center gap-3 border border-white/25 bg-[#121212] px-5 py-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/60">
                  DURATION
                </span>
                <span
                  className="text-[26px] leading-none font-bold tracking-widest text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {duration || "00:00"}
                </span>
              </div>
            </div>

            {/* Red Team Header (Mirrored) */}
            <div className="flex flex-row-reverse items-center gap-6">
              <div className="flex flex-col items-center gap-2">
                {winner !== "none" ? (
                  <span
                    className={`px-4 py-1 text-lg font-black uppercase tracking-[0.22em] ${
                      winner === "red"
                        ? "bg-[#EF4444] text-white"
                        : "border border-white/20 bg-[#121212] text-white/45"
                    }`}
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {winner === "red" ? "VICTORY" : "DEFEAT"}
                  </span>
                ) : (
                  <span className="border border-white/25 border-r-[3px] border-r-[#EF4444] bg-[#121212] px-3 py-0.5 text-xs font-bold uppercase tracking-[0.22em] text-white">
                    RED SIDE
                  </span>
                )}
                <div className="relative flex h-[108px] w-[108px] items-center justify-center overflow-hidden border border-white/25 bg-[#121212] p-2">
                  <SafeImg
                    src={redTeam.logo}
                    alt={redTeam.name}
                    className="h-full w-full object-contain"
                    fallbackNode={
                      <span
                        className="text-[36px] leading-none font-bold uppercase tracking-wider text-white/75"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {(redTeam.shortName || redTeam.name || "RED").slice(0, 3)}
                      </span>
                    }
                  />
                  <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#EF4444]" />
                </div>
              </div>

              <div className="min-w-0 flex-1 text-right">
                <div className="flex items-center justify-end gap-2 text-xs font-bold uppercase tracking-[0.28em] text-white/60">
                  {redTeam.shortName || "RED"}
                  <span className="h-3 w-[3px] bg-[#EF4444]" />
                </div>
                <h2
                  className="truncate text-[64px] leading-none font-bold uppercase tracking-wider text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {redTeam.name}
                </h2>
                <div className="mt-2 flex items-center justify-end gap-4">
                  <span className="text-sm font-semibold uppercase tracking-widest text-white/65">
                    KILLS:{" "}
                    <strong className="text-white text-lg">{redTotalKills}</strong>
                  </span>
                  <span className="border border-white/25 bg-[#121212] px-3 py-1 text-sm font-bold uppercase tracking-widest text-white">
                    SERIES: {redTeam.score}
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* LOWER 3-COLUMN LAYOUT */}
          <div className="mt-6 grid flex-1 grid-cols-[710px_1fr_710px] gap-6">
            {/* Blue 5 Players */}
            <div className="flex flex-col justify-between gap-3">
              {blueTeam.players.slice(0, 5).map((player) => (
                <PlayerRow
                  key={player.id}
                  player={player}
                  side="blue"
                  isMvp={Boolean(mvpPlayerId && mvpPlayerId === player.id)}
                />
              ))}
            </div>

            {/* Center Team Totals & Banned Heroes */}
            <div className="flex flex-col justify-between border border-white/20 bg-[#0A0A0A] p-5">
              {/* Kill Headline */}
              <div className="relative flex items-center justify-between overflow-hidden border border-white/25 bg-[#121212] px-6 py-3">
                <div className="absolute inset-y-0 left-0 w-[3px] bg-[#3B82F6]" />
                <div className="absolute inset-y-0 right-0 w-[3px] bg-[#EF4444]" />
                <span
                  className="text-[54px] leading-none font-bold text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {blueTotalKills}
                </span>
                <div className="flex flex-col items-center">
                  <span className="bg-white px-3 py-0.5 text-[11px] font-black uppercase tracking-[0.26em] text-black">
                    TOTAL KILLS
                  </span>
                  <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/50">
                    TEAM SUMMARY
                  </span>
                </div>
                <span
                  className="text-[54px] leading-none font-bold text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {redTotalKills}
                </span>
              </div>

              {/* 4 Objective Rows */}
              <div className="flex flex-col gap-3">
                <CenterStatRow
                  label="TOTAL GOLD"
                  icon="/assets/Other/gold.png"
                  blueVal={blueTotalGold}
                  redVal={redTotalGold}
                  blueDisplay={formatGold(blueTotalGold)}
                  redDisplay={formatGold(redTotalGold)}
                />
                <CenterStatRow
                  label="TURTLES"
                  icon="/assets/Other/turtle.png"
                  blueVal={blueTeam.turtles}
                  redVal={redTeam.turtles}
                  blueDisplay={String(blueTeam.turtles)}
                  redDisplay={String(redTeam.turtles)}
                />
                <CenterStatRow
                  label="LORDS"
                  icon="/assets/Other/lord.png"
                  blueVal={blueTeam.lords}
                  redVal={redTeam.lords}
                  blueDisplay={String(blueTeam.lords)}
                  redDisplay={String(redTeam.lords)}
                />
                <CenterStatRow
                  label="TURRETS"
                  icon="/assets/Other/tower.png"
                  blueVal={blueTeam.turrets}
                  redVal={redTeam.turrets}
                  blueDisplay={String(blueTeam.turrets)}
                  redDisplay={String(redTeam.turrets)}
                />
              </div>

              {/* 10 Mini Banned Heroes */}
              <div className="border border-white/20 bg-[#121212] p-4">
                <div className="mb-3 text-center text-xs font-bold uppercase tracking-[0.3em] text-white/65">
                  BANNED HEROES
                </div>
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    {blueBans.map((ban, idx) => (
                      <BanSlot key={`blue-ban-${idx}`} ban={ban} side="blue" />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {redBans.map((ban, idx) => (
                      <BanSlot key={`red-ban-${idx}`} ban={ban} side="red" />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Red 5 Players (Mirrored) */}
            <div className="flex flex-col justify-between gap-3">
              {redTeam.players.slice(0, 5).map((player) => (
                <PlayerRow
                  key={player.id}
                  player={player}
                  side="red"
                  isMvp={Boolean(mvpPlayerId && mvpPlayerId === player.id)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </OverlayViewport>
  );
}
