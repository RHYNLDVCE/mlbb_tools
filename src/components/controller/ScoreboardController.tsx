"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Clock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  AssetsManifest,
  DraftState,
  LaneRole,
  ScoreboardPlayer,
  ScoreboardState,
} from "@/types/tournament";
import {
  focusFieldControl,
  HeroPickerButton,
  ImageUploadInput,
  ItemPickerButton,
  LaneSelect,
  NumberInput,
} from "./AssetPicker";
import { getServerNow } from "@/hooks/useRealtimeState";
import { ScoreSightSyncPanel } from "./ScoreSightSyncPanel";
import {
  computeLiveTimerSeconds,
  formatGoldShort,
  formatSecondsMMSS,
} from "./types";

const DEFAULT_LANES: readonly LaneRole[] = [
  "exp",
  "junggle",
  "mid",
  "gold",
  "roam",
];

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

function normalizeSixItems(items?: string[]): string[] {
  return Array.from({ length: 6 }, (_, i) =>
    typeof items?.[i] === "string" ? items[i] : ""
  );
}

function getNormalizedPlayers(
  side: "blue" | "red",
  players: ScoreboardPlayer[] | undefined,
  draftPicks: DraftState["bluePicks"]
): ScoreboardPlayer[] {
  const prefix = side === "blue" ? "BLUE" : "RED";
  return Array.from({ length: 5 }, (_, idx) => {
    const existing = players?.[idx];
    const draftPick = draftPicks?.[idx];
    return {
      name: existing?.name || draftPick?.name || `${prefix} ${idx + 1}`,
      lane:
        existing?.lane && existing.lane !== "none"
          ? existing.lane
          : draftPick?.lane ?? DEFAULT_LANES[idx] ?? "none",
      photo:
        existing?.photo && existing.photo !== "/assets/player/noplayer.png"
          ? existing.photo
          : draftPick?.photo || "/assets/player/noplayer.png",
      hero: existing?.hero || draftPick?.hero || "",
      heroImg: existing?.heroImg || draftPick?.heroImg || "",
      spell: existing?.spell || draftPick?.spell || "",
      items: normalizeSixItems(existing?.items),
    };
  });
}

interface ScoreboardControllerProps {
  scoreboard: ScoreboardState;
  draft: DraftState;
  assets: AssetsManifest | null;
  onUpdate: (next: ScoreboardState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onReloadAssets: () => void;
}

export function ScoreboardController({
  scoreboard,
  draft,
  assets,
  onUpdate,
  onReset,
  onReloadAssets,
}: ScoreboardControllerProps) {
  const heroes = assets?.heroes ?? [];
  const spells = assets?.spells ?? [];
  const items = assets?.items ?? [];
  const [liveSec, setLiveSec] = useState(scoreboard.timer.seconds);
  const [customMin, setCustomMin] = useState("0");
  const [customSec, setCustomSec] = useState("0");
  const [resettingValues, setResettingValues] = useState(false);
  const forceSyncScoreSightRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const tick = () => {
      setLiveSec(computeLiveTimerSeconds(scoreboard.timer, "up"));
    };
    tick();
    if (!scoreboard.timer.running) return;
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [scoreboard.timer]);

  const handleToggleTimer = () => {
    if (scoreboard.timer.running) {
      const current = computeLiveTimerSeconds(scoreboard.timer, "up");
      void onUpdate({
        ...scoreboard,
        timer: { seconds: current, running: false, updatedAt: null },
      });
    } else {
      void onUpdate({
        ...scoreboard,
        timer: {
          seconds: scoreboard.timer.seconds,
          running: true,
          updatedAt: getServerNow(),
        },
      });
    }
  };

  const handleResetTimer = () => {
    void onUpdate({
      ...scoreboard,
      timer: { seconds: 0, running: false, updatedAt: null },
    });
  };

  const handleSetTimer = () => {
    const total =
      Math.max(0, Number(customMin) || 0) * 60 +
      Math.max(0, Number(customSec) || 0);
    void onUpdate({
      ...scoreboard,
      timer: {
        seconds: total,
        running: scoreboard.timer.running,
        updatedAt: scoreboard.timer.running ? getServerNow() : null,
      },
    });
  };

  const handleAdjustTimer = (delta: number) => {
    const current = computeLiveTimerSeconds(scoreboard.timer, "up");
    const next = Math.max(0, current + delta);
    void onUpdate({
      ...scoreboard,
      timer: {
        seconds: next,
        running: scoreboard.timer.running,
        updatedAt: scoreboard.timer.running ? getServerNow() : null,
      },
    });
  };

  const handleSyncTeams = () => {
    const bluePlayers = getNormalizedPlayers(
      "blue",
      scoreboard.blue.players,
      draft.bluePicks
    ).map((p, idx) => {
      const pick = draft.bluePicks[idx];
      return {
        ...p,
        name: pick?.name || p.name,
        lane: pick?.lane || p.lane,
        photo: pick?.photo || p.photo,
        hero: pick?.hero ?? p.hero,
        heroImg: pick?.heroImg ?? p.heroImg ?? "",
        spell: pick?.spell !== undefined ? pick.spell : p.spell,
      };
    });

    const redPlayers = getNormalizedPlayers(
      "red",
      scoreboard.red.players,
      draft.redPicks
    ).map((p, idx) => {
      const pick = draft.redPicks[idx];
      return {
        ...p,
        name: pick?.name || p.name,
        lane: pick?.lane || p.lane,
        photo: pick?.photo || p.photo,
        hero: pick?.hero ?? p.hero,
        heroImg: pick?.heroImg ?? p.heroImg ?? "",
        spell: pick?.spell !== undefined ? pick.spell : p.spell,
      };
    });

    void onUpdate({
      ...scoreboard,
      gameNumber: draft.gameNumber,
      matchFormat: draft.matchFormat,
      blueTeam: { ...draft.blueTeam },
      redTeam: { ...draft.redTeam },
      blue: { ...scoreboard.blue, players: bluePlayers },
      red: { ...scoreboard.red, players: redPlayers },
    });
  };

  const handleResetValues = async () => {
    setResettingValues(true);
    try {
      await onUpdate({
        ...scoreboard,
        blue: {
          ...scoreboard.blue,
          kills: 0,
          gold: 0,
          goldDisplay: "0.0k",
          turrets: 0,
          turtles: 0,
          lords: 0,
        },
        red: {
          ...scoreboard.red,
          kills: 0,
          gold: 0,
          goldDisplay: "0.0k",
          turrets: 0,
          turtles: 0,
          lords: 0,
        },
        timer: {
          seconds: 0,
          running: false,
          updatedAt: null,
        },
      });
      await forceSyncScoreSightRef.current?.();
    } finally {
      setResettingValues(false);
    }
  };

  return (
    <div className="space-y-5 font-sans text-[#F1F5F9]">
      {/* Top Bar: Match Info & Live Match Timer */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 pb-3.5">
            <h3 className="font-display text-lg font-semibold text-[#F1F5F9]">
              Match details
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSyncTeams}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] ${FOCUS_RING}`}
              >
                <RefreshCw className="h-4 w-4" />
                Sync draft teams
              </button>
              <button
                type="button"
                onClick={() => void handleResetValues()}
                disabled={resettingValues}
                title="Reset kills, turrets, turtles, lords, gold, and timer (keeps teams and players), then auto-sync ScoreSight"
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 text-sm font-medium text-amber-200 transition-colors duration-150 ease-out hover:border-amber-400/60 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
              >
                <RotateCcw
                  className={`h-4 w-4 ${resettingValues ? "animate-spin" : ""}`}
                />
                Reset values
              </button>
              <button
                type="button"
                onClick={() => void onReset()}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/15 bg-transparent px-3 text-sm font-medium text-[#94A3B8] transition-colors duration-150 ease-out hover:border-red-500/45 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
              >
                <RotateCcw className="h-4 w-4" />
                Reset all
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Game number
              </label>
              <NumberInput
                min={1}
                value={scoreboard.gameNumber}
                onValueChange={(gameNumber) =>
                  void onUpdate({
                    ...scoreboard,
                    gameNumber,
                  })
                }
                className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 font-display text-sm font-semibold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Match format
              </label>
              <input
                type="text"
                value={scoreboard.matchFormat}
                onChange={(e) =>
                  void onUpdate({ ...scoreboard, matchFormat: e.target.value })
                }
                className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
              />
            </div>
          </div>
        </section>

        {/* In-Game Match Timer */}
        <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 pb-3.5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#94A3B8]" />
              <h3 className="font-display text-lg font-semibold text-[#F1F5F9]">
                In-game match timer
              </h3>
            </div>
            <div
              className={`rounded-lg border px-3.5 py-1 font-display text-lg font-bold tabular-nums transition-colors duration-150 ease-out ${
                scoreboard.timer.running
                  ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-400/25 bg-[#0B0D11] text-[#F1F5F9]"
              }`}
            >
              {formatSecondsMMSS(liveSec)}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {/* Primary Timer CTA */}
            <button
              type="button"
              onClick={handleToggleTimer}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors duration-150 ease-out ${FOCUS_RING} ${
                scoreboard.timer.running
                  ? "border border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                  : "bg-[#38BDF8] text-[#0B0D11] hover:bg-sky-300"
              }`}
            >
              {scoreboard.timer.running ? (
                <>
                  <Pause className="h-4 w-4" /> Pause timer
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Start timer
                </>
              )}
            </button>

            {/* Connected Quick Adjustments */}
            <div className="inline-flex h-10 overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
              <button
                type="button"
                onClick={handleResetTimer}
                className={`cursor-pointer px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                Reset 00:00
              </button>
              <button
                type="button"
                onClick={() => handleAdjustTimer(10)}
                className={`cursor-pointer border-l border-slate-400/20 px-3 font-display text-sm font-semibold tabular-nums text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                +10s
              </button>
              <button
                type="button"
                onClick={() => handleAdjustTimer(60)}
                className={`cursor-pointer border-l border-slate-400/20 px-3 font-display text-sm font-semibold tabular-nums text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                +1m
              </button>
            </div>

            {/* Custom MM:SS Set */}
            <div className="ml-auto flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={customMin}
                onChange={(e) => setCustomMin(e.target.value)}
                aria-label="Timer minutes"
                className={`h-10 w-16 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2 text-center font-display text-sm font-semibold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                placeholder="MM"
              />
              <span className="font-display text-sm font-bold text-[#94A3B8]">
                :
              </span>
              <input
                type="number"
                min={0}
                max={59}
                value={customSec}
                onChange={(e) => setCustomSec(e.target.value)}
                aria-label="Timer seconds"
                className={`h-10 w-16 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2 text-center font-display text-sm font-semibold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                placeholder="SS"
              />
              <button
                type="button"
                onClick={handleSetTimer}
                className={`h-10 cursor-pointer rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 text-sm font-semibold text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] ${FOCUS_RING}`}
              >
                Set
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* ScoreSight OCR Live Sync Panel */}
      <ScoreSightSyncPanel forceSyncRef={forceSyncScoreSightRef} />

      {/* Blue vs Red Scoreboard Stats */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {(["blue", "red"] as const).map((side) => {
          const isBlue = side === "blue";
          const team = isBlue ? scoreboard.blueTeam : scoreboard.redTeam;
          const stats = isBlue ? scoreboard.blue : scoreboard.red;

          const updateTeam = (patch: Partial<typeof team>) => {
            void onUpdate(
              isBlue
                ? {
                    ...scoreboard,
                    blueTeam: { ...scoreboard.blueTeam, ...patch },
                  }
                : {
                    ...scoreboard,
                    redTeam: { ...scoreboard.redTeam, ...patch },
                  }
            );
          };

          const updateStats = (patch: Partial<typeof stats>) => {
            const nextSide = { ...stats, ...patch };
            if (patch.gold !== undefined && patch.goldDisplay === undefined) {
              nextSide.goldDisplay = formatGoldShort(patch.gold);
            }
            void onUpdate(
              isBlue
                ? { ...scoreboard, blue: nextSide }
                : { ...scoreboard, red: nextSide }
            );
          };

          const StatCounter = ({
            label,
            value,
            onDelta,
          }: {
            label: string;
            value: number;
            onDelta: (next: number) => void;
          }) => (
            <div className="flex flex-col items-center justify-between gap-2.5 px-3 py-3.5">
              <span className="text-[13px] font-medium text-[#94A3B8]">
                {label}
              </span>
              <div className="inline-flex h-10 items-center overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
                <button
                  type="button"
                  onClick={() => onDelta(Math.max(0, value - 1))}
                  aria-label={`Decrease ${isBlue ? "Blue" : "Red"} ${label.toLowerCase()}`}
                  className={`flex h-full w-10 cursor-pointer items-center justify-center text-sm font-bold text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                >
                  -
                </button>
                <span className="w-10 text-center font-display text-lg font-bold tabular-nums text-[#F1F5F9]">
                  {value}
                </span>
                <button
                  type="button"
                  onClick={() => onDelta(value + 1)}
                  aria-label={`Increase ${isBlue ? "Blue" : "Red"} ${label.toLowerCase()}`}
                  className={`flex h-full w-10 cursor-pointer items-center justify-center text-sm font-bold text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                >
                  +
                </button>
              </div>
            </div>
          );

          return (
            <section
              key={side}
              className={`overflow-hidden rounded-xl border border-slate-400/15 border-l-[3px] bg-[#12161F] ${
                isBlue ? "border-l-[#3B82F6]" : "border-l-[#EF4444]"
              }`}
            >
              {/* Team Header & Series Score */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5 ${
                  isBlue
                    ? "border-blue-500/20 bg-blue-500/10"
                    : "border-red-500/20 bg-red-500/10"
                }`}
              >
                <h3
                  className={`font-display text-lg font-semibold ${
                    isBlue ? "text-blue-300" : "text-red-300"
                  }`}
                >
                  {isBlue ? "Blue side stats" : "Red side stats"}
                </h3>
                <div className="flex items-center gap-2.5">
                  <span className="text-[13px] font-medium text-[#CBD5E1]">
                    Series score
                  </span>
                  <div className="inline-flex h-10 items-center overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
                    <button
                      type="button"
                      onClick={() =>
                        updateTeam({ score: Math.max(0, team.score - 1) })
                      }
                      aria-label={`Decrease ${isBlue ? "Blue" : "Red"} series score`}
                      className={`flex h-full w-9 cursor-pointer items-center justify-center text-sm font-bold text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                    >
                      -
                    </button>
                    <span className="w-9 text-center font-display text-lg font-bold tabular-nums text-[#F1F5F9]">
                      {team.score}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateTeam({ score: team.score + 1 })}
                      aria-label={`Increase ${isBlue ? "Blue" : "Red"} series score`}
                      className={`flex h-full w-9 cursor-pointer items-center justify-center text-sm font-bold text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Team Identity */}
              <div className="grid grid-cols-1 gap-4 border-b border-slate-400/15 px-5 py-4 sm:grid-cols-2">
                <div className="cursor-pointer" onClick={focusFieldControl}>
                  <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                    Team name
                  </label>
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => updateTeam({ name: e.target.value })}
                    className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-semibold text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                  />
                </div>
                <ImageUploadInput
                  label="Team logo"
                  value={team.logo}
                  onChange={(url) => updateTeam({ logo: url })}
                  category="logo"
                  onUploaded={onReloadAssets}
                />
              </div>

              {/* Objective Counters (Flat Divider Grid) */}
              <div className="grid grid-cols-2 divide-y divide-slate-400/15 border-b border-slate-400/15 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <StatCounter
                  label="Kills"
                  value={stats.kills}
                  onDelta={(kills) => updateStats({ kills })}
                />
                <StatCounter
                  label="Turrets"
                  value={stats.turrets}
                  onDelta={(turrets) => updateStats({ turrets })}
                />
                <StatCounter
                  label="Turtles"
                  value={stats.turtles}
                  onDelta={(turtles) => updateStats({ turtles })}
                />
                <StatCounter
                  label="Lords"
                  value={stats.lords}
                  onDelta={(lords) => updateStats({ lords })}
                />
              </div>

              {/* Gold Controls */}
              <div className="grid grid-cols-2 gap-4 px-5 py-4">
                <div className="cursor-pointer" onClick={focusFieldControl}>
                  <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                    Gold (exact number)
                  </label>
                  <NumberInput
                    min={0}
                    step={100}
                    value={stats.gold}
                    onValueChange={(gold) => updateStats({ gold })}
                    className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 font-display text-sm font-semibold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                  />
                </div>
                <div className="cursor-pointer" onClick={focusFieldControl}>
                  <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                    Gold display (e.g. 42.5k)
                  </label>
                  <input
                    type="text"
                    value={stats.goldDisplay}
                    onChange={(e) =>
                      updateStats({ goldDisplay: e.target.value })
                    }
                    className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 font-display text-sm font-bold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                  />
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Right-Side Banner Controls */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 pb-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#94A3B8]" />
            <h3 className="font-display text-lg font-semibold text-[#F1F5F9]">
              Right-side banner
            </h3>
          </div>
          <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A]">
            <input
              type="checkbox"
              checked={scoreboard.leftBanner.visible}
              onChange={(e) =>
                void onUpdate({
                  ...scoreboard,
                  leftBanner: {
                    ...scoreboard.leftBanner,
                    visible: e.target.checked,
                    position: "under-minimap",
                  },
                })
              }
              className="h-4 w-4 cursor-pointer accent-[#38BDF8]"
            />
            Visible on overlay
          </label>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <ImageUploadInput
            label="Banner image or logo"
            value={scoreboard.leftBanner.imageUrl}
            onChange={(url) =>
              void onUpdate({
                ...scoreboard,
                leftBanner: { ...scoreboard.leftBanner, imageUrl: url },
              })
            }
            category="banner"
            onUploaded={onReloadAssets}
          />
          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
              Title
            </label>
            <input
              type="text"
              value={scoreboard.leftBanner.title}
              onChange={(e) =>
                void onUpdate({
                  ...scoreboard,
                  leftBanner: {
                    ...scoreboard.leftBanner,
                    title: e.target.value,
                  },
                })
              }
              className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
            />
          </div>
          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
              Subtitle
            </label>
            <input
              type="text"
              value={scoreboard.leftBanner.subtitle}
              onChange={(e) =>
                void onUpdate({
                  ...scoreboard,
                  leftBanner: {
                    ...scoreboard.leftBanner,
                    subtitle: e.target.value,
                  },
                })
              }
              className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div
              className="col-span-2 cursor-pointer"
              onClick={focusFieldControl}
            >
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Sponsor tag
              </label>
              <input
                type="text"
                value={scoreboard.leftBanner.sponsor}
                onChange={(e) =>
                  void onUpdate({
                    ...scoreboard,
                    leftBanner: {
                      ...scoreboard.leftBanner,
                      sponsor: e.target.value,
                    },
                  })
                }
                className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Accent
              </label>
              <input
                type="color"
                value={scoreboard.leftBanner.accentColor}
                onChange={(e) =>
                  void onUpdate({
                    ...scoreboard,
                    leftBanner: {
                      ...scoreboard.leftBanner,
                      accentColor: e.target.value,
                    },
                  })
                }
                className={`h-10 w-full cursor-pointer rounded-lg border border-slate-400/25 bg-[#191F2B] p-1 ${FOCUS_RING}`}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Live Player Loadouts (Blue 5 & Red 5) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#94A3B8]" />
            <h3 className="font-display text-lg font-semibold text-[#F1F5F9]">
              Live player loadouts
            </h3>
          </div>
          <p className="text-[13px] text-[#94A3B8]">
            Changes sync automatically to Draft, Post-Draft, Postgame, and MVP
            overlays.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {(["blue", "red"] as const).map((side) => {
            const isBlue = side === "blue";
            const team = isBlue ? scoreboard.blueTeam : scoreboard.redTeam;
            const sideStats = isBlue ? scoreboard.blue : scoreboard.red;
            const players = getNormalizedPlayers(
              side,
              sideStats.players,
              isBlue ? draft.bluePicks : draft.redPicks
            );

            const updatePlayer = (
              playerIdx: number,
              patch: Partial<ScoreboardPlayer>
            ) => {
              const nextPlayers = players.map((p, idx) =>
                idx === playerIdx
                  ? {
                      ...p,
                      ...patch,
                      items: normalizeSixItems(patch.items ?? p.items),
                    }
                  : p
              );
              void onUpdate(
                isBlue
                  ? {
                      ...scoreboard,
                      blue: { ...scoreboard.blue, players: nextPlayers },
                    }
                  : {
                      ...scoreboard,
                      red: { ...scoreboard.red, players: nextPlayers },
                    }
              );
            };

            return (
              <section
                key={side}
                className={`overflow-hidden rounded-xl border border-slate-400/15 border-l-[3px] bg-[#12161F] ${
                  isBlue ? "border-l-[#3B82F6]" : "border-l-[#EF4444]"
                }`}
              >
                <div
                  className={`flex items-center justify-between gap-2 border-b px-5 py-3.5 ${
                    isBlue
                      ? "border-blue-500/20 bg-blue-500/10"
                      : "border-red-500/20 bg-red-500/10"
                  }`}
                >
                  <h4
                    className={`truncate font-display text-lg font-semibold ${
                      isBlue ? "text-blue-300" : "text-red-300"
                    }`}
                  >
                    {isBlue ? "Blue" : "Red"}: {team.name}
                  </h4>
                  <span className="shrink-0 text-[13px] font-medium text-[#94A3B8]">
                    5 players
                  </span>
                </div>

                {/* Flat Divider-Separated Player Loadout Rows */}
                <div className="divide-y divide-slate-400/15">
                  {players.map((player, idx) => {
                    const takenLanes = players
                      .filter((_, i) => i !== idx)
                      .map((p) => p.lane)
                      .filter((l): l is LaneRole => Boolean(l) && l !== "none");
                    const matchedHeroImg =
                      player.heroImg ||
                      heroes.find(
                        (h) =>
                          h.name.toLowerCase() === player.hero.toLowerCase()
                      )?.img ||
                      "";
                    const spellAsset = spells.find(
                      (s) => s.name === player.spell
                    );
                    const spellPreviewUrl = player.spell
                      ? spellAsset?.img ||
                        `/assets/Itemandspell/${encodeURIComponent(
                          player.spell
                        )}.png`
                      : "";

                    return (
                      <div
                        key={`${side}-player-${idx}`}
                        className="space-y-3 px-5 py-4 transition-colors duration-150 ease-out hover:bg-[#191F2B]/35"
                      >
                        {/* Row 1: Player Name + Lane */}
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                          <div
                            className="flex cursor-pointer items-center gap-2 sm:col-span-8"
                            onClick={focusFieldControl}
                          >
                            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-400/20 bg-[#0B0D11] font-display text-sm font-bold tabular-nums text-[#94A3B8]">
                              P{idx + 1}
                            </span>
                            <input
                              type="text"
                              value={player.name}
                              onChange={(e) =>
                                updatePlayer(idx, { name: e.target.value })
                              }
                              placeholder={`Player ${idx + 1}`}
                              aria-label={`${isBlue ? "Blue" : "Red"} Player ${
                                idx + 1
                              } Name`}
                              className={`h-10 min-w-0 flex-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-semibold text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                            />
                          </div>
                          <div
                            className="cursor-pointer sm:col-span-4"
                            onClick={focusFieldControl}
                          >
                            <LaneSelect
                              value={player.lane}
                              disabledLanes={takenLanes}
                              onChange={(lane) => updatePlayer(idx, { lane })}
                            />
                          </div>
                        </div>

                        {/* Row 2: Hero Picker + Battle Spell */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div
                            className="cursor-pointer space-y-1.5"
                            onClick={focusFieldControl}
                          >
                            <label className="block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                              Hero
                            </label>
                            <HeroPickerButton
                              heroes={heroes}
                              selectedHero={player.hero}
                              selectedImg={matchedHeroImg}
                              onSelect={(h) =>
                                updatePlayer(idx, {
                                  hero: h.name,
                                  heroImg: h.img,
                                })
                              }
                              size="sm"
                              accent={side}
                            />
                          </div>

                          <div
                            className="cursor-pointer space-y-1.5"
                            onClick={focusFieldControl}
                          >
                            <label className="block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                              Battle spell
                            </label>
                            <div className="flex items-center gap-2">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-400/20 bg-[#0B0D11]">
                                {spellPreviewUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={spellPreviewUrl}
                                    alt={player.spell}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="text-[13px] font-medium text-[#94A3B8]">
                                    -
                                  </span>
                                )}
                              </div>
                              <select
                                value={player.spell}
                                onChange={(e) =>
                                  updatePlayer(idx, { spell: e.target.value })
                                }
                                aria-label={`${
                                  isBlue ? "Blue" : "Red"
                                } Player ${idx + 1} Battle Spell`}
                                className={`h-10 min-w-0 flex-1 cursor-pointer rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                              >
                                <option
                                  value=""
                                  className="bg-[#12161F] text-[#94A3B8]"
                                >
                                  No spell
                                </option>
                                {spells.map((s) => (
                                  <option
                                    key={s.name}
                                    value={s.name}
                                    className="bg-[#12161F] text-[#F1F5F9]"
                                  >
                                    {s.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Row 3: 6 Item Slots */}
                        <div className="space-y-1.5">
                          <span className="block text-[13px] font-medium text-[#94A3B8]">
                            Items (6 slots)
                          </span>
                          <div className="grid w-fit grid-cols-6 gap-2">
                            {player.items.map((itemName, itemIdx) => (
                              <ItemPickerButton
                                key={itemIdx}
                                items={items}
                                selectedItem={itemName}
                                slotIndex={itemIdx}
                                onSelect={(nextItem) => {
                                  const nextItems = [...player.items];
                                  nextItems[itemIdx] = nextItem;
                                  updatePlayer(idx, { items: nextItems });
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
