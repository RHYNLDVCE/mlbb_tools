"use client";

import React, { useEffect, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_MVP_STATE,
  resolvePlayerPhotoOrTeamLogo,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import type { LaneRole, MvpState } from "@/types/tournament";

export interface MvpOverlayProps {
  data?: MvpState;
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

export function MvpOverlay({ data }: MvpOverlayProps) {
  const { state } = useRealtimeState({ enabled: !data });
  const mvp = data ?? state?.mvp ?? DEFAULT_MVP_STATE;

  const isBlue = mvp.side === "blue";
  const accentHex = isBlue ? "#3B82F6" : "#EF4444";

  const heroSrc = resolveHeroImg(mvp.hero, mvp.heroImg);
  const resolvedPlayerImg = resolvePlayerPhotoOrTeamLogo(
    mvp.playerPhoto,
    mvp.teamLogo
  );
  const spellSrc = resolveItemImg(mvp.spell);
  const laneSrc = resolveLaneImg(mvp.lane);
  const kdaDisplay =
    mvp.kda && mvp.kda.trim().length > 0
      ? mvp.kda
      : `${mvp.kills}/${mvp.deaths}/${mvp.assists}`;
  const items = Array.from({ length: 6 }, (_, i) => mvp.items?.[i] ?? "");

  return (
    <OverlayViewport>
      <div
        className={`relative h-[1080px] w-[1920px] overflow-hidden bg-transparent text-white select-none transition-opacity duration-500 ${
          mvp.visible ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Main Split Layout: Left 55% Skewed Broadcast Panel | Right 45% Player Cutout */}
        <div className="relative z-10 flex h-full w-full items-stretch">
          {/* LEFT 55% — SKEWED MONOCHROME PANEL */}
          <div className="relative flex w-[55%] items-center justify-center pl-20 pr-8 py-14">
            <div
              className="relative w-full overflow-hidden border border-white/25 bg-[#0A0A0A] px-14 py-12 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
              style={{
                transform: "skewX(-10deg)",
              }}
            >
              {/* Razor-thin 4px accent bar (10% Accent) */}
              <div
                className="absolute left-0 top-0 bottom-0 w-[4px]"
                style={{ backgroundColor: accentHex }}
              />

              {/* Counter-skewed Inner Content */}
              <div
                className="flex flex-col gap-8"
                style={{ transform: "skewX(10deg)" }}
              >
                {/* Top Team & Badge Row */}
                <div className="flex items-center justify-between gap-4 border-b border-white/20 pb-5">
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 items-center justify-center overflow-hidden border border-white/25 bg-[#121212] p-1.5">
                      <SafeImg
                        src={mvp.teamLogo}
                        alt={mvp.teamName}
                        className="h-full w-full object-contain"
                        fallbackNode={
                          <span
                            className="text-[24px] leading-none font-bold uppercase tracking-wider text-white/75"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            {(mvp.teamName || "TM").slice(0, 3)}
                          </span>
                        }
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-white/60">
                        <span
                          className="h-3 w-[3px]"
                          style={{ backgroundColor: accentHex }}
                        />
                        {mvp.side === "blue" ? "BLUE SIDE" : "RED SIDE"}
                      </div>
                      <div
                        className="text-[36px] leading-none font-bold uppercase tracking-wider text-white"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {mvp.teamName || "TEAM"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end">
                    <span className="bg-white px-4 py-1 text-sm font-black uppercase tracking-[0.28em] text-black">
                      {mvp.badge || "MATCH MVP"}
                    </span>
                    <span className="mt-1.5 text-xs font-semibold uppercase tracking-[0.24em] text-white/55">
                      {mvp.title || "MOST VALUABLE PLAYER"}
                    </span>
                  </div>
                </div>

                {/* Hero Frame (130x130) + Huge Nickname & MVP Title */}
                <div className="flex items-center gap-7">
                  <div className="relative h-[130px] w-[130px] shrink-0 overflow-hidden border border-white/40 bg-[#121212]">
                    {heroSrc ? (
                      <SafeImg
                        src={heroSrc}
                        alt={mvp.hero}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-bold uppercase text-white/40">
                        HERO
                      </div>
                    )}
                    {laneSrc && (
                      <div className="absolute left-1.5 top-1.5 flex h-9 w-9 items-center justify-center border border-[#EAB308]/75 bg-[#09090B]/95 p-1.5 shadow-[0_4px_12px_rgba(0,0,0,0.9),inset_0_0_8px_rgba(234,179,8,0.18)]">
                        <div
                          role="img"
                          aria-label={mvp.lane}
                          className="h-full w-full drop-shadow-[0_1px_4px_rgba(234,179,8,0.55)]"
                          style={{
                            background:
                              "linear-gradient(180deg, #FEF08A 0%, #FACC15 50%, #CA8A04 100%)",
                            WebkitMaskImage: `url("${laneSrc}")`,
                            maskImage: `url("${laneSrc}")`,
                            WebkitMaskSize: "contain",
                            maskSize: "contain",
                            WebkitMaskRepeat: "no-repeat",
                            maskRepeat: "no-repeat",
                            WebkitMaskPosition: "center",
                            maskPosition: "center",
                          }}
                        />
                      </div>
                    )}
                    <div className="absolute bottom-1.5 right-1.5 bg-white px-2 py-0.5 text-xs font-black tracking-wider text-black">
                      LV.{mvp.level}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-4">
                      <h1
                        className="truncate text-[88px] leading-[0.9] font-bold uppercase tracking-wide text-white"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {mvp.playerName || "PLAYER"}
                      </h1>
                    </div>
                    <div className="mt-2.5 flex items-center gap-4">
                      <span
                        className="bg-white px-3.5 py-0.5 text-[34px] leading-none font-bold italic uppercase tracking-[0.2em] text-black"
                        style={{
                          fontFamily: "var(--font-display)",
                        }}
                      >
                        MVP
                      </span>
                      <span className="h-5 w-px bg-white/25" />
                      <span className="text-base font-bold uppercase tracking-[0.24em] text-white">
                        {mvp.hero || "HERO"}
                      </span>
                      {mvp.emblem && (
                        <>
                          <span className="h-5 w-px bg-white/25" />
                          <span className="border border-white/25 bg-[#121212] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-widest text-white/85">
                            {mvp.emblem}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* KDA & Gold & Secondary Stat Blocks */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="border border-white/20 bg-[#121212] px-5 py-4">
                    <div className="text-xs font-bold uppercase tracking-[0.26em] text-white/55">
                      K / D / A
                    </div>
                    <div
                      className="mt-1 text-[58px] leading-none font-bold tracking-wider text-white"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {kdaDisplay}
                    </div>
                  </div>

                  <div className="border border-white/20 bg-[#121212] px-5 py-4">
                    <div className="text-xs font-bold uppercase tracking-[0.26em] text-white/55">
                      TOTAL GOLD
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <SafeImg
                        src="/assets/Other/gold.png"
                        alt="Gold"
                        className="h-7 w-7 object-contain"
                      />
                      <span
                        className="text-[54px] leading-none font-bold tracking-wide text-white"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {formatGold(mvp.gold)}
                      </span>
                    </div>
                  </div>

                  <div className="border border-white/20 bg-[#121212] px-5 py-4">
                    <div className="text-xs font-bold uppercase tracking-[0.26em] text-white/55">
                      KILL PART. / DMG
                    </div>
                    <div
                      className="mt-1 text-[44px] leading-none font-bold tracking-wide text-white"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {mvp.killParticipation || "—"}
                    </div>
                    {mvp.damage > 0 && (
                      <div className="mt-1 text-xs font-semibold uppercase tracking-widest text-white/55">
                        {mvp.damage.toLocaleString("en-US")} DMG
                      </div>
                    )}
                  </div>
                </div>

                {/* Battle Spell + 6x 65px Item Boxes */}
                <div className="flex items-center gap-5 pt-2">
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="flex h-[68px] w-[68px] items-center justify-center overflow-hidden rounded-full border-2 border-white/40 bg-[#121212]">
                      {spellSrc ? (
                        <SafeImg
                          src={spellSrc}
                          alt={mvp.spell}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] font-bold uppercase text-white/40">
                          SPELL
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/55">
                      SPELL
                    </span>
                  </div>

                  <div className="h-14 w-px bg-white/20" />

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-3">
                      {items.map((item, idx) => {
                        const itemSrc = resolveItemImg(item);
                        return (
                          <div
                            key={`mvp-item-${idx}`}
                            className="flex h-[65px] w-[65px] items-center justify-center overflow-hidden border border-white/25 bg-[#121212]"
                          >
                            {itemSrc ? (
                              <SafeImg
                                src={itemSrc}
                                alt={item}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="h-[2px] w-3.5 bg-white/15" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/55">
                      FINAL BUILD
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 45% — LARGE PLAYER CUTOUT PHOTO WITH SUBTLE MONOCHROME RING & BOTTOM FADE MASK */}
          <div className="relative flex w-[45%] items-end justify-center overflow-hidden pr-10">
            {/* Subtle Monochrome Ring Accent */}
            <div className="pointer-events-none absolute bottom-24 h-[560px] w-[560px] rounded-full border border-white/15" />
            <div className="pointer-events-none absolute bottom-36 h-[460px] w-[460px] rounded-full border border-white/10" />

            {/* Player Cutout Image (or Team Logo Fallback) */}
            <div
              className={`relative z-10 flex h-[960px] w-full justify-center ${
                resolvedPlayerImg.isTeamLogo ? "items-center p-16" : "items-end"
              }`}
              style={
                resolvedPlayerImg.isTeamLogo
                  ? undefined
                  : {
                      WebkitMaskImage:
                        "linear-gradient(to bottom, black 74%, transparent 100%)",
                      maskImage:
                        "linear-gradient(to bottom, black 74%, transparent 100%)",
                    }
              }
            >
              <SafeImg
                src={resolvedPlayerImg.src || mvp.playerPhoto}
                fallbackSrc={heroSrc ?? "/assets/player/noplayer.png"}
                alt={mvp.playerName}
                className={
                  resolvedPlayerImg.isTeamLogo
                    ? "h-[460px] w-[460px] object-contain object-center drop-shadow-[0_12px_36px_rgba(0,0,0,0.9)]"
                    : "h-full max-h-[940px] w-full object-contain object-bottom drop-shadow-[0_12px_36px_rgba(0,0,0,0.9)]"
                }
              />
            </div>
          </div>
        </div>
      </div>
    </OverlayViewport>
  );
}
