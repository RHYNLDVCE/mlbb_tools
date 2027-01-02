"use client";

import React from "react";
import { Crown, Eye, EyeOff, RotateCcw, Trash2 } from "lucide-react";
import type {
  AssetsManifest,
  LaneRole,
  MvpState,
  PlayerPostGameStats,
  PostGameState,
  Side,
} from "@/types/tournament";
import {
  focusFieldControl,
  HeroPickerButton,
  ImageUploadInput,
  ItemPickerButton,
  LaneSelect,
  NumberInput,
  PlayerPhotoPicker,
} from "./AssetPicker";

interface MvpControllerProps {
  mvp: MvpState;
  postgame: PostGameState;
  assets: AssetsManifest | null;
  onUpdate: (next: MvpState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onReloadAssets: () => void;
}

const INPUT_CLASS =
  "min-h-[38px] w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

export function MvpController({
  mvp,
  postgame,
  assets,
  onUpdate,
  onReset,
  onReloadAssets,
}: MvpControllerProps) {
  const heroes = assets?.heroes ?? [];
  const items = assets?.items ?? [];
  const spells = assets?.spells ?? [];
  const emblems = assets?.emblems ?? [];

  const loadFromPostgamePlayer = (side: Side, player: PlayerPostGameStats) => {
    const team = side === "blue" ? postgame.blueTeam : postgame.redTeam;
    const totalKills =
      team.totalKills ||
      team.players.reduce((s, p) => s + (Number(p.kills) || 0), 0);
    const kp =
      totalKills > 0
        ? `${Math.min(
            100,
            Math.round(((player.kills + player.assists) / totalKills) * 100)
          )}%`
        : "0%";

    void onUpdate({
      ...mvp,
      visible: true,
      side,
      teamName: team.name,
      teamLogo: team.logo,
      playerName: player.name,
      playerPhoto: player.photo || "/assets/player/noplayer.png",
      hero: player.hero,
      heroImg: player.heroImg,
      lane: player.lane,
      title: `GAME ${postgame.gameNumber} MVP`,
      level: player.level,
      kills: player.kills,
      deaths: player.deaths,
      assists: player.assists,
      kda: `${player.kills}/${player.deaths}/${player.assists}`,
      gold: player.gold,
      damage: player.damage,
      killParticipation: kp,
      spell: player.spell,
      emblem: player.emblem,
      items: [...player.items],
    });
  };

  const handleClearMvp = () => {
    void onUpdate({
      ...mvp,
      visible: false,
      playerName: "",
      hero: "",
      heroImg: "",
      kills: 0,
      deaths: 0,
      assists: 0,
      kda: "0/0/0",
      gold: 0,
      damage: 0,
      items: ["", "", "", "", "", ""],
    });
  };

  const updateKdaField = (
    field: "kills" | "deaths" | "assists",
    val: number
  ) => {
    const next = { ...mvp, [field]: Math.max(0, val) };
    next.kda = `${next.kills}/${next.deaths}/${next.assists}`;
    void onUpdate(next);
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Quick-Select from Postgame */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 pb-4">
          <div className="flex items-center gap-2.5">
            <Crown className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
              Quick-select MVP from postgame
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Connected Visibility Toggle */}
            <div
              role="group"
              aria-label="MVP overlay visibility"
              className="inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B] p-1"
            >
              <button
                type="button"
                aria-pressed={mvp.visible}
                onClick={() => void onUpdate({ ...mvp, visible: true })}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border px-3 py-1 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  mvp.visible
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                }`}
              >
                <Eye className="h-4 w-4" />
                Visible
              </button>
              <button
                type="button"
                aria-pressed={!mvp.visible}
                onClick={() => void onUpdate({ ...mvp, visible: false })}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border px-3 py-1 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  !mvp.visible
                    ? "border-slate-400/25 bg-[#222A3A] text-[#F1F5F9]"
                    : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                }`}
              >
                <EyeOff className="h-4 w-4" />
                Hidden
              </button>
            </div>

            <button
              type="button"
              onClick={handleClearMvp}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
            >
              <Trash2 className="h-4 w-4" />
              Clear MVP
            </button>
            <button
              type="button"
              onClick={() => void onReset()}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
            >
              <RotateCcw className="h-4 w-4" />
              Reset default
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-0 md:divide-x md:divide-slate-400/15">
          {(["blue", "red"] as const).map((side, sideIdx) => {
            const isBlue = side === "blue";
            const team = isBlue ? postgame.blueTeam : postgame.redTeam;
            return (
              <div
                key={side}
                className={sideIdx === 0 ? "md:pr-5 space-y-2.5" : "md:pl-5 space-y-2.5"}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[13px] font-medium ${
                      isBlue ? "text-blue-300" : "text-red-300"
                    }`}
                  >
                    {isBlue ? "Blue team" : "Red team"} ({team.name})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {team.players.map((p) => {
                    const isLoaded =
                      mvp.side === side &&
                      Boolean(mvp.playerName) &&
                      mvp.playerName === p.name;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => loadFromPostgamePlayer(side, p)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                          isLoaded
                            ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                            : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                        }`}
                      >
                        {isLoaded && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                        <span>{p.name}</span>
                        {p.hero && (
                          <span className="text-[13px] text-[#94A3B8]">
                            ({p.hero})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Manual MVP Editor */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Identity & Visuals */}
        <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 lg:col-span-5 space-y-4">
          <h3 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
            Player identity &amp; visuals
          </h3>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#94A3B8]">
              Side accent
            </label>
            <div
              role="group"
              aria-label="Side accent"
              className="grid grid-cols-2 rounded-lg border border-slate-400/25 bg-[#191F2B] p-1"
            >
              {(["blue", "red"] as const).map((s) => {
                const isSelected = mvp.side === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => void onUpdate({ ...mvp, side: s })}
                    className={`min-h-[34px] rounded-md border px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                      isSelected
                        ? s === "blue"
                          ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
                          : "border-red-500/35 bg-red-500/15 text-red-300"
                        : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    {s === "blue" ? "Blue side" : "Red side"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Player nickname
              </label>
              <input
                type="text"
                value={mvp.playerName}
                onChange={(e) =>
                  void onUpdate({ ...mvp, playerName: e.target.value })
                }
                className={`${INPUT_CLASS} font-semibold`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Team name
              </label>
              <input
                type="text"
                value={mvp.teamName}
                onChange={(e) =>
                  void onUpdate({ ...mvp, teamName: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Badge text
              </label>
              <input
                type="text"
                value={mvp.badge}
                onChange={(e) =>
                  void onUpdate({ ...mvp, badge: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Title
              </label>
              <input
                type="text"
                value={mvp.title}
                onChange={(e) =>
                  void onUpdate({ ...mvp, title: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Hero
              </label>
              <HeroPickerButton
                heroes={heroes}
                selectedHero={mvp.hero}
                selectedImg={mvp.heroImg}
                onSelect={(h) =>
                  void onUpdate({ ...mvp, hero: h.name, heroImg: h.img })
                }
                accent={mvp.side}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Lane
              </label>
              <div className="pt-0.5">
                <LaneSelect
                  value={mvp.lane}
                  onChange={(lane: LaneRole) => void onUpdate({ ...mvp, lane })}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-400/15 pt-4 space-y-4">
            <ImageUploadInput
              label="Team logo"
              value={mvp.teamLogo}
              onChange={(url) => void onUpdate({ ...mvp, teamLogo: url })}
              category="logo"
              onUploaded={onReloadAssets}
            />

            <div className="space-y-2 cursor-pointer" onClick={focusFieldControl}>
              <label className="block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Player cutout photo
              </label>
              <div className="flex items-center gap-3">
                <div className="flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
                  {mvp.playerPhoto && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={mvp.playerPhoto}
                      alt={mvp.playerName}
                      className="h-full w-full object-contain object-bottom"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    type="text"
                    value={mvp.playerPhoto}
                    onChange={(e) =>
                      void onUpdate({ ...mvp, playerPhoto: e.target.value })
                    }
                    className={`${INPUT_CLASS} text-[#CBD5E1]`}
                  />
                  <PlayerPhotoPicker
                    assets={assets}
                    value={mvp.playerPhoto}
                    onChange={(url) =>
                      void onUpdate({ ...mvp, playerPhoto: url })
                    }
                    onUploaded={onReloadAssets}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Stats & Build */}
        <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
              Combat stats &amp; build
            </h3>
            <span className="text-sm font-semibold tabular-nums text-[#CBD5E1]">
              KDA {mvp.kills}/{mvp.deaths}/{mvp.assists}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Level
              </label>
              <NumberInput
                min={1}
                max={15}
                value={mvp.level}
                onValueChange={(level) =>
                  void onUpdate({
                    ...mvp,
                    level,
                  })
                }
                className={`${INPUT_CLASS} tabular-nums font-semibold`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Kills
              </label>
              <NumberInput
                min={0}
                value={mvp.kills}
                onValueChange={(kills) => updateKdaField("kills", kills)}
                className={`${INPUT_CLASS} tabular-nums font-semibold`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Deaths
              </label>
              <NumberInput
                min={0}
                value={mvp.deaths}
                onValueChange={(deaths) => updateKdaField("deaths", deaths)}
                className={`${INPUT_CLASS} tabular-nums text-[#CBD5E1]`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Assists
              </label>
              <NumberInput
                min={0}
                value={mvp.assists}
                onValueChange={(assists) => updateKdaField("assists", assists)}
                className={`${INPUT_CLASS} tabular-nums text-[#CBD5E1]`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Gold earned
              </label>
              <NumberInput
                min={0}
                step={100}
                value={mvp.gold}
                onValueChange={(gold) =>
                  void onUpdate({
                    ...mvp,
                    gold,
                  })
                }
                className={`${INPUT_CLASS} tabular-nums font-semibold`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Hero damage
              </label>
              <NumberInput
                min={0}
                step={500}
                value={mvp.damage}
                onValueChange={(damage) =>
                  void onUpdate({
                    ...mvp,
                    damage,
                  })
                }
                className={`${INPUT_CLASS} tabular-nums font-semibold`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Kill participation
              </label>
              <input
                type="text"
                value={mvp.killParticipation}
                onChange={(e) =>
                  void onUpdate({ ...mvp, killParticipation: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums font-semibold`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-400/15 pt-4 sm:grid-cols-2">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Battle spell
              </label>
              <select
                value={mvp.spell}
                onChange={(e) =>
                  void onUpdate({ ...mvp, spell: e.target.value })
                }
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                <option value="">None</option>
                {spells.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Emblem
              </label>
              <select
                value={mvp.emblem}
                onChange={(e) =>
                  void onUpdate({ ...mvp, emblem: e.target.value })
                }
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                {emblems.map((emb) => (
                  <option key={emb} value={emb}>
                    {emb}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-slate-400/15 pt-4">
            <label className="mb-2.5 block text-[13px] font-medium text-[#94A3B8]">
              6-slot item build
            </label>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {mvp.items.map((itemName, idx) => (
                <div
                  key={idx}
                  onClick={focusFieldControl}
                  className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg p-1.5 transition-colors duration-150 ease-out hover:bg-[#191F2B]"
                >
                  <ItemPickerButton
                    items={items}
                    selectedItem={itemName}
                    slotIndex={idx}
                    onSelect={(next) => {
                      const copy = [...mvp.items];
                      copy[idx] = next;
                      void onUpdate({ ...mvp, items: copy });
                    }}
                  />
                  <span className="max-w-full truncate text-[13px] text-[#94A3B8]">
                    {itemName || `Slot ${idx + 1}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
