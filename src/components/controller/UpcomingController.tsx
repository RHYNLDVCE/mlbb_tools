"use client";

import React, { useEffect, useState } from "react";
import { Clock, Pause, Play, RotateCcw, X } from "lucide-react";
import type { ImportedTeam, RosterState, UpcomingState } from "@/types/tournament";
import { getServerNow } from "@/hooks/useRealtimeState";
import {
  focusFieldControl,
  ImageUploadInput,
  NumberInput,
} from "./AssetPicker";
import { computeLiveTimerSeconds, formatSecondsMMSS } from "./types";

interface UpcomingControllerProps {
  upcoming: UpcomingState;
  roster?: RosterState;
  onUpdate: (next: UpcomingState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onReloadAssets: () => void;
}

const PRESET_FORMATS = [
  { label: "Bo1", value: "BEST OF 1" },
  { label: "Bo3", value: "BEST OF 3" },
  { label: "Bo5", value: "BEST OF 5" },
  { label: "Bo7", value: "BEST OF 7" },
];

const TIMER_PRESETS = [
  { label: "1m", sec: 60 },
  { label: "3m", sec: 180 },
  { label: "5m", sec: 300 },
  { label: "10m", sec: 600 },
  { label: "15m", sec: 900 },
];

const INPUT_CLASS =
  "min-h-[40px] w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70";

export function UpcomingController({
  upcoming,
  roster,
  onUpdate,
  onReset,
  onReloadAssets,
}: UpcomingControllerProps) {
  const [liveSec, setLiveSec] = useState(upcoming.timer.seconds);
  const [confirmReset, setConfirmReset] = useState(false);
  const importedTeams = roster?.teams ?? [];
  const nameDisplay = roster?.nameDisplay ?? "ign";

  const getTeamTag = (t: ImportedTeam): string =>
    t.tag?.trim() ||
    t.name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) ||
    "TEAM";

  useEffect(() => {
    const tick = () => {
      setLiveSec(computeLiveTimerSeconds(upcoming.timer, "down"));
    };
    tick();
    if (!upcoming.timer.running) return;
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [upcoming.timer]);

  useEffect(() => {
    if (!confirmReset) return;
    const id = setTimeout(() => setConfirmReset(false), 5000);
    return () => clearTimeout(id);
  }, [confirmReset]);

  const handleToggleTimer = () => {
    if (upcoming.timer.running) {
      const remaining = computeLiveTimerSeconds(upcoming.timer, "down");
      void onUpdate({
        ...upcoming,
        timer: {
          ...upcoming.timer,
          seconds: remaining,
          running: false,
          updatedAt: null,
        },
      });
    } else {
      const startSec =
        upcoming.timer.seconds > 0
          ? upcoming.timer.seconds
          : upcoming.timer.duration || 300;
      void onUpdate({
        ...upcoming,
        timer: {
          ...upcoming.timer,
          seconds: startSec,
          running: true,
          updatedAt: getServerNow(),
        },
      });
    }
  };

  const handleResetTimer = (sec?: number) => {
    const nextSec = sec ?? upcoming.timer.duration;
    void onUpdate({
      ...upcoming,
      timer: {
        seconds: nextSec,
        duration: nextSec,
        running: false,
        updatedAt: null,
      },
    });
  };

  const handleSafeReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    void onReset();
  };

  return (
    <div className="space-y-6">
      {/* Event Info & Countdown Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Event & Series Info */}
        <section className="rounded-xl border border-slate-400/15 bg-[#12161F] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 px-5 py-4">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
              Event and series info
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSafeReset}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  confirmReset
                    ? "border-red-500 bg-red-600 text-white hover:bg-red-500"
                    : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                }`}
              >
                <RotateCcw className="h-4 w-4" />
                {confirmReset ? "Confirm reset" : "Reset"}
              </button>
              {confirmReset && (
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  aria-label="Cancel reset"
                  className={`inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 py-1.5 text-sm text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="cursor-pointer" onClick={focusFieldControl}>
                <label
                  htmlFor="upcoming-tournament-name"
                  className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
                >
                  Tournament name
                </label>
                <input
                  id="upcoming-tournament-name"
                  type="text"
                  value={upcoming.tournamentName}
                  onChange={(e) =>
                    void onUpdate({
                      ...upcoming,
                      tournamentName: e.target.value,
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div className="cursor-pointer" onClick={focusFieldControl}>
                <label
                  htmlFor="upcoming-badge-text"
                  className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
                >
                  Broadcast label
                </label>
                <input
                  id="upcoming-badge-text"
                  type="text"
                  value={upcoming.badgeText}
                  onChange={(e) =>
                    void onUpdate({ ...upcoming, badgeText: e.target.value })
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <ImageUploadInput
              label="Tournament logo"
              value={upcoming.tournamentLogo}
              onChange={(url) =>
                void onUpdate({ ...upcoming, tournamentLogo: url })
              }
              category="logo"
              onUploaded={onReloadAssets}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="upcoming-match-format"
                className="block text-[13px] font-medium text-[#94A3B8]"
              >
                Match format
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  id="upcoming-match-format"
                  type="text"
                  value={upcoming.matchFormat}
                  onChange={(e) =>
                    void onUpdate({ ...upcoming, matchFormat: e.target.value })
                  }
                  className="min-h-[40px] w-40 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-semibold text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                />
                <div
                  role="group"
                  aria-label="Match format presets"
                  className="inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B] p-0.5"
                >
                  {PRESET_FORMATS.map((fmt) => {
                    const active = upcoming.matchFormat === fmt.value;
                    return (
                      <button
                        key={fmt.value}
                        type="button"
                        onClick={() =>
                          void onUpdate({ ...upcoming, matchFormat: fmt.value })
                        }
                        className={`min-h-[36px] rounded-md border px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                          active
                            ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                            : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                        }`}
                      >
                        {fmt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Countdown Controls */}
        <section className="rounded-xl border border-slate-400/15 bg-[#12161F] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 px-5 py-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#CBD5E1]" />
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
                Countdown timer
              </h2>
            </div>
            <div
              aria-live="polite"
              className={`rounded-lg border px-3.5 py-1 font-display text-lg font-bold tabular-nums transition-colors duration-150 ease-out ${
                upcoming.timer.running
                  ? "border-slate-300/35 bg-[#222A3A] text-emerald-400"
                  : "border-slate-400/25 bg-[#191F2B] text-[#F1F5F9]"
              }`}
            >
              {upcoming.timerFormat === "min"
                ? `${Math.ceil(liveSec / 60)} min`
                : formatSecondsMMSS(liveSec)}
            </div>
          </div>

          <div className="space-y-5 p-5">
            {/* Primary playback row */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleTimer}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  upcoming.timer.running
                    ? "border border-slate-400/25 bg-[#191F2B] text-[#F1F5F9] hover:bg-[#222A3A]"
                    : "bg-[#F1F5F9] text-[#0B0D11] hover:bg-white"
                }`}
              >
                {upcoming.timer.running ? (
                  <>
                    <Pause className="h-4 w-4" /> Pause timer
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Start timer
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleResetTimer()}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 py-2 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                <RotateCcw className="h-4 w-4" /> Reset timer
              </button>

              <div
                role="group"
                aria-label="Timer display format"
                className="ml-auto inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B] p-0.5"
              >
                {(["mmss", "min"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() =>
                      void onUpdate({ ...upcoming, timerFormat: fmt })
                    }
                    className={`min-h-[36px] rounded-md border px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                      upcoming.timerFormat === fmt
                        ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                        : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    {fmt === "mmss" ? "MM:SS" : "Minutes"}
                  </button>
                ))}
              </div>
            </div>

            {/* Presets + Custom duration */}
            <div className="space-y-3 border-t border-slate-400/15 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <span className="block text-[13px] font-medium text-[#94A3B8]">
                    Duration presets
                  </span>
                  <div
                    role="group"
                    aria-label="Countdown duration presets"
                    className="inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B] p-0.5"
                  >
                    {TIMER_PRESETS.map((p) => (
                      <button
                        key={p.sec}
                        type="button"
                        onClick={() => handleResetTimer(p.sec)}
                        className={`min-h-[36px] rounded-md border px-3 py-1.5 text-sm font-medium tabular-nums transition-colors duration-150 ease-out ${FOCUS_RING} ${
                          upcoming.timer.duration === p.sec
                            ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                            : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="cursor-pointer space-y-1.5"
                  onClick={focusFieldControl}
                >
                  <label
                    htmlFor="upcoming-custom-seconds"
                    className="block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
                  >
                    Custom seconds
                  </label>
                  <NumberInput
                    id="upcoming-custom-seconds"
                    min={0}
                    value={upcoming.timer.duration}
                    onValueChange={(duration) => handleResetTimer(duration)}
                    className="min-h-[40px] w-28 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-semibold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Team 1 (Blue) & Team 2 (Red) Panels */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {(["team1", "team2"] as const).map((key) => {
          const isT1 = key === "team1";
          const team = upcoming[key];
          const updateTeam = (patch: Partial<typeof team>) => {
            void onUpdate({
              ...upcoming,
              [key]: { ...team, ...patch },
            });
          };

          return (
            <section
              key={key}
              className="overflow-hidden rounded-xl border border-slate-400/15 bg-[#12161F]"
            >
              <div
                className={`flex items-center justify-between border-b border-slate-400/15 px-5 py-3.5 ${
                  isT1 ? "bg-blue-500/[0.06]" : "bg-red-500/[0.06]"
                }`}
              >
                <h2
                  className={`font-display text-lg font-semibold tracking-tight ${
                    isT1 ? "text-blue-400" : "text-red-400"
                  }`}
                >
                  {isT1 ? "Team 1 (Blue side)" : "Team 2 (Red side)"}
                </h2>
                <span className="text-[13px] font-medium text-[#94A3B8]">
                  {isT1 ? "Left slot" : "Right slot"}
                </span>
              </div>

              <div className="space-y-4 p-5">
                {importedTeams.length > 0 && (
                  <div>
                    <label
                      htmlFor={`upcoming-${key}-imported`}
                      className="mb-1.5 block text-[13px] font-medium text-[#94A3B8]"
                    >
                      Fill from imported teams
                    </label>
                    <select
                      id={`upcoming-${key}-imported`}
                      value={
                        importedTeams.find(
                          (t) =>
                            t.name.trim().toLowerCase() ===
                            team.name.trim().toLowerCase()
                        )?.id ?? ""
                      }
                      onChange={(e) => {
                        const selected = importedTeams.find(
                          (t) => t.id === e.target.value
                        );
                        if (!selected) return;
                        const lineup = selected.players
                          .slice(0, 5)
                          .map((p) =>
                            nameDisplay === "fullName"
                              ? p.fullName || p.ign
                              : p.ign || p.fullName
                          );
                        updateTeam({
                          name: selected.name,
                          shortName: getTeamTag(selected),
                          logo: selected.logoUrl || "",
                          ...(lineup.length > 0 ? { roster: lineup } : {}),
                        });
                      }}
                      className={`${INPUT_CLASS} cursor-pointer font-medium`}
                    >
                      <option value="">Choose imported team</option>
                      {importedTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.tag ? ` (${t.tag})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div
                    className="cursor-pointer sm:col-span-2"
                    onClick={focusFieldControl}
                  >
                    <label
                      htmlFor={`upcoming-${key}-name`}
                      className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
                    >
                      Team name
                    </label>
                    <input
                      id={`upcoming-${key}-name`}
                      type="text"
                      value={team.name}
                      onChange={(e) => updateTeam({ name: e.target.value })}
                      className={`${INPUT_CLASS} font-semibold`}
                    />
                  </div>
                  <div className="cursor-pointer" onClick={focusFieldControl}>
                    <label
                      htmlFor={`upcoming-${key}-tag`}
                      className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
                    >
                      Tag
                    </label>
                    <input
                      id={`upcoming-${key}-tag`}
                      type="text"
                      value={team.shortName}
                      onChange={(e) =>
                        updateTeam({ shortName: e.target.value })
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <ImageUploadInput
                  label="Team logo"
                  value={team.logo}
                  onChange={(url) => updateTeam({ logo: url })}
                  category="logo"
                  onUploaded={onReloadAssets}
                />
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
