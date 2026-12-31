"use client";

import React, { useEffect, useState } from "react";
import { Clock, Pause, Play, RotateCcw } from "lucide-react";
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

const PRESET_FORMATS = ["BEST OF 1", "BEST OF 3", "BEST OF 5", "BEST OF 7"];
const TIMER_PRESETS = [
  { label: "1m", sec: 60 },
  { label: "3m", sec: 180 },
  { label: "5m", sec: 300 },
  { label: "10m", sec: 600 },
  { label: "15m", sec: 900 },
];

export function UpcomingController({
  upcoming,
  roster,
  onUpdate,
  onReset,
  onReloadAssets,
}: UpcomingControllerProps) {
  const [liveSec, setLiveSec] = useState(upcoming.timer.seconds);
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

  return (
    <div className="space-y-5">
      {/* Match & Countdown Bar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold uppercase tracking-wider text-white">
              Event &amp; Series Info
            </h3>
            <button
              type="button"
              onClick={() => void onReset()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Tournament Name
              </label>
              <input
                type="text"
                value={upcoming.tournamentName}
                onChange={(e) =>
                  void onUpdate({ ...upcoming, tournamentName: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Broadcast Badge
              </label>
              <input
                type="text"
                value={upcoming.badgeText}
                onChange={(e) =>
                  void onUpdate({ ...upcoming, badgeText: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
          </div>

          <ImageUploadInput
            label="Tournament Logo"
            value={upcoming.tournamentLogo}
            onChange={(url) =>
              void onUpdate({ ...upcoming, tournamentLogo: url })
            }
            category="logo"
            onUploaded={onReloadAssets}
          />

          <div className="space-y-2">
            <label className="block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Match Format
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={upcoming.matchFormat}
                onChange={(e) =>
                  void onUpdate({ ...upcoming, matchFormat: e.target.value })
                }
                className="min-h-[44px] w-44 rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base font-bold text-white"
              />
              {PRESET_FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() =>
                    void onUpdate({ ...upcoming, matchFormat: fmt })
                  }
                  className={`min-h-[42px] rounded-lg border px-3 py-1.5 text-base font-semibold transition ${
                    upcoming.matchFormat === fmt
                      ? "border-white bg-white text-black"
                      : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Countdown Controls */}
        <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 lg:col-span-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-5 w-5 text-white" />
              <h3 className="text-lg font-semibold uppercase tracking-wider text-white">
                Countdown Timer
              </h3>
            </div>
            <div
              className={`rounded-lg border px-4 py-1.5 font-mono text-2xl font-bold ${
                upcoming.timer.running
                  ? "border-white bg-white text-black"
                  : "border-white/20 bg-black text-white"
              }`}
            >
              {upcoming.timerFormat === "min"
                ? `${Math.ceil(liveSec / 60)} MIN`
                : formatSecondsMMSS(liveSec)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleTimer}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2.5 text-[17px] font-semibold transition ${
                upcoming.timer.running
                  ? "border border-white/25 bg-[#111111] text-white hover:border-white/50"
                  : "bg-white text-black hover:bg-neutral-200"
              }`}
            >
              {upcoming.timer.running ? (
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
              onClick={() => handleResetTimer()}
              className="min-h-[42px] rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-white hover:border-white/40 transition"
            >
              Reset
            </button>

            <div className="ml-auto flex items-center gap-1 rounded-lg border border-white/15 bg-black p-1">
              {(["mmss", "min"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() =>
                    void onUpdate({ ...upcoming, timerFormat: fmt })
                  }
                  className={`min-h-[42px] rounded-md px-3 py-1.5 text-base font-bold uppercase transition ${
                    upcoming.timerFormat === fmt
                      ? "bg-white text-black"
                      : "text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  {fmt === "mmss" ? "MM:SS" : "MIN"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Presets:
            </span>
            {TIMER_PRESETS.map((p) => (
              <button
                key={p.sec}
                type="button"
                onClick={() => handleResetTimer(p.sec)}
                className={`min-h-[42px] rounded-lg border px-3 py-1.5 text-base font-semibold transition ${
                  upcoming.timer.duration === p.sec
                    ? "border-white bg-white text-black"
                    : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
            <div
              className="ml-auto flex cursor-pointer items-center gap-2"
              onClick={focusFieldControl}
            >
              <span className="text-sm font-semibold text-[#A1A1AA]">
                Custom (s):
              </span>
              <NumberInput
                min={0}
                value={upcoming.timer.duration}
                onValueChange={(duration) => handleResetTimer(duration)}
                className="min-h-[44px] w-24 rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-base text-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Team 1 & Team 2 Cards */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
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
            <div
              key={key}
              className={`rounded-xl border border-white/15 border-t-2 ${
                isT1 ? "border-t-[#3B82F6]" : "border-t-[#EF4444]"
              } bg-[#0A0A0A] p-5 space-y-4`}
            >
              <h3 className="text-xl font-bold uppercase tracking-wider text-white">
                {isT1 ? "Team 1 (Left / Blue)" : "Team 2 (Right / Red)"}
              </h3>

              {importedTeams.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Select from Imported Teams (ZIP/CSV)
                  </label>
                  <select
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
                    className="min-h-[44px] w-full cursor-pointer rounded-lg border border-white/25 bg-black px-3.5 py-2 text-base font-semibold text-white focus:border-white/60 focus:outline-none"
                  >
                    <option value="">-- Choose Imported Team --</option>
                    {importedTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.tag ? ` [${t.tag}]` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div
                  className="col-span-2 cursor-pointer"
                  onClick={focusFieldControl}
                >
                  <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Team Name
                  </label>
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => updateTeam({ name: e.target.value })}
                    className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base font-bold text-white"
                  />
                </div>
                <div className="cursor-pointer" onClick={focusFieldControl}>
                  <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Tag
                  </label>
                  <input
                    type="text"
                    value={team.shortName}
                    onChange={(e) => updateTeam({ shortName: e.target.value })}
                    className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base uppercase text-white"
                  />
                </div>
              </div>

              <ImageUploadInput
                label="Team Logo"
                value={team.logo}
                onChange={(url) => updateTeam({ logo: url })}
                category="logo"
                onUploaded={onReloadAssets}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
