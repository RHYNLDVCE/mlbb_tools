"use client";

import React, { useState } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";
import type {
  AssetsManifest,
  DraftState,
  LaneRole,
  PostDraftState,
} from "@/types/tournament";
import {
  focusFieldControl,
  HeroPickerButton,
  ImageUploadInput,
  LaneSelect,
  PlayerPhotoPicker,
} from "./AssetPicker";

interface PostDraftControllerProps {
  postdraft: PostDraftState;
  draft: DraftState;
  assets: AssetsManifest | null;
  onUpdate: (next: PostDraftState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onReloadAssets: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

export function PostDraftController({
  postdraft,
  draft,
  assets,
  onUpdate,
  onReset,
  onReloadAssets,
}: PostDraftControllerProps) {
  const [syncedNotice, setSyncedNotice] = useState(false);
  const heroes = assets?.heroes ?? [];
  const spells = assets?.spells ?? [];

  const handleSyncFromDraft = async () => {
    await onUpdate({
      ...postdraft,
      subtitle: `GAME ${draft.gameNumber} • ${draft.matchFormat}`,
      blueTeam: { ...draft.blueTeam },
      redTeam: { ...draft.redTeam },
      bluePicks: draft.bluePicks.map((p) => ({ ...p })),
      redPicks: draft.redPicks.map((p) => ({ ...p })),
    });
    setSyncedNotice(true);
    setTimeout(() => setSyncedNotice(false), 2500);
  };

  return (
    <div className="space-y-5 font-sans text-[#F1F5F9]">
      {/* Showcase Header & Display Settings */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Showcase title
              </label>
              <input
                type="text"
                value={postdraft.title}
                onChange={(e) =>
                  void onUpdate({ ...postdraft, title: e.target.value })
                }
                className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
              />
            </div>

            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Subtitle
              </label>
              <input
                type="text"
                value={postdraft.subtitle}
                onChange={(e) =>
                  void onUpdate({ ...postdraft, subtitle: e.target.value })
                }
                className={`h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
              />
            </div>

            <label className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A]">
              <span>Show lane icons</span>
              <input
                type="checkbox"
                checked={postdraft.showLanes}
                onChange={(e) =>
                  void onUpdate({ ...postdraft, showLanes: e.target.checked })
                }
                className="h-4 w-4 cursor-pointer accent-[#38BDF8]"
              />
            </label>

            <label className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A]">
              <span>Show player cutouts</span>
              <input
                type="checkbox"
                checked={postdraft.showPlayerPhotos}
                onChange={(e) =>
                  void onUpdate({
                    ...postdraft,
                    showPlayerPhotos: e.target.checked,
                  })
                }
                className="h-4 w-4 cursor-pointer accent-[#38BDF8]"
              />
            </label>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleSyncFromDraft()}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#38BDF8] px-4 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-sky-300 ${FOCUS_RING}`}
            >
              <RefreshCw className="h-4 w-4" />
              Sync from draft
            </button>
            <button
              type="button"
              onClick={() => void onReset()}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-400/15 bg-transparent px-3.5 text-sm font-medium text-[#94A3B8] transition-colors duration-150 ease-out hover:border-red-500/45 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>

        {syncedNotice && (
          <p className="mt-3 text-sm font-medium text-emerald-400">
            Synced team names, logos, heroes, lanes, and photos from Draft.
          </p>
        )}
      </section>

      {/* Blue & Red Team Showcases */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {(["blue", "red"] as const).map((side) => {
          const isBlue = side === "blue";
          const team = isBlue ? postdraft.blueTeam : postdraft.redTeam;
          const picks = isBlue ? postdraft.bluePicks : postdraft.redPicks;

          const updateTeam = (patch: Partial<typeof team>) => {
            void onUpdate(
              isBlue
                ? { ...postdraft, blueTeam: { ...postdraft.blueTeam, ...patch } }
                : { ...postdraft, redTeam: { ...postdraft.redTeam, ...patch } }
            );
          };

          const updatePick = (
            idx: number,
            patch: Partial<(typeof picks)[number]>
          ) => {
            const nextPicks = picks.map((p, i) =>
              i === idx ? { ...p, ...patch } : p
            );
            void onUpdate(
              isBlue
                ? { ...postdraft, bluePicks: nextPicks }
                : { ...postdraft, redPicks: nextPicks }
            );
          };

          return (
            <section
              key={side}
              className={`overflow-hidden rounded-xl border border-slate-400/15 border-l-[3px] bg-[#12161F] ${
                isBlue ? "border-l-[#3B82F6]" : "border-l-[#EF4444]"
              }`}
            >
              {/* Team Header */}
              <div
                className={`flex items-center justify-between border-b px-5 py-3.5 ${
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
                  {isBlue ? "Blue team showcase" : "Red team showcase"}
                </h3>
                <span className="font-display text-sm font-semibold tabular-nums text-[#CBD5E1]">
                  Score: {team.score}
                </span>
              </div>

              {/* Team Name & Logo */}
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

              {/* 5 Player Showcase Rows (Flat Divider-Separated) */}
              <div className="divide-y divide-slate-400/15">
                {picks.map((pick, idx) => {
                  const takenLanes = picks
                    .filter((_, i) => i !== idx)
                    .map((p) => p.lane)
                    .filter((l): l is LaneRole => Boolean(l) && l !== "none");

                  return (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-3.5 px-5 py-3.5 transition-colors duration-150 ease-out hover:bg-[#191F2B]/40"
                    >
                      {/* Cutout preview */}
                      <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-400/20 bg-[#0B0D11]">
                        {pick.heroImg && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={pick.heroImg}
                            alt={pick.hero}
                            className="absolute inset-0 h-full w-full object-cover object-top opacity-45"
                          />
                        )}
                        {pick.photo && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={pick.photo}
                            alt={pick.name}
                            className="relative z-10 h-full w-full object-contain object-bottom"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                          <input
                            type="text"
                            value={pick.name}
                            onChange={(e) =>
                              updatePick(idx, { name: e.target.value })
                            }
                            placeholder={`Player ${idx + 1}`}
                            aria-label={`${isBlue ? "Blue" : "Red"} player ${idx + 1} name`}
                            className={`h-10 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                          />
                          <HeroPickerButton
                            heroes={heroes}
                            selectedHero={pick.hero}
                            selectedImg={pick.heroImg}
                            onSelect={(h) =>
                              updatePick(idx, { hero: h.name, heroImg: h.img })
                            }
                            size="sm"
                            accent={side}
                          />
                          <LaneSelect
                            value={pick.lane}
                            disabledLanes={takenLanes}
                            onChange={(lane: LaneRole) =>
                              updatePick(idx, { lane })
                            }
                          />
                          <select
                            value={pick.spell ?? ""}
                            onChange={(e) =>
                              updatePick(idx, { spell: e.target.value })
                            }
                            aria-label={`${isBlue ? "Blue" : "Red"} Player ${idx + 1} Battle Spell`}
                            className={`h-10 cursor-pointer rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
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

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            value={pick.photo}
                            onChange={(e) =>
                              updatePick(idx, { photo: e.target.value })
                            }
                            placeholder="/assets/player/..."
                            aria-label={`${isBlue ? "Blue" : "Red"} player ${idx + 1} photo path`}
                            className={`h-10 min-w-0 flex-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#CBD5E1] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus:border-sky-400/80 focus:outline-none ${FOCUS_RING}`}
                          />
                          <PlayerPhotoPicker
                            assets={assets}
                            value={pick.photo}
                            onChange={(url) => updatePick(idx, { photo: url })}
                            onUploaded={onReloadAssets}
                          />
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
  );
}
