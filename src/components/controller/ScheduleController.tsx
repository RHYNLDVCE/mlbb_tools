"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Columns,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Rows,
  Trash2,
  X,
} from "lucide-react";
import type {
  RosterState,
  ScheduleItem,
  ScheduleState,
} from "@/types/tournament";
import {
  focusFieldControl,
  ImageUploadInput,
  NumberInput,
} from "./AssetPicker";

interface ScheduleControllerProps {
  schedule: ScheduleState;
  roster?: RosterState;
  onUpdate: (next: ScheduleState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onReloadAssets: () => void;
}

const INPUT_CLASS =
  "min-h-[40px] w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

export function ScheduleController({
  schedule,
  roster,
  onUpdate,
  onReset,
  onReloadAssets,
}: ScheduleControllerProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const importedTeams = roster?.teams ?? [];

  useEffect(() => {
    if (!confirmReset) return;
    const id = setTimeout(() => setConfirmReset(false), 5000);
    return () => clearTimeout(id);
  }, [confirmReset]);

  const handleAddMatch = () => {
    const newItem: ScheduleItem = {
      id: `match-${Date.now()}`,
      show: true,
      time: "18:00",
      team1: "TEAM A",
      logo1: "",
      score1: "0",
      team2: "TEAM B",
      logo2: "",
      score2: "0",
      status: "upcoming",
    };
    void onUpdate({ ...schedule, items: [...schedule.items, newItem] });
  };

  const updateItem = (id: string, patch: Partial<ScheduleItem>) => {
    void onUpdate({
      ...schedule,
      items: schedule.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const deleteItem = (id: string) => {
    void onUpdate({
      ...schedule,
      items: schedule.items.filter((item) => item.id !== id),
    });
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= schedule.items.length) return;
    const copy = [...schedule.items];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    void onUpdate({ ...schedule, items: copy });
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
      {/* Schedule Settings Panel */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 px-5 py-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
            Schedule settings
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleAddMatch}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#38BDF8] px-4 py-2 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-sky-300 ${FOCUS_RING}`}
            >
              <Plus className="h-4 w-4" />
              Add match
            </button>

            <button
              type="button"
              onClick={handleSafeReset}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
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
                className={`inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 py-2 text-sm text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label
              htmlFor="schedule-title"
              className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
            >
              Title
            </label>
            <input
              id="schedule-title"
              type="text"
              value={schedule.title}
              onChange={(e) =>
                void onUpdate({ ...schedule, title: e.target.value })
              }
              className={`${INPUT_CLASS} font-semibold`}
            />
          </div>

          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label
              htmlFor="schedule-subtitle"
              className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
            >
              Subtitle
            </label>
            <input
              id="schedule-subtitle"
              type="text"
              value={schedule.subtitle}
              onChange={(e) =>
                void onUpdate({ ...schedule, subtitle: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-[#94A3B8]">
              Layout mode
            </span>
            <div
              role="group"
              aria-label="Schedule layout mode"
              className="grid grid-cols-2 rounded-lg border border-slate-400/25 bg-[#191F2B] p-0.5"
            >
              <button
                type="button"
                onClick={() =>
                  void onUpdate({ ...schedule, layout: "horizontal" })
                }
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  schedule.layout === "horizontal"
                    ? "bg-[#38BDF8] text-[#0B0D11]"
                    : "text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                }`}
              >
                <Columns className="h-4 w-4" /> Horizontal
              </button>
              <button
                type="button"
                onClick={() =>
                  void onUpdate({ ...schedule, layout: "vertical" })
                }
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  schedule.layout === "vertical"
                    ? "bg-[#38BDF8] text-[#0B0D11]"
                    : "text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                }`}
              >
                <Rows className="h-4 w-4" /> Vertical
              </button>
            </div>
          </div>

          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label
              htmlFor="schedule-rotate-seconds"
              className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]"
            >
              Rotate page (seconds)
            </label>
            <NumberInput
              id="schedule-rotate-seconds"
              min={3}
              fallbackValue={10}
              value={schedule.rotateSeconds}
              onValueChange={(rotateSeconds) =>
                void onUpdate({
                  ...schedule,
                  rotateSeconds,
                })
              }
              className={`${INPUT_CLASS} tabular-nums font-medium`}
            />
          </div>
        </div>
      </section>

      {/* Match Cards List */}
      <div className="space-y-4">
        {schedule.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-400/25 bg-[#12161F] p-8 text-center text-sm text-[#94A3B8]">
            No matches scheduled yet. Click Add match above to create one.
          </div>
        ) : (
          schedule.items.map((item, idx) => (
            <article
              key={item.id}
              className={`rounded-xl border border-slate-400/15 bg-[#12161F] transition-[opacity,border-color] duration-150 ease-out ${
                item.show ? "opacity-100" : "opacity-60"
              }`}
            >
              {/* Match Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-display text-sm font-semibold tabular-nums text-[#CBD5E1]">
                    Match {idx + 1}
                  </span>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`schedule-time-${item.id}`}
                      className="text-[13px] font-medium text-[#94A3B8]"
                    >
                      Time
                    </label>
                    <input
                      id={`schedule-time-${item.id}`}
                      type="text"
                      value={item.time}
                      onChange={(e) =>
                        updateItem(item.id, { time: e.target.value })
                      }
                      placeholder="14:00"
                      className="min-h-[38px] w-24 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm font-semibold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`schedule-status-${item.id}`}
                      className="text-[13px] font-medium text-[#94A3B8]"
                    >
                      Status
                    </label>
                    <select
                      id={`schedule-status-${item.id}`}
                      value={item.status}
                      onChange={(e) =>
                        updateItem(item.id, {
                          status: e.target.value as ScheduleItem["status"],
                        })
                      }
                      className={`min-h-[38px] cursor-pointer rounded-lg border bg-[#191F2B] px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out hover:bg-[#222A3A] ${FOCUS_RING} ${
                        item.status === "live"
                          ? "border-emerald-500/40 text-emerald-300"
                          : "border-slate-400/25 text-[#F1F5F9]"
                      }`}
                    >
                      <option value="upcoming">Upcoming</option>
                      <option value="live">Live</option>
                      <option value="finished">Finished</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateItem(item.id, { show: !item.show })}
                    title={item.show ? "Hide from overlay" : "Show on overlay"}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                      item.show
                        ? "border-sky-400/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20"
                        : "border-slate-400/25 bg-[#191F2B] text-[#94A3B8] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                    }`}
                  >
                    {item.show ? (
                      <>
                        <Eye className="h-4 w-4" /> Shown
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-4 w-4" /> Hidden
                      </>
                    )}
                  </button>

                  <div className="inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B]">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      aria-label={`Move match ${idx + 1} up`}
                      className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-l-lg text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:opacity-35 ${FOCUS_RING}`}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === schedule.items.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      aria-label={`Move match ${idx + 1} down`}
                      className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-r-lg border-l border-slate-400/20 text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:opacity-35 ${FOCUS_RING}`}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => deleteItem(item.id)}
                    aria-label={`Delete match ${idx + 1}`}
                    className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-400/25 bg-[#191F2B] text-[#94A3B8] transition-colors duration-150 ease-out hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Team A vs Team B Matchup */}
              <div className="grid grid-cols-1 items-start gap-5 p-5 md:grid-cols-11">
                {/* Team 1 (Blue / Left) */}
                <div className="space-y-3 border-l-2 border-l-[#3B82F6] pl-3.5 md:col-span-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-blue-300">
                      Team A (Left)
                    </span>
                  </div>

                  {importedTeams.length > 0 && (
                    <select
                      aria-label={`Match ${idx + 1} select Team A from imported teams`}
                      value={
                        importedTeams.find(
                          (t) =>
                            t.name.trim().toLowerCase() ===
                            item.team1.trim().toLowerCase()
                        )?.id ?? ""
                      }
                      onChange={(e) => {
                        const selected = importedTeams.find(
                          (t) => t.id === e.target.value
                        );
                        if (!selected) return;
                        updateItem(item.id, {
                          team1: selected.name,
                          logo1: selected.logoUrl || "",
                        });
                      }}
                      className={`${INPUT_CLASS} cursor-pointer font-medium`}
                    >
                      <option value="">Select imported Team A</option>
                      {importedTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.tag ? ` (${t.tag})` : ""}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex items-center gap-2.5">
                    <input
                      type="text"
                      aria-label={`Match ${idx + 1} Team A name`}
                      value={item.team1}
                      onChange={(e) =>
                        updateItem(item.id, { team1: e.target.value })
                      }
                      placeholder="Team A"
                      className={`${INPUT_CLASS} flex-1 font-semibold`}
                    />
                    <input
                      type="text"
                      aria-label={`Match ${idx + 1} Team A score`}
                      value={item.score1}
                      onChange={(e) =>
                        updateItem(item.id, { score1: e.target.value })
                      }
                      className="min-h-[40px] w-16 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 py-2 text-center font-display text-lg font-bold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                    />
                  </div>

                  <ImageUploadInput
                    value={item.logo1}
                    onChange={(url) => updateItem(item.id, { logo1: url })}
                    category="logo"
                    compact
                    onUploaded={onReloadAssets}
                  />
                </div>

                {/* Center VS divider */}
                <div className="flex items-center justify-center md:col-span-1 md:pt-8">
                  <span className="font-display text-sm font-semibold text-[#94A3B8]">
                    vs
                  </span>
                </div>

                {/* Team 2 (Red / Right) */}
                <div className="space-y-3 border-l-2 border-l-[#EF4444] pl-3.5 md:col-span-5 md:border-l-0 md:border-r-2 md:border-r-[#EF4444] md:pl-0 md:pr-3.5">
                  <div className="flex items-center justify-between md:justify-end">
                    <span className="text-[13px] font-semibold text-red-300">
                      Team B (Right)
                    </span>
                  </div>

                  {importedTeams.length > 0 && (
                    <select
                      aria-label={`Match ${idx + 1} select Team B from imported teams`}
                      value={
                        importedTeams.find(
                          (t) =>
                            t.name.trim().toLowerCase() ===
                            item.team2.trim().toLowerCase()
                        )?.id ?? ""
                      }
                      onChange={(e) => {
                        const selected = importedTeams.find(
                          (t) => t.id === e.target.value
                        );
                        if (!selected) return;
                        updateItem(item.id, {
                          team2: selected.name,
                          logo2: selected.logoUrl || "",
                        });
                      }}
                      className={`${INPUT_CLASS} cursor-pointer font-medium`}
                    >
                      <option value="">Select imported Team B</option>
                      {importedTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.tag ? ` (${t.tag})` : ""}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex items-center gap-2.5">
                    <input
                      type="text"
                      aria-label={`Match ${idx + 1} Team B score`}
                      value={item.score2}
                      onChange={(e) =>
                        updateItem(item.id, { score2: e.target.value })
                      }
                      className="min-h-[40px] w-16 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 py-2 text-center font-display text-lg font-bold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                    />
                    <input
                      type="text"
                      aria-label={`Match ${idx + 1} Team B name`}
                      value={item.team2}
                      onChange={(e) =>
                        updateItem(item.id, { team2: e.target.value })
                      }
                      placeholder="Team B"
                      className={`${INPUT_CLASS} flex-1 font-semibold`}
                    />
                  </div>

                  <ImageUploadInput
                    value={item.logo2}
                    onChange={(url) => updateItem(item.id, { logo2: url })}
                    category="logo"
                    compact
                    onUploaded={onReloadAssets}
                  />
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
