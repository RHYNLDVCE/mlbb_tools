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
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Showcase Title
              </label>
              <input
                type="text"
                value={postdraft.title}
                onChange={(e) =>
                  void onUpdate({ ...postdraft, title: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white focus:border-white/50 focus:outline-none"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Subtitle
              </label>
              <input
                type="text"
                value={postdraft.subtitle}
                onChange={(e) =>
                  void onUpdate({ ...postdraft, subtitle: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white focus:border-white/50 focus:outline-none"
              />
            </div>
            <label className="flex min-h-[44px] items-center gap-2.5 rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-[#E4E4E7] cursor-pointer">
              <input
                type="checkbox"
                checked={postdraft.showLanes}
                onChange={(e) =>
                  void onUpdate({ ...postdraft, showLanes: e.target.checked })
                }
                className="h-4 w-4 accent-white"
              />
              Show Lane Icons
            </label>
            <label className="flex min-h-[44px] items-center gap-2.5 rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-[#E4E4E7] cursor-pointer">
              <input
                type="checkbox"
                checked={postdraft.showPlayerPhotos}
                onChange={(e) =>
                  void onUpdate({
                    ...postdraft,
                    showPlayerPhotos: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-white"
              />
              Show Player Cutouts
            </label>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleSyncFromDraft()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-[17px] font-bold text-black hover:bg-neutral-200 transition"
            >
              <RefreshCw className="h-4 w-4" />
              Sync from Draft
            </button>
            <button
              type="button"
              onClick={() => void onReset()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-4 py-2 text-base font-semibold text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>
        {syncedNotice && (
          <p className="mt-3 text-base font-medium text-emerald-400">
            Synced team names, logos, heroes, lanes, and photos from Draft!
          </p>
        )}
      </div>

      {/* Blue & Red Showcase Grids */}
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
            <div
              key={side}
              className={`rounded-xl border border-white/15 border-t-2 ${
                isBlue ? "border-t-[#3B82F6]" : "border-t-[#EF4444]"
              } bg-[#0A0A0A] p-5 space-y-4`}
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-3">
                <h3 className="text-xl font-bold uppercase tracking-wider text-white">
                  {isBlue ? "Blue Team Showcase" : "Red Team Showcase"}
                </h3>
                <span className="text-lg font-mono font-bold text-[#A1A1AA]">
                  Score: {team.score}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="cursor-pointer" onClick={focusFieldControl}>
                  <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Team Name
                  </label>
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => updateTeam({ name: e.target.value })}
                    className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base font-semibold text-white focus:border-white/50 focus:outline-none"
                  />
                </div>
                <ImageUploadInput
                  label="Team Logo"
                  value={team.logo}
                  onChange={(url) => updateTeam({ logo: url })}
                  category="logo"
                  onUploaded={onReloadAssets}
                />
              </div>

              <div className="space-y-3">
                {picks.map((pick, idx) => {
                  const takenLanes = picks
                    .filter((_, i) => i !== idx)
                    .map((p) => p.lane)
                    .filter((l): l is LaneRole => Boolean(l) && l !== "none");

                  return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-3.5 rounded-lg border border-white/15 bg-black p-3"
                  >
                    {/* Cutout preview */}
                    <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-md border border-white/15 bg-[#111111]">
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
                          className="min-h-[44px] rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-base font-medium text-white focus:border-white/50 focus:outline-none"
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
                          className="min-h-[44px] cursor-pointer rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-sm font-medium text-white focus:border-white/50 focus:outline-none"
                        >
                          <option value="">No Spell</option>
                          {spells.map((s) => (
                            <option key={s.name} value={s.name}>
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
                          className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-base text-[#E4E4E7] focus:border-white/50 focus:outline-none"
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
