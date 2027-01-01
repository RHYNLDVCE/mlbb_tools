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
  { id: "adjustment", name: "Adjustment", shortName: "ADJ", indices: [17] },
] as const;

function getShortPhaseCode(phase: DraftPhaseDefinition): string {
  if (phase.action === "adjustment") return "ADJ";
  const prefix = phase.side === "blue" ? "B" : "R";
  if (phase.slots.length === 0) return prefix;
  return phase.slots.map((s) => `${prefix}${s + 1}`).join("+");
}

export function DraftController({
  draft,
  fullState,
  assets,
  onUpdate,
  onReset,
  onUpdateOtherSection,
  onSequenceNext,
  onReloadAssets,
}: DraftControllerProps) {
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

  // Clear pending player swap selection when leaving adjustment phase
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

    // Swap player identity (name, lane, photo, spell) onto each other's selected hero slot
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

  // Open the hero picker for the active phase's next empty slot (or first slot if all filled)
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

  // Press Enter anywhere on the Draft screen to open the active ban/pick hero picker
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
        // Countdown already hit 0: restart cleanly from full duration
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

    setSyncMsg("Synced!");
    setTimeout(() => setSyncMsg(null), 2500);
  };

  return (
    <div className="space-y-2.5">
      {/* Compact Top Draft Control + 18-Phase Stepper Strip */}
      <div className="rounded-xl border border-white/15 bg-[#0A0A0A] px-3 py-2 space-y-1.5">
        {/* Row 1: Match Meta + Timer + Phase Controls + Utilities */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {/* Compact Match Fields */}
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={draft.tournamentName}
              onChange={(e) =>
                void onUpdate({ ...draft, tournamentName: e.target.value })
              }
              title="Tournament Name"
              placeholder="Tournament"
              className="h-9 w-40 rounded-lg border border-white/15 bg-black px-2.5 text-base font-medium text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none 2xl:w-48"
            />
            <input
              type="text"
              value={draft.matchFormat}
              onChange={(e) =>
                void onUpdate({ ...draft, matchFormat: e.target.value })
              }
              title="Match Format (e.g. BO3, BO5)"
              placeholder="BO3"
              className="h-9 w-16 rounded-lg border border-white/15 bg-black px-2 text-center text-base font-semibold uppercase text-white focus:border-white/50 focus:outline-none"
            />
            <div
              className="flex h-9 cursor-pointer items-center rounded-lg border border-white/15 bg-black px-2 focus-within:border-white/50"
              onClick={focusFieldControl}
              title="Game Number"
            >
              <span className="text-sm font-bold uppercase text-[#A1A1AA]">
                G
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
                className="w-10 bg-transparent text-center text-base font-bold text-white focus:outline-none"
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
              title={`Hero Voice Lines: ${draft.playVoiceLines ? "ON" : "OFF"}`}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-base font-semibold transition ${
                draft.playVoiceLines
                  ? "border-white bg-white text-black hover:bg-neutral-200"
                  : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
              }`}
            >
              {draft.playVoiceLines ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>SFX</span>
            </button>
          </div>

          {/* Timer + Phase Advance Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className={`flex h-9 min-w-[66px] items-center justify-center rounded-lg border px-2.5 font-mono text-2xl font-black ${
                draft.timerRunning
                  ? "border-white bg-white text-black"
                  : "border-white/20 bg-black text-white"
              }`}
            >
              {String(liveTimer).padStart(2, "0")}s
            </div>
            <button
              type="button"
              onClick={handleTimerToggle}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-base font-bold transition ${
                draft.timerRunning
                  ? "border border-white/25 bg-[#111111] text-white hover:border-white/50"
                  : "bg-white text-black hover:bg-neutral-200"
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
              className="inline-flex h-9 items-center rounded-lg border border-white/15 bg-[#111111] px-2.5 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
            >
              {draft.timerDuration}s
            </button>
            <div className="hidden items-center gap-1 2xl:flex">
              {[30, 45, 60].map((sec) => (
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
                  className={`h-8 rounded-md border px-2 text-sm font-bold transition ${
                    draft.timerDuration === sec
                      ? "border-white bg-white text-black"
                      : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>

            <span className="mx-0.5 h-6 w-px bg-white/15" />

            <button
              type="button"
              onClick={() => handlePhaseChange(draft.currentPhase - 1)}
              disabled={draft.currentPhase <= 0}
              title="Previous Draft Phase"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-[#111111] px-2.5 text-base font-semibold text-white hover:border-white/40 hover:bg-white/10 disabled:opacity-35 transition"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => handlePhaseChange(draft.currentPhase + 1)}
              disabled={isFinalPhase}
              title="Next Draft Phase (timer paused)"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-[#111111] px-2.5 text-base font-semibold text-white hover:border-white/40 hover:bg-white/10 disabled:opacity-35 transition"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={forcing}
              onClick={() => void handleForceNextPhase()}
              title={
                isFinalPhase
                  ? "Advance Sequential Controller straight to Post Drafting"
                  : "Immediately advance draft phase, reset & start timer"
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[17px] font-black uppercase tracking-wide text-black hover:bg-neutral-200 disabled:opacity-50 transition"
            >
              <FastForward className="h-4 w-4" />
              {isFinalPhase ? "Force → Post Draft" : "Force Next Phase"}
            </button>
          </div>

          {/* Utility Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSwapSides}
              title="Swap Blue & Red Sides"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-2.5 text-base font-semibold text-white hover:border-white/40 hover:bg-white/10 transition"
            >
              <ArrowLeftRight className="h-4 w-4" />
              Swap
            </button>
            <button
              type="button"
              onClick={() => void handleSyncToDownstream()}
              title="Sync teams, picks & bans to Post-Draft, Scoreboard & Postgame"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-base font-semibold transition ${
                syncMsg
                  ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300"
                  : "border-white/25 bg-[#111111] text-white hover:border-white/50 hover:bg-white/10"
              }`}
            >
              <RefreshCw className="h-4 w-4" />
              {syncMsg ?? "Sync"}
            </button>
            <button
              type="button"
              onClick={handleResetDraft}
              title="Clear bans, picked heroes & spells and reset phase/timer (keeps teams & players)"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-2.5 text-base font-semibold text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>

        {/* Row 2: Single Horizontal 18-Phase Draft Stepper */}
        <div className="flex items-center gap-2 overflow-x-auto border-t border-white/10 pt-1.5">
          {/* Active Phase Summary Badge (click or press Enter to open hero picker) */}
          <button
            type="button"
            onClick={openActivePhasePicker}
            title={
              currentPhaseDef.action === "adjustment"
                ? "Adjustment phase"
                : "Click or press Enter to open hero selection for this phase"
            }
            className={`flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-md border border-white/20 border-l-4 bg-black px-2.5 transition hover:border-white/50 ${
              currentPhaseDef.side === "blue"
                ? "border-l-[#3B82F6]"
                : currentPhaseDef.side === "red"
                  ? "border-l-[#EF4444]"
                  : "border-l-white"
            }`}
          >
            <span className="font-mono text-sm font-bold text-[#A1A1AA]">
              {draft.currentPhase + 1}/{DRAFT_PHASES.length}
            </span>
            <span className="whitespace-nowrap text-base font-black uppercase tracking-wide text-white">
              {currentPhaseDef.label}
            </span>
            {currentPhaseDef.action !== "adjustment" && (
              <span className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#E4E4E7]">
                Enter ↵
              </span>
            )}
          </button>

          {/* Grouped 18-Step Horizontal Strip */}
          <div className="flex flex-1 items-center gap-1.5">
            {DRAFT_STAGE_GROUPS.map((stage) => {
              const isStageActive = stage.indices.includes(draft.currentPhase);
              return (
                <div
                  key={stage.id}
                  className={`flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 transition ${
                    isStageActive
                      ? "border-white/35 bg-[#141414]"
                      : "border-white/10 bg-black"
                  }`}
                >
                  <span
                    className={`px-1 text-sm font-black uppercase tracking-wider ${
                      isStageActive ? "text-white" : "text-[#A1A1AA]"
                    }`}
                  >
                    {stage.shortName}
                  </span>
                  {stage.indices.map((idx) => {
                    const phase = DRAFT_PHASES[idx];
                    const isCurrent = draft.currentPhase === idx;
                    const isPast = idx < draft.currentPhase;
                    const sideBorderClass = isCurrent
                      ? ""
                      : phase.side === "blue"
                        ? "border-l-[#3B82F6]"
                        : phase.side === "red"
                          ? "border-l-[#EF4444]"
                          : "border-l-white";

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handlePhaseChange(idx)}
                        title={`Phase ${idx + 1}: ${phase.label}`}
                        className={`inline-flex h-8 items-center rounded border border-l-2 px-2 text-sm font-bold transition ${sideBorderClass} ${
                          isCurrent
                            ? "border-[#C24A54] bg-[#C24A54] text-[#DCE0E6]"
                            : isPast
                              ? "border-white/10 bg-white/5 text-[#A1A1AA] hover:border-white/40 hover:text-white"
                              : "border-white/15 bg-black text-[#E4E4E7] hover:border-white/40 hover:text-white"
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
      </div>

      {/* Blue Side & Red Side Columns */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {(["blue", "red"] as const).map((side) => {
          const isBlue = side === "blue";
          const team = isBlue ? draft.blueTeam : draft.redTeam;
          const bans = isBlue ? draft.blueBans : draft.redBans;
          const picks = isBlue ? draft.bluePicks : draft.redPicks;
          const sideAccentColor = isBlue
            ? "border-t-[#3B82F6]"
            : "border-t-[#EF4444]";
          const activeBanSlotClass = isBlue
            ? "!border-[#60A5FA] !border-l-[#93C5FD] !bg-[#3B82F6]/30 ring-2 ring-[#60A5FA] shadow-[0_0_20px_rgba(59,130,246,0.85)]"
            : "!border-[#F87171] !border-l-[#FCA5A5] !bg-[#EF4444]/30 ring-2 ring-[#F87171] shadow-[0_0_20px_rgba(239,68,68,0.85)]";
          const activePickRowClass =
            "border-[#C24A54] bg-[#C24A54]/10 ring-1 ring-[#C24A54]/45";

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
            <div
              key={side}
              className={`rounded-xl border border-white/15 border-t-2 ${sideAccentColor} bg-[#0A0A0A] p-3 space-y-2.5`}
            >
              {/* Side Label + Single-Row Team Header (Logo + Name + Tag + Score) */}
              <div className="space-y-1.5 border-b border-white/15 pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-xl font-black uppercase tracking-wider text-white">
                      {isBlue ? "Blue Side" : "Red Side"}
                    </h3>
                    {isSideActive && (
                      <span className="rounded bg-[#C24A54] px-2 py-0.5 text-sm font-black uppercase tracking-wider text-[#DCE0E6]">
                        {currentPhaseDef.action === "adjustment"
                          ? "ADJUSTING"
                          : "ON TURN"}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    <span>Tag</span>
                    <span className="text-white/25">•</span>
                    <span>Score</span>
                  </div>
                </div>

                {/* ONE single row: [Logo 44x44] [Team Name] [Tag w-20] [Score - 0 +] */}
                <div className="flex items-center gap-2">
                  <LogoUploadButton
                    value={team.logo}
                    onChange={(url) => updateTeam({ logo: url })}
                    category="logo"
                    title={`Upload ${isBlue ? "Blue" : "Red"} Team Logo`}
                    onUploaded={onReloadAssets}
                  />
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => updateTeam({ name: e.target.value })}
                    placeholder={isBlue ? "Blue Team Name" : "Red Team Name"}
                    className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-black px-3 text-[17px] font-semibold text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={team.shortName}
                    onChange={(e) => updateTeam({ shortName: e.target.value })}
                    placeholder="TAG"
                    title="Team Tag"
                    className="h-11 w-20 shrink-0 rounded-lg border border-white/15 bg-black px-2 text-center text-base font-bold uppercase text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                  />
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateTeam({ score: Math.max(0, team.score - 1) })
                      }
                      className="inline-flex h-11 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#111111] text-xl font-bold text-white hover:border-white/40 transition"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-mono text-2xl font-black text-white">
                      {team.score}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateTeam({ score: team.score + 1 })}
                      className="inline-flex h-11 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#111111] text-xl font-bold text-white hover:border-white/40 transition"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* 5 Bans in ONE single 5-column horizontal row */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold uppercase tracking-wider text-[#A1A1AA]">
                    5 Bans
                  </span>
                  {currentPhaseDef.action === "ban" &&
                    currentPhaseDef.side === side && (
                      <span
                        className={`rounded px-2 py-0.5 text-sm font-black uppercase tracking-wider shadow-sm ${
                          isBlue
                            ? "bg-[#3B82F6] text-white shadow-[0_0_12px_rgba(59,130,246,0.75)]"
                            : "bg-[#EF4444] text-white shadow-[0_0_12px_rgba(239,68,68,0.75)]"
                        }`}
                      >
                        Active Ban:{" "}
                        {currentPhaseDef.slots.map((s) => `#${s + 1}`).join(", ")}
                      </span>
                    )}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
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

              {/* 5 Picks & Roster — ONE single horizontal row per player */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold uppercase tracking-wider text-[#A1A1AA]">
                    5 Picks &amp; Roster
                  </span>
                  {isAdjusting ? (
                    <span className="rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-200">
                      {swapSelection?.side === side
                        ? `Select 2nd player to swap with P${swapSelection.idx + 1}`
                        : "Adjustment: Click Swap on 2 players"}
                    </span>
                  ) : (
                    currentPhaseDef.action === "pick" &&
                    currentPhaseDef.side === side && (
                      <span className="text-sm font-bold uppercase tracking-wider text-[#D96B74]">
                        Active Pick:{" "}
                        {currentPhaseDef.slots.map((s) => `#${s + 1}`).join(" & ")}
                      </span>
                    )
                  )}
                </div>
                <div className="space-y-1.5">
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
                        className={`flex items-center gap-1.5 rounded-lg border p-1.5 transition ${
                          isSwapSelected
                            ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/60"
                            : isTargetedPick
                              ? activePickRowClass
                              : "border-white/15 bg-black"
                        }`}
                      >
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono text-sm font-black ${
                            isSwapSelected
                              ? "bg-amber-400 text-black"
                              : isTargetedPick
                                ? "bg-[#C24A54] text-[#DCE0E6]"
                                : "bg-[#111111] text-[#A1A1AA]"
                          }`}
                          title={
                            isTargetedPick
                              ? `Active Pick #${idx + 1}`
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
                            className={`inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs font-black uppercase tracking-wider transition ${
                              isSwapSelected
                                ? "border-amber-300 bg-amber-400 text-black"
                                : isSwapTarget
                                  ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35"
                                  : "border-white/25 bg-[#111111] text-white hover:border-white/60 hover:bg-white/10"
                            }`}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            {isSwapSelected
                              ? "Cancel"
                              : isSwapTarget
                                ? "Swap Here"
                                : "Swap"}
                          </button>
                        )}

                        <div className="min-w-0 flex-1">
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
                          className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#111111] px-2.5 text-base font-medium text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                        />

                        <div
                          className="flex h-10 w-36 shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-black px-1.5 focus-within:border-white/50"
                          title={selectedSpell ? `Battle Spell: ${selectedSpell}` : "Select Battle Spell"}
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-[#111111]">
                            {spellPreviewUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={spellPreviewUrl}
                                alt={selectedSpell}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-[10px] font-bold uppercase text-neutral-500">
                                SP
                              </span>
                            )}
                          </div>
                          <select
                            value={selectedSpell}
                            onChange={(e) =>
                              updatePick(idx, { spell: e.target.value })
                            }
                            aria-label={`${isBlue ? "Blue" : "Red"} Player ${idx + 1} Battle Spell`}
                            className="h-full min-w-0 flex-1 cursor-pointer bg-transparent text-sm font-medium text-white focus:outline-none"
                          >
                            <option value="" className="bg-black text-neutral-400">
                              Spell
                            </option>
                            {spells.map((s) => (
                              <option
                                key={s.name}
                                value={s.name}
                                className="bg-black text-white"
                              >
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="w-24 shrink-0">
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
