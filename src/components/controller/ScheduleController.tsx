"use client";

import React from "react";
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

export function ScheduleController({
  schedule,
  roster,
  onUpdate,
  onReset,
  onReloadAssets,
}: ScheduleControllerProps) {
  const importedTeams = roster?.teams ?? [];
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

  return (
    <div className="space-y-5">
      {/* Schedule Config Bar */}
      <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Title
              </label>
              <input
                type="text"
                value={schedule.title}
                onChange={(e) =>
                  void onUpdate({ ...schedule, title: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base font-bold text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Subtitle
              </label>
              <input
                type="text"
                value={schedule.subtitle}
                onChange={(e) =>
                  void onUpdate({ ...schedule, subtitle: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-[#E4E4E7]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Layout Mode
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/15 bg-black p-1">
                <button
                  type="button"
                  onClick={() =>
                    void onUpdate({ ...schedule, layout: "horizontal" })
                  }
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-base font-semibold transition ${
                    schedule.layout === "horizontal"
                      ? "bg-white text-black"
                      : "text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  <Columns className="h-4 w-4" /> Horiz
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdate({ ...schedule, layout: "vertical" })
                  }
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-base font-semibold transition ${
                    schedule.layout === "vertical"
                      ? "bg-white text-black"
                      : "text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  <Rows className="h-4 w-4" /> Vert
                </button>
              </div>
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Rotate Page (s)
              </label>
              <NumberInput
                min={3}
                fallbackValue={10}
                value={schedule.rotateSeconds}
                onValueChange={(rotateSeconds) =>
                  void onUpdate({
                    ...schedule,
                    rotateSeconds,
                  })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleAddMatch}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-[17px] font-semibold text-black hover:bg-neutral-200 transition"
            >
              <Plus className="h-4 w-4" />
              Add Match
            </button>
            <button
              type="button"
              onClick={() => void onReset()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Match Cards List */}
      <div className="space-y-4">
        {schedule.items.map((item, idx) => (
          <div
            key={item.id}
            className={`rounded-xl border p-5 transition ${
              item.show
                ? "border-white/15 bg-[#0A0A0A]"
                : "border-white/10 bg-black opacity-55"
            }`}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-lg border border-white/15 bg-[#111111] px-3 py-1.5 font-mono text-base font-bold text-white">
                  #{idx + 1}
                </span>
                <input
                  type="text"
                  value={item.time}
                  onChange={(e) => updateItem(item.id, { time: e.target.value })}
                  placeholder="14:00"
                  className="min-h-[44px] w-28 rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-base font-semibold text-white"
                />
                <select
                  value={item.status}
                  onChange={(e) =>
                    updateItem(item.id, {
                      status: e.target.value as ScheduleItem["status"],
                    })
                  }
                  className="min-h-[44px] rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="live">LIVE</option>
                  <option value="finished">Finished</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateItem(item.id, { show: !item.show })}
                  title={item.show ? "Hide from overlay" : "Show on overlay"}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-base font-semibold transition ${
                    item.show
                      ? "border-white bg-white text-black"
                      : "border-white/15 bg-[#111111] text-[#A1A1AA]"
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
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-white/15 bg-black p-2 text-[#A1A1AA] hover:border-white/40 hover:text-white disabled:opacity-30 transition"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === schedule.items.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-white/15 bg-black p-2 text-[#A1A1AA] hover:border-white/40 hover:text-white disabled:opacity-30 transition"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteItem(item.id)}
                  className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-white/15 bg-black p-2 text-[#A1A1AA] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-11 items-center">
              {/* Team 1 */}
              <div className="md:col-span-5 space-y-2.5">
                {importedTeams.length > 0 && (
                  <select
                    aria-label={`Match ${idx + 1} Select Team 1 from Imported Teams`}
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
                    className="min-h-[40px] w-full cursor-pointer rounded-lg border border-white/20 border-l-2 border-l-[#3B82F6] bg-[#111111] px-3 py-1.5 text-sm font-semibold text-white focus:border-white/50 focus:outline-none"
                  >
                    <option value="">-- Select Imported Team 1 --</option>
                    {importedTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.tag ? ` [${t.tag}]` : ""}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={item.team1}
                    onChange={(e) =>
                      updateItem(item.id, { team1: e.target.value })
                    }
                    placeholder="Team 1"
                    className="min-h-[44px] flex-1 rounded-lg border border-white/15 border-l-2 border-l-[#3B82F6] bg-black px-3.5 py-2 text-base font-bold text-white"
                  />
                  <input
                    type="text"
                    value={item.score1}
                    onChange={(e) =>
                      updateItem(item.id, { score1: e.target.value })
                    }
                    className="min-h-[44px] w-16 rounded-lg border border-white/15 bg-black px-2.5 py-2 text-center font-mono text-xl font-bold text-white"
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

              <div className="md:col-span-1 text-center font-bold text-lg text-[#A1A1AA]">
                VS
              </div>

              {/* Team 2 */}
              <div className="md:col-span-5 space-y-2.5">
                {importedTeams.length > 0 && (
                  <select
                    aria-label={`Match ${idx + 1} Select Team 2 from Imported Teams`}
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
                    className="min-h-[40px] w-full cursor-pointer rounded-lg border border-white/20 border-r-2 border-r-[#EF4444] bg-[#111111] px-3 py-1.5 text-sm font-semibold text-white focus:border-white/50 focus:outline-none"
                  >
                    <option value="">-- Select Imported Team 2 --</option>
                    {importedTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.tag ? ` [${t.tag}]` : ""}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={item.score2}
                    onChange={(e) =>
                      updateItem(item.id, { score2: e.target.value })
                    }
                    className="min-h-[44px] w-16 rounded-lg border border-white/15 bg-black px-2.5 py-2 text-center font-mono text-xl font-bold text-white"
                  />
                  <input
                    type="text"
                    value={item.team2}
                    onChange={(e) =>
                      updateItem(item.id, { team2: e.target.value })
                    }
                    placeholder="Team 2"
                    className="min-h-[44px] flex-1 rounded-lg border border-white/15 border-r-2 border-r-[#EF4444] bg-black px-3.5 py-2 text-base font-bold text-white"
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
          </div>
        ))}
      </div>
    </div>
  );
}
