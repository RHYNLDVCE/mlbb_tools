"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import herolistRaw from "@/data/herolist.json";
import { getServerNow, useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_DRAFT_STATE,
  resolvePlayerPhotoOrTeamLogo,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import {
  DRAFT_PHASES,
  type DraftPhaseDefinition,
  type DraftState,
  type HeroSlot,
  type LaneRole,
  type PlayerDraftSlot,
  type Side,
  type TeamInfo,
} from "@/types/tournament";

export interface DraftOverlayProps {
  data?: DraftState;
}

const LANE_LABELS: Record<LaneRole, string> = {
  none: "",
  exp: "EXP",
  junggle: "JUNGLE",
  mid: "MID",
  gold: "GOLD",
  roam: "ROAM",
};

interface PhaseGroupMeta {
  id: string;
  label: string;
  shortLabel: string;
  startIndex: number;
  endIndex: number;
}

const PHASE_GROUPS: readonly PhaseGroupMeta[] = [
  { id: "ban-1", label: "BAN PHASE 1", shortLabel: "BAN 1", startIndex: 0, endIndex: 5 },
  { id: "pick-1", label: "PICK PHASE 1", shortLabel: "PICK 1", startIndex: 6, endIndex: 9 },
  { id: "ban-2", label: "BAN PHASE 2", shortLabel: "BAN 2", startIndex: 10, endIndex: 13 },
  { id: "pick-2", label: "PICK PHASE 2", shortLabel: "PICK 2", startIndex: 14, endIndex: 16 },
  { id: "adjust", label: "ADJUSTMENT", shortLabel: "ADJ", startIndex: 17, endIndex: 17 },
] as const;

function getPhaseGroup(phaseIndex: number): PhaseGroupMeta {
  return (
    PHASE_GROUPS.find(
      (group) => phaseIndex >= group.startIndex && phaseIndex <= group.endIndex
    ) ?? PHASE_GROUPS[PHASE_GROUPS.length - 1]
  );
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
  const [retryCount, setRetryCount] = useState(0);

  const cleanSrc = sanitizeOverlayAssetUrl(src);
  const cleanFallback = sanitizeOverlayAssetUrl(fallbackSrc);

  useEffect(() => {
    setFailed(false);
    setRetryCount(0);
  }, [cleanSrc]);

  const resolvedSrc = !failed && cleanSrc ? cleanSrc : cleanFallback;
  if (!resolvedSrc) return fallbackNode ? <>{fallbackNode}</> : null;

  return (
    <img
      key={`${resolvedSrc}-${retryCount}`}
      src={resolvedSrc}
      alt={alt}
      className={className}
      draggable={false}
      onError={() => {
        if (!failed && retryCount < 2) {
          setTimeout(() => {
            setRetryCount((c) => c + 1);
          }, 800);
        } else if (!failed) {
          setFailed(true);
        }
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

const HERO_VOICE_MAP: Map<string, string> = new Map(
  (herolistRaw as { name: string; voice?: string }[])
    .filter((h) => Boolean(h.name && h.voice))
    .map((h) => [
      h.name.trim().toLowerCase(),
      (h.voice ?? "")
        .replace(/^\/Assets\/Voicelines\//i, "/assets/VoiceLines/")
        .replace(/^\/Assets\//i, "/assets/"),
    ])
);

function playHeroVoiceLine(heroName: string) {
  const mapped = HERO_VOICE_MAP.get(heroName.trim().toLowerCase());
  const slug = heroName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const primarySrc = mapped || (slug ? `/assets/VoiceLines/${slug}.ogg` : "");
  if (!primarySrc) return;

  const audio = new Audio(primarySrc);
  audio.volume = 0.65;
  audio.onerror = () => {
    // Fallback to .mp3 if a custom hero only has an .mp3 voice file
    if (slug && primarySrc.endsWith(".ogg")) {
      const mp3Audio = new Audio(`/assets/VoiceLines/${slug}.mp3`);
      mp3Audio.volume = 0.65;
      mp3Audio.play().catch(() => {});
    }
  };
  audio.play().catch(() => {
    // Ignore browser autoplay restrictions
  });
}

function BanCard({
  slot,
  index,
  side,
  isActive,
}: {
  slot: HeroSlot;
  index: number;
  side: Side;
  isActive: boolean;
}) {
  const heroImg = getHeroImgSrc(slot.hero, slot.img);
  const isBlue = side === "blue";

  return (
    <div
      className={`relative w-[72px] h-[72px] overflow-hidden border transition-all duration-300 bg-[#09090B] ${
        isActive
          ? isBlue
            ? "border-2 border-white shadow-[0_0_26px_rgba(96,165,250,1),0_0_12px_rgba(255,255,255,0.85)] scale-[1.08] z-10"
            : "border-2 border-white shadow-[0_0_26px_rgba(248,113,113,1),0_0_12px_rgba(255,255,255,0.85)] scale-[1.08] z-10"
          : "border-white/25"
      }`}
    >
      {/* Thin precision team edge accent when active */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-30 transition-opacity duration-300 ${
          isActive ? "h-[3px] opacity-100" : "h-[2px] opacity-40"
        } ${isBlue ? "bg-[#60A5FA]" : "bg-[#F87171]"}`}
      />

      {/* Background / Hero art */}
      {heroImg ? (
        <SafeImage
          src={heroImg}
          alt={slot.hero || `Ban ${index + 1}`}
          className="w-full h-full object-cover object-top grayscale contrast-125 brightness-75 transition-transform duration-500"
        />
      ) : (
        <div
          className={`w-full h-full flex flex-col items-center justify-center transition-colors ${
            isActive
              ? isBlue
                ? "bg-[#3B82F6]/35"
                : "bg-[#EF4444]/35"
              : "bg-[#111113]"
          }`}
        >
          <span
            className={`text-[9px] font-bold tracking-[0.22em] uppercase ${
              isActive ? "text-white" : "text-white/40"
            }`}
          >
            BAN
          </span>
          <span
            className={`font-display font-bold text-[22px] leading-none ${
              isActive ? "text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]" : "text-white/30"
            }`}
          >
            0{index + 1}
          </span>
        </div>
      )}

      {/* Hero label when filled (no cross/slash line) */}
      {slot.hero && (
        <>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20" />
          <div className="absolute inset-x-0 bottom-0 px-1 py-0.5 bg-black/90 border-t border-white/20 text-center">
            <span className="block truncate text-[9px] font-bold uppercase tracking-wider text-white">
              {slot.hero}
            </span>
          </div>
        </>
      )}

      {/* Active ban bright pulse indicator */}
      {isActive && (
        <>
          <div
            className={`pointer-events-none absolute inset-0 z-20 animate-pulse border-2 ${
              isBlue
                ? "border-[#93C5FD] bg-[#3B82F6]/20 shadow-[inset_0_0_22px_rgba(96,165,250,0.9)]"
                : "border-[#FCA5A5] bg-[#EF4444]/20 shadow-[inset_0_0_22px_rgba(248,113,113,0.9)]"
            }`}
          />
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 text-center py-[2px] ${
              isBlue
                ? "bg-[#60A5FA] text-black"
                : "bg-[#F87171] text-black"
            }`}
          >
            <span className="block text-[8px] font-black tracking-[0.2em] uppercase leading-none">
              BANNING
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function PickCard({
  slot,
  index,
  side,
  isActive,
  teamLogo,
}: {
  slot: PlayerDraftSlot;
  index: number;
  side: Side;
  isActive: boolean;
  teamLogo?: string;
}) {
  const isBlue = side === "blue";
  const heroImg = getHeroImgSrc(slot.hero, slot.heroImg);
  const laneIcon = getLaneIconSrc(slot.lane);
  const spellIcon = getSpellIconSrc(slot.spell);
  const prePickVisual = resolvePlayerPhotoOrTeamLogo(slot.photo, teamLogo);

  return (
    <div className="relative w-[145px] h-[275px] flex flex-col overflow-hidden border-r last:border-r-0 border-white/15 bg-[#09090B]">
      {/* Hero Art Frame (145 x 227) */}
      <div className="relative w-full h-[227px] overflow-hidden bg-[#0A0A0A]">
        {/* Clean 60-30-10 Monochrome Diagonal Broadcast Texture */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 1px, transparent 1px, transparent 12px)",
          }}
        />

        {/* Picked Hero Splash, or Player Photo / Team Logo before pick */}
        {heroImg ? (
          <SafeImage
            src={heroImg}
            alt={slot.hero}
            className="relative z-10 w-full h-full object-cover object-top transition-all duration-500"
          />
        ) : prePickVisual.src ? (
          <div className="relative z-10 w-full h-full flex items-center justify-center">
            <SafeImage
              src={prePickVisual.src}
              alt={slot.name || `Player ${index + 1}`}
              className={
                prePickVisual.isTeamLogo
                  ? "w-[88px] h-[88px] object-contain opacity-80 drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]"
                  : "w-full h-full object-cover object-top opacity-90"
              }
            />
          </div>
        ) : (
          <div className="relative z-10 w-full h-full flex flex-col items-center justify-center">
            <span className="font-display font-bold text-[48px] leading-none text-white/15">
              P{index + 1}
            </span>
            <span className="mt-1 text-[9px] font-bold tracking-[0.26em] uppercase text-white/25">
              {isBlue ? "BLUE" : "RED"} SLOT
            </span>
          </div>
        )}

        {/* Bottom monochrome vignette for hero name */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 z-20 bg-gradient-to-t from-black via-black/50 to-transparent" />

        {/* Lane & Battle Spell Icon Badges */}
        {(laneIcon || spellIcon) && (
          <div
            className={`absolute top-2 z-30 flex flex-col items-center gap-1.5 ${
              isBlue ? "right-2" : "left-2"
            }`}
          >
            {laneIcon && (
              <div className="w-7 h-7 flex items-center justify-center bg-black/90 border border-white/40">
                <SafeImage
                  src={laneIcon}
                  alt={LANE_LABELS[slot.lane]}
                  className="w-5 h-5 object-contain"
                />
              </div>
            )}
            {spellIcon && (
              <div
                className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center bg-black/90 border border-white/60 shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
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

        {/* Hero Name Label */}
        {slot.hero && (
          <div className="absolute inset-x-0 bottom-1.5 z-30 px-2 text-center">
            <span className="block truncate font-display font-bold text-[19px] tracking-[0.08em] uppercase text-white drop-shadow-[0_2px_4px_rgba(0,0,0,1)]">
              {slot.hero}
            </span>
          </div>
        )}

        {/* Active Pick Pulse Glow (10% precision team accent) */}
        {isActive && (
          <>
            <div
              className={`pointer-events-none absolute inset-0 z-30 animate-pulse border-2 ${
                isBlue
                  ? "border-[#3B82F6] shadow-[inset_0_0_24px_rgba(59,130,246,0.55)]"
                  : "border-[#EF4444] shadow-[inset_0_0_24px_rgba(239,68,68,0.55)]"
              }`}
            />
            <div
              className={`absolute top-2 z-30 px-2 py-0.5 bg-white text-black ${
                isBlue
                  ? "left-2 border-l-[3px] border-l-[#3B82F6]"
                  : "right-2 border-r-[3px] border-r-[#EF4444]"
              }`}
            >
              <span className="text-[9px] font-black tracking-[0.18em] uppercase">
                PICKING
              </span>
            </div>
          </>
        )}
      </div>

      {/* Player Namebar (145 x 48) */}
      <div className="relative h-[48px] w-full flex flex-col items-center justify-center px-2 bg-[#09090B] border-t border-white/25">
        <span className="w-full truncate text-center font-display font-bold text-[22px] leading-tight tracking-wider uppercase text-white">
          {slot.name || `PLAYER ${index + 1}`}
        </span>
        {slot.lane !== "none" && (
          <span className="text-[9px] font-bold tracking-[0.22em] uppercase leading-none text-white/60">
            {LANE_LABELS[slot.lane]}
          </span>
        )}
        {/* Minimal 2px bottom precision team edge bar */}
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] ${
            isActive
              ? isBlue
                ? "bg-[#3B82F6]"
                : "bg-[#EF4444]"
              : isBlue
                ? "bg-[#3B82F6]/45"
                : "bg-[#EF4444]/45"
          }`}
        />
      </div>
    </div>
  );
}

function getDraftTeamNameClass(name?: string): string {
  const len = (name ?? "").trim().length;
  if (len > 18) return "text-[18px] leading-[1.08] tracking-wide";
  if (len > 11) return "text-[22px] leading-[1.08] tracking-wide";
  return "text-[28px] leading-none tracking-wider";
}

function formatTeamPhaseLabel(
  phase: DraftPhaseDefinition,
  blueTeam: TeamInfo,
  redTeam: TeamInfo
): string {
  if (phase.action === "adjustment" || phase.side === "both") {
    return phase.label;
  }
  const team = phase.side === "blue" ? blueTeam : redTeam;
  const fallback = phase.side === "blue" ? "BLUE" : "RED";
  const shortLabel = (team.shortName || team.name || fallback)
    .trim()
    .toUpperCase();
  return phase.label.replace(/^(BLUE|RED)\b/i, shortLabel);
}

export function DraftOverlay({ data }: DraftOverlayProps) {
  const { state } = useRealtimeState({ enabled: !data });
  const draft = data ?? state?.draft ?? DEFAULT_DRAFT_STATE;

  const [displaySeconds, setDisplaySeconds] = useState<number>(draft.timer);
  const prevHeroesRef = useRef<string[]>([]);

  // Live smooth countdown timer (synced to server clock to avoid cross-device skew)
  useEffect(() => {
    const computeRemaining = () => {
      if (draft.timerRunning && draft.timerUpdatedAt) {
        const elapsed = Math.max(
          0,
          (getServerNow() - draft.timerUpdatedAt) / 1000
        );
        return Math.max(0, draft.timer - elapsed);
      }
      return Math.max(0, draft.timer);
    };

    setDisplaySeconds(computeRemaining());

    if (!draft.timerRunning) return;
    const interval = setInterval(() => {
      setDisplaySeconds(computeRemaining());
    }, 100);
    return () => clearInterval(interval);
  }, [draft.timer, draft.timerRunning, draft.timerUpdatedAt]);

  // Optional hero voice line playback when a new hero is banned or picked
  useEffect(() => {
    const currentHeroes = [
      ...draft.blueBans.map((b) => b.hero),
      ...draft.redBans.map((b) => b.hero),
      ...draft.bluePicks.map((p) => p.hero),
      ...draft.redPicks.map((p) => p.hero),
    ];

    if (draft.playVoiceLines && prevHeroesRef.current.length > 0) {
      for (let i = 0; i < currentHeroes.length; i++) {
        const hero = currentHeroes[i];
        if (hero && hero !== prevHeroesRef.current[i]) {
          playHeroVoiceLine(hero);
          break;
        }
      }
    }

    prevHeroesRef.current = currentHeroes;
  }, [
    draft.blueBans,
    draft.redBans,
    draft.bluePicks,
    draft.redPicks,
    draft.playVoiceLines,
  ]);

  const phase = useMemo(() => {
    const clamped = Math.max(
      0,
      Math.min(DRAFT_PHASES.length - 1, draft.currentPhase)
    );
    return DRAFT_PHASES[clamped];
  }, [draft.currentPhase]);

  const phaseGroup = useMemo(() => getPhaseGroup(phase.index), [phase.index]);

  const timerInt = Math.ceil(displaySeconds);
  const progressPct = Math.max(
    0,
    Math.min(100, (displaySeconds / Math.max(1, draft.timerDuration || 30)) * 100)
  );
  const isLowTime = timerInt <= 10 && draft.timerRunning;

  const isPhaseBlue = phase.side === "blue";
  const isPhaseRed = phase.side === "red";
  const isAdjustment = phase.action === "adjustment";
  const activePhaseDisplayLabel = formatTeamPhaseLabel(
    phase,
    draft.blueTeam,
    draft.redTeam
  );

  const blueBans = draft.blueBans.slice(0, 5);
  const redBans = draft.redBans.slice(0, 5);
  const bluePicks = draft.bluePicks.slice(0, 5);
  const redPicks = draft.redPicks.slice(0, 5);

  return (
    <OverlayViewport>
      {/* Bottom 1920 x 367 Monochrome Broadcast Draft Bar */}
      <div className="absolute bottom-0 left-0 w-[1920px] h-[367px] flex flex-col bg-[#000000] shadow-[0_-12px_40px_rgba(0,0,0,0.9)]">
        {/* Top 3px precision split accent rule (10% accent) */}
        <div className="w-full h-[3px] flex shrink-0">
          <div className="w-[725px] bg-[#3B82F6]" />
          <div className="w-[470px] bg-white" />
          <div className="w-[725px] bg-[#EF4444]" />
        </div>

        {/* UPPER ROW: 89px (Blue Team + 5 Bans | 470px Tournament + Phase Header | 5 Bans + Red Team) */}
        <div className="w-full h-[89px] flex items-center shrink-0 border-b border-white/25 bg-[#09090B]">
          {/* Blue Upper: 725px */}
          <div className="w-[725px] h-full px-4 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <div className="flex items-center gap-2">
                <span className="w-[3px] h-3 bg-[#3B82F6] shrink-0" />
                <span className="text-[10px] font-extrabold tracking-[0.26em] uppercase text-white/70">
                  BLUE SIDE
                </span>
              </div>
              <h2
                className={`line-clamp-2 font-display font-bold uppercase text-white mt-0.5 ${getDraftTeamNameClass(
                  draft.blueTeam.name
                )}`}
              >
                {draft.blueTeam.name}
              </h2>
            </div>

            {/* Blue 5 Bans */}
            <div className="flex items-center gap-2 shrink-0">
              {blueBans.map((slot, idx) => (
                <BanCard
                  key={`blue-ban-${idx}`}
                  slot={slot}
                  index={idx}
                  side="blue"
                  isActive={
                    phase.side === "blue" &&
                    phase.action === "ban" &&
                    phase.slots.includes(idx)
                  }
                />
              ))}
            </div>
          </div>

          {/* Center Upper: 470px Tournament Branding + Active Phase Group Plate */}
          <div className="w-[470px] h-full px-4 flex items-center justify-between gap-3 border-x border-white/25 bg-[#000000]">
            <div className="flex items-center gap-3 min-w-0">
              <SafeImage
                src={draft.tournamentLogo}
                alt={draft.tournamentName}
                className="w-12 h-12 object-contain shrink-0"
              />
              <div className="min-w-0 flex flex-col justify-center">
                <span className="truncate font-display font-bold text-[15px] tracking-wider uppercase text-white">
                  {draft.tournamentName}
                </span>
                <span className="text-[10px] font-bold tracking-[0.22em] uppercase text-white/60">
                  GAME {draft.gameNumber} • {draft.matchFormat}
                </span>
              </div>
            </div>

            {/* Crisp White Phase Group & Step Counter Badge */}
            <div className="shrink-0 flex flex-col items-end">
              <div className="px-2.5 py-0.5 bg-white text-black">
                <span className="font-display font-bold text-[18px] leading-none tracking-[0.14em] uppercase">
                  {phaseGroup.label}
                </span>
              </div>
              <span className="mt-1 text-[10px] font-extrabold tracking-[0.22em] uppercase text-white/75 tabular-nums">
                PHASE {phase.index + 1} / {DRAFT_PHASES.length}
              </span>
            </div>
          </div>

          {/* Red Upper: 725px */}
          <div className="w-[725px] h-full px-4 flex items-center justify-between gap-3">
            {/* Red 5 Bans */}
            <div className="flex items-center gap-2 shrink-0">
              {redBans.map((slot, idx) => (
                <BanCard
                  key={`red-ban-${idx}`}
                  slot={slot}
                  index={idx}
                  side="red"
                  isActive={
                    phase.side === "red" &&
                    phase.action === "ban" &&
                    phase.slots.includes(idx)
                  }
                />
              ))}
            </div>

            <div className="min-w-0 flex-1 flex flex-col justify-center text-right">
              <div className="flex items-center justify-end gap-2">
                <span className="text-[10px] font-extrabold tracking-[0.26em] uppercase text-white/70">
                  RED SIDE
                </span>
                <span className="w-[3px] h-3 bg-[#EF4444] shrink-0" />
              </div>
              <h2
                className={`line-clamp-2 font-display font-bold uppercase text-white mt-0.5 ${getDraftTeamNameClass(
                  draft.redTeam.name
                )}`}
              >
                {draft.redTeam.name}
              </h2>
            </div>
          </div>
        </div>

        {/* LOWER ROW: 275px (5 Blue Picks 725px | 470px Center Hub | 5 Red Picks 725px) */}
        <div className="w-full h-[275px] flex items-stretch shrink-0">
          {/* Blue Picks: 5 x 145px = 725px */}
          <div className="w-[725px] h-full flex shrink-0">
            {bluePicks.map((slot, idx) => (
              <PickCard
                key={`blue-pick-${idx}`}
                slot={slot}
                index={idx}
                side="blue"
                teamLogo={draft.blueTeam.logo}
                isActive={
                  phase.side === "blue" &&
                  phase.action === "pick" &&
                  phase.slots.includes(idx)
                }
              />
            ))}
          </div>

          {/* Center Hub: 470px — 60% Black / 30% White / 10% Accent */}
          <div className="w-[470px] h-full flex flex-col justify-between px-4 py-3 border-x border-white/25 bg-[#09090B] relative overflow-hidden">
            {/* Row 1: Logos, Series Score & Crisp Timer Plate */}
            <div className="flex items-center justify-between gap-2">
              {/* Blue Logo + Score */}
              <div className="flex items-center gap-2.5">
                <div className="relative w-14 h-14 bg-[#000000] border border-white/25 p-1.5 flex items-center justify-center shrink-0">
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[#3B82F6]" />
                  <SafeImage
                    src={draft.blueTeam.logo}
                    alt={draft.blueTeam.name}
                    className="w-full h-full object-contain"
                    fallbackNode={
                      <span className="font-display font-bold text-[22px] tracking-wider uppercase text-white/75">
                        {(draft.blueTeam.shortName || draft.blueTeam.name || "BLU").slice(0, 3)}
                      </span>
                    }
                  />
                </div>
                <span className="font-display font-bold text-[48px] leading-none text-white tabular-nums">
                  {draft.blueTeam.score}
                </span>
              </div>

              {/* High-Contrast White Countdown Timer Plate */}
              <div className="flex flex-col items-center">
                <div
                  className={`min-w-[116px] px-4 py-1 flex items-baseline justify-center gap-1.5 border ${
                    isLowTime
                      ? "bg-[#EF4444] text-white border-[#EF4444] animate-pulse"
                      : "bg-white text-black border-white"
                  }`}
                >
                  <span className="font-display font-bold text-[46px] leading-none tracking-wider tabular-nums">
                    {String(timerInt).padStart(2, "0")}
                  </span>
                  <span
                    className={`text-[10px] font-black tracking-[0.18em] uppercase ${
                      isLowTime ? "text-white/90" : "text-black/65"
                    }`}
                  >
                    {draft.timerRunning ? "SEC" : "PAUSE"}
                  </span>
                </div>
                <span className="mt-1 text-[9px] font-bold tracking-[0.26em] uppercase text-white/50">
                  DRAFT TIMER
                </span>
              </div>

              {/* Red Score + Logo */}
              <div className="flex items-center gap-2.5">
                <span className="font-display font-bold text-[48px] leading-none text-white tabular-nums">
                  {draft.redTeam.score}
                </span>
                <div className="relative w-14 h-14 bg-[#000000] border border-white/25 p-1.5 flex items-center justify-center shrink-0">
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-[3px] bg-[#EF4444]" />
                  <SafeImage
                    src={draft.redTeam.logo}
                    alt={draft.redTeam.name}
                    className="w-full h-full object-contain"
                    fallbackNode={
                      <span className="font-display font-bold text-[22px] tracking-wider uppercase text-white/75">
                        {(draft.redTeam.shortName || draft.redTeam.name || "RED").slice(0, 3)}
                      </span>
                    }
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Active Phase Callout (Exact Slot(s) + Directional Indicator) */}
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[18px] font-black transition-opacity duration-300 ${
                  isPhaseBlue
                    ? "text-[#3B82F6] opacity-100 animate-pulse"
                    : "text-white/15 opacity-40"
                }`}
              >
                ◀◀
              </span>

              <div className="relative flex-1 bg-[#000000] border border-white/40 px-4 py-2 text-center overflow-hidden">
                {/* 3px side/top accent bar for active team */}
                <div
                  className={`pointer-events-none absolute inset-y-0 left-0 w-[3px] ${
                    isPhaseBlue
                      ? "bg-[#3B82F6]"
                      : isAdjustment
                        ? "bg-white"
                        : "bg-transparent"
                  }`}
                />
                <div
                  className={`pointer-events-none absolute inset-y-0 right-0 w-[3px] ${
                    isPhaseRed
                      ? "bg-[#EF4444]"
                      : isAdjustment
                        ? "bg-white"
                        : "bg-transparent"
                  }`}
                />
                <div className="text-[9px] font-extrabold tracking-[0.26em] uppercase text-white/60 leading-none">
                  {phaseGroup.label} • STEP {phase.index + 1} OF {DRAFT_PHASES.length}
                </div>
                <div className="mt-1 truncate font-display font-bold text-[28px] leading-none tracking-[0.12em] uppercase text-white">
                  {activePhaseDisplayLabel}
                </div>
              </div>

              <span
                className={`text-[18px] font-black transition-opacity duration-300 ${
                  isPhaseRed
                    ? "text-[#EF4444] opacity-100 animate-pulse"
                    : "text-white/15 opacity-40"
                }`}
              >
                ▶▶
              </span>
            </div>

            {/* Row 3: 5-Stage Draft Phase Progress Bar + Countdown Bar */}
            <div className="flex flex-col gap-2">
              {/* 5-Stage Monochrome Phase Progress Track */}
              <div className="grid grid-cols-5 gap-1">
                {PHASE_GROUPS.map((group) => {
                  const isCurrent = group.id === phaseGroup.id;
                  const isCompleted = phase.index > group.endIndex;
                  return (
                    <div
                      key={group.id}
                      className={`px-1 py-1 text-center border transition-colors ${
                        isCurrent
                          ? "bg-white text-black border-white"
                          : isCompleted
                            ? "bg-white/20 text-white border-white/30"
                            : "bg-[#111113] text-white/40 border-white/15"
                      }`}
                    >
                      <span className="block text-[9px] font-black tracking-[0.16em] uppercase leading-none">
                        {group.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* 18-Step Micro Progress Pips + Smooth Countdown Bar */}
              <div className="w-full h-[6px] bg-[#111113] border border-white/20 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-100 ease-linear ${
                    isLowTime
                      ? "bg-[#EF4444]"
                      : isPhaseBlue
                        ? "bg-[#3B82F6]"
                        : isPhaseRed
                          ? "bg-[#EF4444]"
                          : "bg-white"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Red Picks: 5 x 145px = 725px */}
          <div className="w-[725px] h-full flex shrink-0">
            {redPicks.map((slot, idx) => (
              <PickCard
                key={`red-pick-${idx}`}
                slot={slot}
                index={idx}
                side="red"
                teamLogo={draft.redTeam.logo}
                isActive={
                  phase.side === "red" &&
                  phase.action === "pick" &&
                  phase.slots.includes(idx)
                }
              />
            ))}
          </div>
        </div>
      </div>
    </OverlayViewport>
  );
}
