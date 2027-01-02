"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DRAFT_PHASES,
  type AssetsManifest,
  type DraftPhaseDefinition,
  type DraftState,
  type FullState,
  type LaneRole,
  type StateSection,
} from "@/types/tournament";
import {
  focusFieldControl,
  HeroPickerButton,
  LaneSelect,
  LogoUploadButton,
  NumberInput,
  PlayerPhotoPicker,
} from "./AssetPicker";
import { getServerNow } from "@/hooks/useRealtimeState";
import { computeLiveTimerSeconds } from "./types";

interface DraftControllerProps {
  draft: DraftState;
  fullState: FullState;
  assets: AssetsManifest | null;
  onUpdate: (next: DraftState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onUpdateOtherSection: <K extends StateSection>(
    section: K,
    next: FullState[K]
  ) => Promise<unknown>;
  onSequenceNext?: () => Promise<void>;
  onReloadAssets: () => void;
}

interface DraftStageGroup {
  id: string;
  name: string;
  shortName: string;
  indices: number[];
}

const DRAFT_STAGE_GROUPS: readonly DraftStageGroup[] = [
  { id: "ban-1", name: "Ban Phase 1", shortName: "B1", indices: [0, 1, 2, 3, 4, 5] },
  { id: "pick-1", name: "Pick Phase 1", shortName: "P1", indices: [6, 7, 8, 9] },
  { id: "ban-2", name: "Ban Phase 2", shortName: "B2", indices: [10, 11, 12, 13] },
  { id: "pick-2", name: "Pick Phase 2", shortName: "P2", indices: [14, 15, 16] },
  { id: "adjustment", name: "Adjustment", shortName: "Adj", indices: [17] },
] as const;

function getShortPhaseCode(phase: DraftPhaseDefinition): string {
  if (phase.action === "adjustment") return "Adj";
  const prefix = phase.side === "blue" ? "B" : "R";
  if (phase.slots.length === 0) return prefix;
  return phase.slots.map((s) => `${prefix}${s + 1}`).join("+");
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70";

export function DraftController({
  draft,
  fullState,
  assets,
  onUpdate,
  onReset: _onReset,
  onUpdateOtherSection,
  onSequenceNext,
  onReloadAssets,
}: DraftControllerProps) {
  void _onReset;
  const [liveTimer, setLiveTimer] = useState(draft.timer);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [forcing, setForcing] = useState(false);
  const [swapSelection, setSwapSelection] = useState<{
    side: "blue" | "red";
    idx: number;
  } | null>(null);
  const slotButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const updateTick = () => {
      setLiveTimer(
        computeLiveTimerSeconds(
          {
            seconds: draft.timer,
            running: draft.timerRunning,
            updatedAt: draft.timerUpdatedAt,
          },
          "down"
        )
      );
    };
    updateTick();
    if (!draft.timerRunning) return;
    const id = setInterval(updateTick, 500);
    return () => clearInterval(id);
  }, [draft.timer, draft.timerRunning, draft.timerUpdatedAt]);

  const currentPhaseDef = DRAFT_PHASES[draft.currentPhase] ?? DRAFT_PHASES[0];
  const isFinalPhase = draft.currentPhase >= DRAFT_PHASES.length - 1;
  const isAdjusting = currentPhaseDef.action === "adjustment";

  useEffect(() => {
    if (!isAdjusting && swapSelection) {
      setSwapSelection(null);
    }
  }, [isAdjusting, swapSelection]);

  const handleSwapPlayerSlot = (side: "blue" | "red", idx: number) => {
    if (!swapSelection || swapSelection.side !== side) {
      setSwapSelection({ side, idx });
      return;
    }
    if (swapSelection.idx === idx) {
      setSwapSelection(null);
      return;
    }

    const fromIdx = swapSelection.idx;
    const toIdx = idx;
    const list = side === "blue" ? draft.bluePicks : draft.redPicks;
    const a = list[fromIdx];
    const b = list[toIdx];
    if (!a || !b) {
      setSwapSelection(null);
      return;
    }

    const nextPicks = list.map((slot, i) => {
      if (i === fromIdx) {
        return {
          ...slot,
          name: b.name,
          lane: b.lane,
          photo: b.photo,
          spell: b.spell,
        };
      }
      if (i === toIdx) {
        return {
          ...slot,
          name: a.name,
          lane: a.lane,
          photo: a.photo,
          spell: a.spell,
        };
      }
      return slot;
    });

    setSwapSelection(null);
    void onUpdate({
      ...draft,
      ...(side === "blue" ? { bluePicks: nextPicks } : { redPicks: nextPicks }),
    });
  };

  const heroes = assets?.heroes ?? [];
  const spells = assets?.spells ?? [];
  const usedHeroes = [
    ...draft.blueBans.map((b) => b.hero),
    ...draft.redBans.map((b) => b.hero),
    ...draft.bluePicks.map((p) => p.hero),
    ...draft.redPicks.map((p) => p.hero),
  ].filter((h) => Boolean(h.trim()));

  const openActivePhasePicker = useCallback(() => {
    if (
      currentPhaseDef.action === "adjustment" ||
      currentPhaseDef.side === "both" ||
      currentPhaseDef.slots.length === 0
    ) {
      return;
    }

    const side = currentPhaseDef.side;
    const isBan = currentPhaseDef.action === "ban";
    const list = isBan
      ? side === "blue"
        ? draft.blueBans
        : draft.redBans
      : side === "blue"
        ? draft.bluePicks
        : draft.redPicks;

    const targetSlot =
      currentPhaseDef.slots.find((slotIdx) => !list[slotIdx]?.hero?.trim()) ??
      currentPhaseDef.slots[0];

    const key = `${side}-${currentPhaseDef.action}-${targetSlot}`;
    const btn = slotButtonRefs.current[key];
    if (btn) {
      btn.scrollIntoView({ block: "nearest", behavior: "smooth" });
      btn.click();
    }
  }, [currentPhaseDef, draft.blueBans, draft.redBans, draft.bluePicks, draft.redPicks]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) {
        return;
      }
      if (document.querySelector('[data-picker-modal="true"]')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        currentPhaseDef.action === "adjustment" ||
        currentPhaseDef.slots.length === 0
      ) {
        return;
      }

      e.preventDefault();
      openActivePhasePicker();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentPhaseDef, openActivePhasePicker]);

  const handleTimerToggle = () => {
    const duration = Math.max(1, draft.timerDuration || 30);
    if (draft.timerRunning) {
      const remaining = computeLiveTimerSeconds(
        {
          seconds: draft.timer,
          running: true,
          updatedAt: draft.timerUpdatedAt,
        },
        "down"
      );
      if (remaining <= 0) {
        void onUpdate({
          ...draft,
          timer: duration,
          timerRunning: true,
          timerUpdatedAt: getServerNow(),
        });
      } else {
        void onUpdate({
          ...draft,
          timer: remaining,
          timerRunning: false,
          timerUpdatedAt: null,
        });
      }
    } else {
      const startSeconds = draft.timer > 0 ? draft.timer : duration;
      void onUpdate({
        ...draft,
        timer: startSeconds,
        timerRunning: true,
        timerUpdatedAt: getServerNow(),
      });
    }
  };

  const handleTimerReset = (seconds?: number) => {
    const nextSec = seconds ?? draft.timerDuration;
    void onUpdate({
      ...draft,
      timer: nextSec,
      timerRunning: false,
      timerUpdatedAt: null,
    });
  };

  const handlePhaseChange = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(DRAFT_PHASES.length - 1, nextIndex));
    void onUpdate({
      ...draft,
      currentPhase: clamped,
      timer: draft.timerDuration,
      timerRunning: false,
      timerUpdatedAt: null,
    });
  };

  const handleForceNextPhase = async () => {
    setForcing(true);
    try {
      if (isFinalPhase) {
        if (draft.timerRunning) {
          await onUpdate({
            ...draft,
            timerRunning: false,
            timerUpdatedAt: null,
          });
        }
        if (onSequenceNext) {
          await onSequenceNext();
        }
      } else {
        const nextIndex = Math.min(
          DRAFT_PHASES.length - 1,
          draft.currentPhase + 1
        );
        await onUpdate({
          ...draft,
          currentPhase: nextIndex,
          timer: draft.timerDuration,
          timerRunning: true,
          timerUpdatedAt: getServerNow(),
        });
      }
    } finally {
      setForcing(false);
    }
  };

  const handleSwapSides = () => {
    void onUpdate({
      ...draft,
      blueTeam: { ...draft.redTeam },
      redTeam: { ...draft.blueTeam },
      blueBans: draft.redBans.map((b) => ({ ...b })),
      redBans: draft.blueBans.map((b) => ({ ...b })),
      bluePicks: draft.redPicks.map((p) => ({ ...p })),
      redPicks: draft.bluePicks.map((p) => ({ ...p })),
    });
  };

  const handleResetDraft = () => {
    setSwapSelection(null);
    void onUpdate({
      ...draft,
      currentPhase: 0,
      timer: draft.timerDuration,
      timerRunning: false,
      timerUpdatedAt: null,
      blueBans: draft.blueBans.map(() => ({ hero: "", img: "" })),
      redBans: draft.redBans.map(() => ({ hero: "", img: "" })),
      bluePicks: draft.bluePicks.map((p) => ({
        ...p,
        hero: "",
        heroImg: "",
        spell: "",
      })),
      redPicks: draft.redPicks.map((p) => ({
        ...p,
        hero: "",
        heroImg: "",
        spell: "",
      })),
    });
  };

  const handleSyncToDownstream = async () => {
    await onUpdateOtherSection("postdraft", {
      ...fullState.postdraft,
      subtitle: `GAME ${draft.gameNumber} • ${draft.matchFormat}`,
      blueTeam: { ...draft.blueTeam },
      redTeam: { ...draft.redTeam },
      bluePicks: draft.bluePicks.map((p) => ({ ...p })),
      redPicks: draft.redPicks.map((p) => ({ ...p })),
    });

    await onUpdateOtherSection("scoreboard", {
      ...fullState.scoreboard,
      gameNumber: draft.gameNumber,
      matchFormat: draft.matchFormat,
      blueTeam: { ...draft.blueTeam },
      redTeam: { ...draft.redTeam },
      blue: {
        ...fullState.scoreboard.blue,
        players: fullState.scoreboard.blue.players.map((p, idx) => {
          const pick = draft.bluePicks[idx];
          return {
            ...p,
            name: pick?.name || p.name,
            lane: pick?.lane || p.lane,
            hero: pick?.hero || p.hero,
            heroImg: pick?.heroImg || p.heroImg,
            photo: pick?.photo || p.photo,
            spell: pick?.spell || p.spell,
          };
        }),
      },
      red: {
        ...fullState.scoreboard.red,
        players: fullState.scoreboard.red.players.map((p, idx) => {
          const pick = draft.redPicks[idx];
          return {
            ...p,
            name: pick?.name || p.name,
            lane: pick?.lane || p.lane,
            hero: pick?.hero || p.hero,
            heroImg: pick?.heroImg || p.heroImg,
            photo: pick?.photo || p.photo,
            spell: pick?.spell || p.spell,
          };
        }),
      },
    });

    await onUpdateOtherSection("postgame", {
      ...fullState.postgame,
      tournamentName: draft.tournamentName,
      gameNumber: draft.gameNumber,
      blueTeam: {
        ...fullState.postgame.blueTeam,
        ...draft.blueTeam,
        bans: draft.blueBans.map((b) => ({ ...b })),
        players: fullState.postgame.blueTeam.players.map((p, idx) => {
          const pick = draft.bluePicks[idx];
          const ban = draft.blueBans[idx];
          return {
            ...p,
            name: pick?.name || p.name,
            lane: pick?.lane || p.lane,
            hero: pick?.hero || p.hero,
            heroImg: pick?.heroImg || p.heroImg,
            photo: pick?.photo || p.photo,
            spell: pick?.spell || p.spell,
            banHero: ban?.hero || "",
            banHeroImg: ban?.img || "",
          };
        }),
      },
      redTeam: {
        ...fullState.postgame.redTeam,
        ...draft.redTeam,
        bans: draft.redBans.map((b) => ({ ...b })),
        players: fullState.postgame.redTeam.players.map((p, idx) => {
          const pick = draft.redPicks[idx];
          const ban = draft.redBans[idx];
          return {
            ...p,
            name: pick?.name || p.name,
            lane: pick?.lane || p.lane,
            hero: pick?.hero || p.hero,
            heroImg: pick?.heroImg || p.heroImg,
            photo: pick?.photo || p.photo,
            spell: pick?.spell || p.spell,
            banHero: ban?.hero || "",
            banHeroImg: ban?.img || "",
          };
        }),
      },
    });

    setSyncMsg("Synced");
    setTimeout(() => setSyncMsg(null), 2500);
  };

  return (
    <div className="space-y-4 font-sans text-[#F1F5F9]">
      {/* Live Draft Control Bar + 18-Phase Timeline */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F]">
        {/* Row 1: Match Meta + Timer + Phase Controls + Utilities */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Match Meta */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={draft.tournamentName}
              onChange={(e) =>
                void onUpdate({ ...draft, tournamentName: e.target.value })
              }
              title="Tournament name"
              aria-label="Tournament name"
              placeholder="Tournament"
              className={`h-9 w-56 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-slate-300/60 focus:outline-none 2xl:w-64 ${FOCUS_RING}`}
            />
            <input
              type="text"
              value={draft.matchFormat}
              onChange={(e) =>
                void onUpdate({ ...draft, matchFormat: e.target.value })
              }
              title="Match format (e.g. BO3, BO5)"
              aria-label="Match format"
              placeholder="BO3"
              className={`h-9 w-28 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 text-center text-sm font-semibold text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-slate-300/60 focus:outline-none ${FOCUS_RING}`}
            />
            <div
              className="flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 transition-colors duration-150 ease-out hover:border-slate-400/40 focus-within:border-slate-300/60 focus-within:ring-2 focus-within:ring-slate-300/70"
              onClick={focusFieldControl}
              title="Game number"
            >
              <span className="text-[13px] font-medium text-[#94A3B8]">
                Game
              </span>
              <NumberInput
                min={1}
                value={draft.gameNumber}
                onValueChange={(gameNumber) =>
                  void onUpdate({
                    ...draft,
                    gameNumber,
                  })
                }
                aria-label="Game number"
                className="w-9 bg-transparent text-center font-display text-sm font-bold tabular-nums text-[#F1F5F9] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void onUpdate({
                  ...draft,
                  playVoiceLines: !draft.playVoiceLines,
                })
              }
              aria-pressed={draft.playVoiceLines}
              title={`Hero voice lines: ${draft.playVoiceLines ? "On" : "Off"}`}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                draft.playVoiceLines
                  ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9] hover:bg-[#2A3346]"
                  : "border-slate-400/25 bg-[#191F2B] text-[#94A3B8] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
              }`}
            >
              {draft.playVoiceLines ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>Voice</span>
            </button>
          </div>

          {/* Timer + Phase Advance Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`flex h-9 min-w-[68px] items-center justify-center rounded-lg border px-3 font-display text-lg font-bold tabular-nums transition-colors duration-150 ease-out ${
                draft.timerRunning
                  ? "border-slate-300/35 bg-[#191F2B] text-emerald-400"
                  : "border-slate-400/25 bg-[#0B0D11] text-[#F1F5F9]"
              }`}
            >
              {String(liveTimer).padStart(2, "0")}s
            </div>

            {/* Connected Timer Action Controls */}
            <div className="inline-flex h-9 overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
              <button
                type="button"
                onClick={handleTimerToggle}
                className={`inline-flex cursor-pointer items-center gap-1.5 px-3 text-sm font-semibold transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  draft.timerRunning
                    ? "bg-[#222A3A] text-[#F1F5F9] hover:bg-[#2A3346]"
                    : "text-[#F1F5F9] hover:bg-[#222A3A]"
                }`}
              >
                {draft.timerRunning ? (
                  <>
                    <Pause className="h-4 w-4" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Start
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleTimerReset()}
                title={`Reset timer to ${draft.timerDuration}s`}
                className={`inline-flex cursor-pointer items-center border-l border-slate-400/20 px-2.5 font-display text-sm font-semibold tabular-nums text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                {draft.timerDuration}s
              </button>
            </div>

            {/* Duration Presets Segmented Control */}
            <div
              role="group"
              aria-label="Timer duration presets"
              className="hidden h-9 overflow-hidden rounded-lg border border-slate-400/25 bg-[#0B0D11] 2xl:inline-flex"
            >
              {[30, 45, 60].map((sec, i) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() =>
                    void onUpdate({
                      ...draft,
                      timerDuration: sec,
                      timer: sec,
                      timerRunning: false,
                      timerUpdatedAt: null,
                    })
                  }
                  className={`cursor-pointer px-2.5 font-display text-[13px] font-semibold tabular-nums transition-colors duration-150 ease-out ${
                    i > 0 ? "border-l border-slate-400/15" : ""
                  } ${FOCUS_RING} ${
                    draft.timerDuration === sec
                      ? "bg-[#222A3A] text-[#F1F5F9]"
                      : "text-[#94A3B8] hover:bg-[#191F2B] hover:text-[#CBD5E1]"
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>

            <span className="mx-0.5 h-6 w-px bg-slate-400/15" />

            {/* Connected Prev / Next Stepper */}
            <div className="inline-flex h-9 overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
              <button
                type="button"
                onClick={() => handlePhaseChange(draft.currentPhase - 1)}
                disabled={draft.currentPhase <= 0}
                title="Previous draft phase"
                className={`inline-flex cursor-pointer items-center gap-1 px-2.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-35 ${FOCUS_RING}`}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <button
                type="button"
                onClick={() => handlePhaseChange(draft.currentPhase + 1)}
                disabled={isFinalPhase}
                title="Next draft phase (timer paused)"
                className={`inline-flex cursor-pointer items-center gap-1 border-l border-slate-400/20 px-2.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-35 ${FOCUS_RING}`}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Single Primary CTA */}
            <button
              type="button"
              disabled={forcing}
              onClick={() => void handleForceNextPhase()}
              title={
                isFinalPhase
                  ? "Advance controller to Post-Draft showcase"
                  : "Advance draft phase, reset and start timer"
              }
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-3.5 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
            >
              <FastForward className="h-4 w-4" />
              {isFinalPhase ? "Proceed to post-draft" : "Force next phase"}
            </button>
          </div>

          {/* Utility Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSwapSides}
              title="Swap Blue and Red sides"
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
            >
              <ArrowLeftRight className="h-4 w-4" />
              Swap sides
            </button>
            <button
              type="button"
              onClick={() => void handleSyncToDownstream()}
              title="Sync teams, picks, and bans to Post-Draft, Scoreboard, and Postgame"
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                syncMsg
                  ? "border-slate-300/35 bg-[#222A3A] text-emerald-400"
                  : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
              }`}
            >
              <RefreshCw className="h-4 w-4" />
              {syncMsg ?? "Sync all"}
            </button>
            <button
              type="button"
              onClick={handleResetDraft}
              title="Clear bans, picked heroes, and spells and reset phase/timer (keeps teams and players)"
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/15 bg-transparent px-3 text-sm font-medium text-[#94A3B8] transition-colors duration-150 ease-out hover:border-red-500/45 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
            >
              <RotateCcw className="h-4 w-4" />
              Reset draft
            </button>
          </div>
        </div>

        {/* Row 2: 18-Phase Horizontal Stepper */}
        <div className="flex items-center gap-3 overflow-x-auto border-t border-slate-400/15 px-4 py-2.5">
          <button
            type="button"
            onClick={openActivePhasePicker}
            title={
              currentPhaseDef.action === "adjustment"
                ? "Adjustment phase"
                : "Click or press Enter to open hero picker for this phase"
            }
            className={`flex h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-left transition-colors duration-150 ease-out ${FOCUS_RING} ${
              currentPhaseDef.side === "blue"
                ? "border-slate-400/25 bg-blue-500/[0.06] hover:bg-blue-500/10"
                : currentPhaseDef.side === "red"
                  ? "border-slate-400/25 bg-red-500/[0.06] hover:bg-red-500/10"
                  : "border-slate-400/25 bg-[#191F2B] hover:bg-[#222A3A]"
            }`}
          >
            <span className="font-display text-[13px] font-semibold tabular-nums text-[#94A3B8]">
              {draft.currentPhase + 1}/{DRAFT_PHASES.length}
            </span>
            <span
              className={`whitespace-nowrap text-sm font-semibold ${
                currentPhaseDef.side === "blue"
                  ? "text-blue-400"
                  : currentPhaseDef.side === "red"
                    ? "text-red-400"
                    : "text-[#F1F5F9]"
              }`}
            >
              {currentPhaseDef.label}
            </span>
            {currentPhaseDef.action !== "adjustment" && (
              <span className="text-[13px] text-[#94A3B8]">(Enter)</span>
            )}
          </button>

          {/* Grouped 18-Step Timeline */}
          <div className="flex flex-1 items-center gap-2">
            {DRAFT_STAGE_GROUPS.map((stage, stageIdx) => {
              const isStageActive = stage.indices.includes(draft.currentPhase);
              return (
                <div
                  key={stage.id}
                  className={`flex shrink-0 items-center gap-1 ${
                    stageIdx > 0 ? "border-l border-slate-400/15 pl-2" : ""
                  }`}
                >
                  <span
                    className={`pr-1 font-display text-[13px] font-semibold ${
                      isStageActive ? "text-[#F1F5F9]" : "text-[#94A3B8]"
                    }`}
                  >
                    {stage.shortName}
                  </span>
                  {stage.indices.map((idx) => {
                    const phase = DRAFT_PHASES[idx];
                    const isCurrent = draft.currentPhase === idx;
                    const isPast = idx < draft.currentPhase;
                    const activePhaseClasses =
                      phase.side === "blue"
                        ? "border-blue-400/45 bg-blue-500/15 text-blue-300"
                        : phase.side === "red"
                          ? "border-red-400/45 bg-red-500/15 text-red-300"
                          : "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]";
                    const upcomingTextClass =
                      phase.side === "blue"
                        ? "text-blue-400/85"
                        : phase.side === "red"
                          ? "text-red-400/85"
                          : "text-[#CBD5E1]";

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handlePhaseChange(idx)}
                        title={`Phase ${idx + 1}: ${phase.label}`}
                        className={`inline-flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-md border px-2 font-display text-[13px] font-semibold tabular-nums transition-colors duration-150 ease-out ${FOCUS_RING} ${
                          isCurrent
                            ? activePhaseClasses
                            : isPast
                              ? "border-slate-400/15 bg-[#0B0D11] text-[#94A3B8] hover:bg-[#191F2B] hover:text-[#F1F5F9]"
                              : `border-slate-400/20 bg-[#191F2B] ${upcomingTextClass} hover:bg-[#222A3A] hover:text-[#F1F5F9]`
                        }`}
                      >
                        {getShortPhaseCode(phase)}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Blue Side & Red Side Columns */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {(["blue", "red"] as const).map((side) => {
          const isBlue = side === "blue";
          const team = isBlue ? draft.blueTeam : draft.redTeam;
          const bans = isBlue ? draft.blueBans : draft.redBans;
          const picks = isBlue ? draft.bluePicks : draft.redPicks;

          const activeBanSlotClass = isBlue
            ? "!border-blue-400/60 !bg-blue-500/15 ring-1 ring-blue-400/60"
            : "!border-red-400/60 !bg-red-500/15 ring-1 ring-red-400/60";
          const activePickRowClass = isBlue
            ? "bg-blue-500/[0.08] ring-1 ring-inset ring-blue-400/45"
            : "bg-red-500/[0.08] ring-1 ring-inset ring-red-400/45";

          const isSideActive =
            currentPhaseDef.side === side || currentPhaseDef.side === "both";

          const updateTeam = (patch: Partial<typeof team>) => {
            void onUpdate(
              isBlue
                ? { ...draft, blueTeam: { ...draft.blueTeam, ...patch } }
                : { ...draft, redTeam: { ...draft.redTeam, ...patch } }
            );
          };

          const getAutoAdvancePatch = (): Partial<DraftState> => ({
            currentPhase: Math.min(
              DRAFT_PHASES.length - 1,
              draft.currentPhase + 1
            ),
            timer: draft.timerDuration,
            timerRunning: true,
            timerUpdatedAt: getServerNow(),
          });

          const updateBan = (
            idx: number,
            hero: { name: string; img: string }
          ) => {
            const nextBans = bans.map((b, i) =>
              i === idx ? { hero: hero.name, img: hero.img } : b
            );
            const isHeroSelected = Boolean(hero.name.trim());
            const shouldAutoAdvance =
              isHeroSelected &&
              !isFinalPhase &&
              currentPhaseDef.action === "ban" &&
              currentPhaseDef.side === side &&
              currentPhaseDef.slots.includes(idx) &&
              currentPhaseDef.slots.every((slotIdx) =>
                Boolean(nextBans[slotIdx]?.hero.trim())
              );

            void onUpdate({
              ...draft,
              ...(isBlue ? { blueBans: nextBans } : { redBans: nextBans }),
              ...(shouldAutoAdvance ? getAutoAdvancePatch() : {}),
            });
          };

          const updatePick = (
            idx: number,
            patch: Partial<(typeof picks)[number]>
          ) => {
            const nextPicks = picks.map((p, i) =>
              i === idx ? { ...p, ...patch } : p
            );
            const isHeroSelected =
              "hero" in patch && Boolean(patch.hero?.trim());
            const shouldAutoAdvance =
              isHeroSelected &&
              !isFinalPhase &&
              currentPhaseDef.action === "pick" &&
              currentPhaseDef.side === side &&
              currentPhaseDef.slots.includes(idx) &&
              currentPhaseDef.slots.every((slotIdx) =>
                Boolean(nextPicks[slotIdx]?.hero.trim())
              );

            void onUpdate({
              ...draft,
              ...(isBlue ? { bluePicks: nextPicks } : { redPicks: nextPicks }),
              ...(shouldAutoAdvance ? getAutoAdvancePatch() : {}),
            });
          };

          return (
            <section
              key={side}
              className="overflow-hidden rounded-xl border border-slate-400/15 bg-[#12161F]"
            >
              {/* Team Header Strip */}
              <div
                className={`border-b border-slate-400/15 px-4 py-3 ${
                  isBlue ? "bg-blue-500/[0.06]" : "bg-red-500/[0.06]"
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <h3
                      className={`font-display text-lg font-semibold ${
                        isBlue ? "text-blue-400" : "text-red-400"
                      }`}
                    >
                      {isBlue ? "Blue side" : "Red side"}
                    </h3>
                    {isSideActive && (
                      <span
                        className={`text-[13px] font-semibold ${
                          isBlue ? "text-blue-300" : "text-red-300"
                        }`}
                      >
                        {currentPhaseDef.action === "adjustment"
                          ? "Adjusting roster"
                          : "Active turn"}
                      </span>
                    )}
                  </div>
                  <span className="text-[13px] text-[#94A3B8]">
                    Tag and series score
                  </span>
                </div>

                {/* Single Row: Logo + Team Name + Tag + Score */}
                <div className="flex items-center gap-2">
                  <LogoUploadButton
                    value={team.logo}
                    onChange={(url) => updateTeam({ logo: url })}
                    category="logo"
                    title={`Upload ${isBlue ? "Blue" : "Red"} team logo`}
                    onUploaded={onReloadAssets}
                  />
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => updateTeam({ name: e.target.value })}
                    placeholder={isBlue ? "Blue team name" : "Red team name"}
                    aria-label={isBlue ? "Blue team name" : "Red team name"}
                    className={`h-10 min-w-0 flex-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-semibold text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-slate-300/60 focus:outline-none ${FOCUS_RING}`}
                  />
                  <input
                    type="text"
                    value={team.shortName}
                    onChange={(e) => updateTeam({ shortName: e.target.value })}
                    placeholder="Tag"
                    title="Team tag"
                    aria-label={`${isBlue ? "Blue" : "Red"} team tag`}
                    className={`h-10 w-20 shrink-0 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2 text-center font-display text-sm font-semibold text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-slate-300/60 focus:outline-none ${FOCUS_RING}`}
                  />
                  <div className="inline-flex h-10 shrink-0 items-center overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
                    <button
                      type="button"
                      onClick={() =>
                        updateTeam({ score: Math.max(0, team.score - 1) })
                      }
                      aria-label={`Decrease ${isBlue ? "Blue" : "Red"} score`}
                      className={`inline-flex h-full w-9 cursor-pointer items-center justify-center text-sm font-bold text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-display text-lg font-bold tabular-nums text-[#F1F5F9]">
                      {team.score}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateTeam({ score: team.score + 1 })}
                      aria-label={`Increase ${isBlue ? "Blue" : "Red"} score`}
                      className={`inline-flex h-full w-9 cursor-pointer items-center justify-center text-sm font-bold text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* 5 Bans Row */}
              <div className="border-b border-slate-400/15 px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#94A3B8]">
                    Bans (5)
                  </span>
                  {currentPhaseDef.action === "ban" &&
                    currentPhaseDef.side === side && (
                      <span
                        className={`text-[13px] font-semibold ${
                          isBlue ? "text-blue-300" : "text-red-300"
                        }`}
                      >
                        Active ban:{" "}
                        {currentPhaseDef.slots.map((s) => `#${s + 1}`).join(", ")}
                      </span>
                    )}
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {bans.map((ban, idx) => {
                    const isTargetedBan =
                      currentPhaseDef.action === "ban" &&
                      currentPhaseDef.side === side &&
                      currentPhaseDef.slots.includes(idx);

                    return (
                      <HeroPickerButton
                        key={idx}
                        buttonRef={(el) => {
                          slotButtonRefs.current[`${side}-ban-${idx}`] = el;
                        }}
                        heroes={heroes}
                        selectedHero={ban.hero}
                        selectedImg={ban.img}
                        excludedHeroes={usedHeroes}
                        onSelect={(h) => updateBan(idx, h)}
                        size="ban"
                        placeholder={`B${idx + 1}`}
                        accent={side}
                        className={isTargetedBan ? activeBanSlotClass : ""}
                      />
                    );
                  })}
                </div>
              </div>

              {/* 5 Picks and Roster (Flat Divider-Separated Rows) */}
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-slate-400/15 px-4 py-2.5">
                  <span className="text-[13px] font-semibold text-[#94A3B8]">
                    Picks and roster (5)
                  </span>
                  {isAdjusting ? (
                    <span className="text-[13px] font-medium text-amber-300">
                      {swapSelection?.side === side
                        ? `Select second player to swap with P${swapSelection.idx + 1}`
                        : "Select two players to swap heroes"}
                    </span>
                  ) : (
                    currentPhaseDef.action === "pick" &&
                    currentPhaseDef.side === side && (
                      <span
                        className={`text-[13px] font-semibold ${
                          isBlue ? "text-blue-300" : "text-red-300"
                        }`}
                      >
                        Active pick:{" "}
                        {currentPhaseDef.slots.map((s) => `#${s + 1}`).join(" & ")}
                      </span>
                    )
                  )}
                </div>

                <div className="divide-y divide-slate-400/15">
                  {picks.map((pick, idx) => {
                    const isTargetedPick =
                      currentPhaseDef.action === "pick" &&
                      currentPhaseDef.side === side &&
                      currentPhaseDef.slots.includes(idx);
                    const takenLanes = picks
                      .filter((_, i) => i !== idx)
                      .map((p) => p.lane)
                      .filter((l): l is LaneRole => Boolean(l) && l !== "none");
                    const selectedSpell = pick.spell ?? "";
                    const spellAsset = spells.find(
                      (s) => s.name === selectedSpell
                    );
                    const spellPreviewUrl = selectedSpell
                      ? spellAsset?.img ||
                        `/assets/Itemandspell/${encodeURIComponent(
                          selectedSpell
                        )}.png`
                      : "";

                    const isSwapSelected =
                      swapSelection?.side === side && swapSelection.idx === idx;
                    const isSwapTarget =
                      swapSelection?.side === side && swapSelection.idx !== idx;

                    return (
                      <div
                        key={idx}
                        className={`flex flex-wrap items-center gap-1.5 px-3 py-2 transition-colors duration-150 ease-out sm:flex-nowrap ${
                          isSwapSelected
                            ? "bg-[#222A3A] ring-1 ring-inset ring-slate-300/50"
                            : isTargetedPick
                              ? activePickRowClass
                              : "hover:bg-[#191F2B]/50"
                        }`}
                      >
                        <span
                          className={`inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-md font-display text-sm font-bold tabular-nums ${
                            isSwapSelected
                              ? "bg-[#F1F5F9] text-[#0B0D11]"
                              : isTargetedPick
                                ? isBlue
                                  ? "bg-blue-500/20 text-blue-300"
                                  : "bg-red-500/20 text-red-300"
                                : "bg-[#191F2B] text-[#94A3B8]"
                          }`}
                          title={
                            isTargetedPick
                              ? `Active pick #${idx + 1}`
                              : `Pick #${idx + 1}`
                          }
                        >
                          {idx + 1}
                        </span>

                        {isAdjusting && (
                          <button
                            type="button"
                            onClick={() => handleSwapPlayerSlot(side, idx)}
                            title={
                              isSwapSelected
                                ? "Cancel swap"
                                : isSwapTarget
                                  ? `Swap this player with P${(swapSelection?.idx ?? 0) + 1}`
                                  : "Select this player to swap onto another hero"
                            }
                            className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-semibold transition-colors duration-150 ease-out ${FOCUS_RING} ${
                              isSwapSelected
                                ? "border-[#F1F5F9] bg-[#F1F5F9] text-[#0B0D11]"
                                : isSwapTarget
                                  ? "border-slate-300/40 bg-[#222A3A] text-[#F1F5F9] hover:bg-[#2A3346]"
                                  : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                            }`}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            {isSwapSelected
                              ? "Cancel"
                              : isSwapTarget
                                ? "Swap here"
                                : "Swap"}
                          </button>
                        )}

                        <div className="min-w-[136px] flex-[1.4]">
                          <HeroPickerButton
                            buttonRef={(el) => {
                              slotButtonRefs.current[`${side}-pick-${idx}`] = el;
                            }}
                            heroes={heroes}
                            selectedHero={pick.hero}
                            selectedImg={pick.heroImg}
                            excludedHeroes={usedHeroes}
                            onSelect={(h) =>
                              updatePick(idx, { hero: h.name, heroImg: h.img })
                            }
                            size="sm"
                            compact
                            placeholder={`Pick ${idx + 1}`}
                            accent={side}
                          />
                        </div>

                        <input
                          type="text"
                          value={pick.name}
                          onChange={(e) =>
                            updatePick(idx, { name: e.target.value })
                          }
                          placeholder={`Player ${idx + 1}`}
                          aria-label={`${isBlue ? "Blue" : "Red"} player ${idx + 1} name`}
                          className={`h-9 min-w-[92px] flex-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 text-sm font-medium text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-slate-300/60 focus:outline-none ${FOCUS_RING}`}
                        />

                        <div
                          className="flex h-9 w-[108px] shrink-0 items-center gap-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-1.5 transition-colors duration-150 ease-out hover:border-slate-400/40 focus-within:border-slate-300/60 focus-within:ring-2 focus-within:ring-slate-300/70"
                          title={
                            selectedSpell
                              ? `Battle spell: ${selectedSpell}`
                              : "Select battle spell"
                          }
                        >
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-400/20 bg-[#0B0D11]">
                            {spellPreviewUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={spellPreviewUrl}
                                alt={selectedSpell}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-[13px] font-medium text-[#94A3B8]">
                                -
                              </span>
                            )}
                          </div>
                          <select
                            value={selectedSpell}
                            onChange={(e) =>
                              updatePick(idx, { spell: e.target.value })
                            }
                            aria-label={`${isBlue ? "Blue" : "Red"} Player ${idx + 1} Battle Spell`}
                            className="h-full min-w-0 flex-1 cursor-pointer bg-transparent text-[13px] font-medium text-[#F1F5F9] focus:outline-none"
                          >
                            <option
                              value=""
                              className="bg-[#12161F] text-[#94A3B8]"
                            >
                              Spell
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

                        <div className="w-[82px] shrink-0">
                          <LaneSelect
                            value={pick.lane}
                            disabledLanes={takenLanes}
                            compact
                            onChange={(lane: LaneRole) =>
                              updatePick(idx, { lane })
                            }
                          />
                        </div>

                        <PlayerPhotoPicker
                          assets={assets}
                          value={pick.photo}
                          compact
                          onChange={(url) => updatePick(idx, { photo: url })}
                          onUploaded={onReloadAssets}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
