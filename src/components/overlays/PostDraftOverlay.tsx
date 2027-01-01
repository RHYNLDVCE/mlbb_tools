"use client";

import React, { useEffect, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_POSTDRAFT_STATE,
  resolvePlayerPhotoOrTeamLogo,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import type {
  LaneRole,
  PlayerDraftSlot,
  PostDraftState,
  Side,
} from "@/types/tournament";

export interface PostDraftOverlayProps {
  data?: PostDraftState;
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

function getHeroImgSrc(hero: string, explicitImg?: string): string {
  if (explicitImg) return explicitImg;
  if (!hero) return "";
  const slug = hero.toLowerCase().replace(/[^a-z0-9]/g, "");
  return slug ? `/assets/HeroPick/${slug}.png` : "";
}

function getLaneIconSrc(lane: LaneRole): string {
  if (!lane || lane === "none") return "";
  return `/assets/lane/${lane}.png`;
}

function getSpellIconSrc(spell?: string): string {
  if (!spell) return "";
  return `/assets/Itemandspell/${encodeURIComponent(spell)}.png`;
}

function getVerticalIgnSizeClass(name?: string): string {
  const len = (name ?? "").trim().length;
  if (len >= 17) return "text-[11px] tracking-[0.02em]";
  if (len >= 14) return "text-[13px] tracking-[0.03em]";
  if (len >= 10) return "text-[16px] tracking-[0.04em]";
  return "text-[21px] tracking-[0.06em]";
}

function ShowcaseCard({
  slot,
  index,
  side,
  teamLogo,
  showLanes,
  showPlayerPhotos,
}: {
  slot: PlayerDraftSlot;
  index: number;
  side: Side;
  teamLogo?: string;
  showLanes: boolean;
  showPlayerPhotos: boolean;
}) {
  const isBlue = side === "blue";
  const heroImg = getHeroImgSrc(slot.hero, slot.heroImg);
  const laneIcon = getLaneIconSrc(slot.lane);
  const spellIcon = getSpellIconSrc(slot.spell);
  const resolvedPhoto = resolvePlayerPhotoOrTeamLogo(slot.photo, teamLogo);
  const showPhotoLayer = showPlayerPhotos && Boolean(resolvedPhoto.src);

  return (
    <div className="relative w-[176px] h-[300px] shrink-0 overflow-hidden border-2 border-white/85 bg-[#09090B] shadow-[0_12px_28px_rgba(0,0,0,0.85)]">
      {/* Precision 3px top team accent bar (10% accent) */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] z-40 ${
          isBlue ? "bg-[#3B82F6]" : "bg-[#EF4444]"
        }`}
      />

      {/* Layer 1: Hero Splash Art (z-10) */}
      <div className="absolute inset-0 z-10 bg-[#111113]">
        {heroImg ? (
          <SafeImage
            src={heroImg}
            alt={slot.hero}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="font-display font-bold text-[56px] text-white/15">
              P{index + 1}
            </span>
          </div>
        )}
      </div>

      {/* Pure monochrome vignette */}
      <div
        className="pointer-events-none absolute inset-0 z-[15]"
        style={{
          background:
            "linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.22) 48%, rgba(0,0,0,0.35) 100%)",
        }}
      />

      {/* Layer 2: Player Cutout Photo or Team Logo Fallback (bottom 68%, z-20) */}
      {showPhotoLayer && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[68%] z-20 flex justify-center overflow-hidden ${
            resolvedPhoto.isTeamLogo ? "items-center p-5 pb-10" : "items-end"
          }`}
        >
          <SafeImage
            src={resolvedPhoto.src}
            alt={slot.name}
            className={
              resolvedPhoto.isTeamLogo
                ? "w-full h-full object-contain object-center drop-shadow-[0_6px_14px_rgba(0,0,0,0.9)]"
                : "w-full h-full object-contain object-bottom drop-shadow-[0_6px_14px_rgba(0,0,0,0.9)]"
            }
          />
        </div>
      )}

      {/* Layer 3: Vertical Player Nickname — Gold & top-to-bottom single column (z-30) */}
      <div
        className={`pointer-events-none absolute top-[10px] bottom-[32px] z-30 flex items-start ${
          isBlue ? "left-[7px]" : "right-[7px]"
        }`}
      >
        <span
          style={{
            writingMode: "vertical-lr",
            textOrientation: "upright",
            textShadow:
              "0 2px 6px rgba(0,0,0,1), 0 0 4px rgba(0,0,0,1), 1px 1px 0 #000, -1px -1px 0 #000",
          }}
          className={`max-h-full overflow-hidden whitespace-nowrap rounded-sm bg-black/45 px-1 py-1 font-display font-extrabold leading-none uppercase text-[#FACC15] ${getVerticalIgnSizeClass(
            slot.name || `PLAYER ${index + 1}`
          )}`}
        >
          {slot.name || `PLAYER ${index + 1}`}
        </span>
      </div>

      {/* Layer 4: Lane & Battle Spell Icon Badges */}
      {((showLanes && laneIcon) || spellIcon) && (
        <div
          className={`absolute top-[14px] z-30 flex flex-col items-center gap-1.5 ${
            isBlue ? "right-[14px]" : "left-[14px]"
          }`}
        >
          {showLanes && laneIcon && (
            <div className="w-[44px] h-[44px] flex items-center justify-center bg-[#09090B]/95 border border-[#EAB308]/75 shadow-[0_4px_14px_rgba(0,0,0,0.9),inset_0_0_10px_rgba(234,179,8,0.18)]">
              <div
                role="img"
                aria-label={slot.lane}
                className="w-[28px] h-[28px] drop-shadow-[0_1px_4px_rgba(234,179,8,0.55)]"
                style={{
                  background:
                    "linear-gradient(180deg, #FEF08A 0%, #FACC15 50%, #CA8A04 100%)",
                  WebkitMaskImage: `url("${laneIcon}")`,
                  maskImage: `url("${laneIcon}")`,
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
          {spellIcon && (
            <div
              className="w-[36px] h-[36px] rounded-full overflow-hidden flex items-center justify-center bg-[#09090B]/90 border border-white/60 shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
              title={slot.spell}
            >
              <SafeImage
                src={spellIcon}
                alt={slot.spell || "Spell"}
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>
      )}

      {/* High-Contrast Crisp White Bottom Hero Strip (30% Secondary) */}
      <div className="absolute inset-x-0 bottom-0 z-30 h-[28px] px-2 flex items-center justify-center bg-white text-black border-t border-black/15">
        <span className="truncate font-display font-bold text-[18px] tracking-[0.12em] uppercase leading-none">
          {slot.hero || "TBD"}
        </span>
      </div>
    </div>
  );
}

export function PostDraftOverlay({ data }: PostDraftOverlayProps) {
  const { state } = useRealtimeState();
  const postdraft = data ?? state?.postdraft ?? DEFAULT_POSTDRAFT_STATE;
  const draft = state?.draft;

  // Sync teams and picks from live draft when enabled
  const blueTeam =
    postdraft.syncFromDraft && draft ? draft.blueTeam : postdraft.blueTeam;
  const redTeam =
    postdraft.syncFromDraft && draft ? draft.redTeam : postdraft.redTeam;
  const bluePicks = (
    postdraft.syncFromDraft && draft ? draft.bluePicks : postdraft.bluePicks
  ).slice(0, 5);
  const redPicks = (
    postdraft.syncFromDraft && draft ? draft.redPicks : postdraft.redPicks
  ).slice(0, 5);

  return (
    <OverlayViewport>
      {/* Transparent 1920x1080 Broadcast Stage */}
      <div className="relative w-[1920px] h-[1080px] flex flex-col items-center justify-center overflow-hidden bg-transparent">
        {/* Top Matchup Header Banner */}
        <div className="relative z-10 w-[1840px] px-10 py-5 mb-8 flex items-center justify-between bg-[#09090B]/95 border border-white/25 shadow-[0_16px_48px_rgba(0,0,0,0.85)]">
          {/* Blue Team Identity */}
          <div className="flex items-center gap-5 w-[680px]">
            <div className="relative w-24 h-24 bg-[#09090B] border border-white/35 p-2.5 flex items-center justify-center shrink-0">
              <div className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[#3B82F6]" />
              <SafeImage
                src={blueTeam.logo}
                alt={blueTeam.name}
                className="w-full h-full object-contain"
                fallbackNode={
                  <span className="font-display font-bold text-[34px] tracking-wider uppercase text-white/75">
                    {(blueTeam.shortName || blueTeam.name || "BLU").slice(0, 3)}
                  </span>
                }
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-[3px] h-3.5 bg-[#3B82F6]" />
                <span className="text-xs font-extrabold tracking-[0.28em] uppercase text-white/70">
                  BLUE SIDE LINEUP
                </span>
              </div>
              <h1 className="truncate font-display font-bold text-[58px] leading-none tracking-wider uppercase text-white mt-1">
                {blueTeam.name}
              </h1>
            </div>
          </div>

          {/* Center Title */}
          <div className="flex flex-col items-center text-center px-6">
            <span className="font-display font-bold text-[30px] tracking-[0.14em] uppercase text-white">
              {postdraft.title || "DRAFT SHOWCASE"}
            </span>
            <span className="mt-2 px-5 py-1 bg-white text-black text-xs font-black tracking-[0.26em] uppercase">
              {postdraft.subtitle || "MATCH LINEUP"}
            </span>
          </div>

          {/* Red Team Identity */}
          <div className="flex items-center justify-end gap-5 w-[680px]">
            <div className="min-w-0 text-right">
              <div className="flex items-center justify-end gap-2">
                <span className="text-xs font-extrabold tracking-[0.28em] uppercase text-white/70">
                  RED SIDE LINEUP
                </span>
                <span className="w-[3px] h-3.5 bg-[#EF4444]" />
              </div>
              <h1 className="truncate font-display font-bold text-[58px] leading-none tracking-wider uppercase text-white mt-1">
                {redTeam.name}
              </h1>
            </div>
            <div className="relative w-24 h-24 bg-[#09090B] border border-white/35 p-2.5 flex items-center justify-center shrink-0">
              <div className="pointer-events-none absolute inset-y-0 right-0 w-[3px] bg-[#EF4444]" />
              <SafeImage
                src={redTeam.logo}
                alt={redTeam.name}
                className="w-full h-full object-contain"
                fallbackNode={
                  <span className="font-display font-bold text-[34px] tracking-wider uppercase text-white/75">
                    {(redTeam.shortName || redTeam.name || "RED").slice(0, 3)}
                  </span>
                }
              />
            </div>
          </div>
        </div>

        {/* 1920 x 340 Horizontal Showcase Strip */}
        <div className="relative z-10 w-[1920px] h-[340px] flex items-center justify-center bg-[#09090B]/95 border-y border-white/30 shadow-[0_24px_60px_rgba(0,0,0,0.9)]">
          {/* Top & Bottom 2px precision split team edge rules */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] flex">
            <div className="flex-1 bg-[#3B82F6]" />
            <div className="w-[140px] bg-white" />
            <div className="flex-1 bg-[#EF4444]" />
          </div>
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] flex">
            <div className="flex-1 bg-[#3B82F6]" />
            <div className="w-[140px] bg-white" />
            <div className="flex-1 bg-[#EF4444]" />
          </div>

          {/* 5 Blue Cards (880px) + 140px Center Gap + 5 Red Cards (880px) = 1900px centered */}
          <div className="flex items-center">
            {/* Blue 5 Cards */}
            <div className="flex items-center">
              {bluePicks.map((slot, idx) => (
                <ShowcaseCard
                  key={`pd-blue-${idx}`}
                  slot={slot}
                  index={idx}
                  side="blue"
                  teamLogo={blueTeam.logo}
                  showLanes={postdraft.showLanes}
                  showPlayerPhotos={postdraft.showPlayerPhotos}
                />
              ))}
            </div>

            {/* 140px Center VS / Score Gap */}
            <div className="w-[140px] h-[300px] flex flex-col items-center justify-center gap-3 shrink-0 px-2 bg-[#000000]">
              <div className="w-[76px] h-[76px] bg-white text-black border-2 border-white flex items-center justify-center">
                <span className="font-display font-bold text-[30px] tracking-wider">
                  VS
                </span>
              </div>

              <div className="flex items-center gap-2.5 px-3.5 py-1.5 bg-[#09090B] border border-white/30">
                <span className="font-display font-bold text-[34px] leading-none text-white border-b-2 border-[#3B82F6] pb-0.5 tabular-nums">
                  {blueTeam.score}
                </span>
                <span className="text-white/40 font-bold text-sm">-</span>
                <span className="font-display font-bold text-[34px] leading-none text-white border-b-2 border-[#EF4444] pb-0.5 tabular-nums">
                  {redTeam.score}
                </span>
              </div>

              <SafeImage
                src={draft?.tournamentLogo}
                alt="Tournament"
                className="w-12 h-12 object-contain opacity-90"
              />
            </div>

            {/* Red 5 Cards */}
            <div className="flex items-center">
              {redPicks.map((slot, idx) => (
                <ShowcaseCard
                  key={`pd-red-${idx}`}
                  slot={slot}
                  index={idx}
                  side="red"
                  teamLogo={redTeam.logo}
                  showLanes={postdraft.showLanes}
                  showPlayerPhotos={postdraft.showPlayerPhotos}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </OverlayViewport>
  );
}
