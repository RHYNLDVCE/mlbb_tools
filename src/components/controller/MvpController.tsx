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
    <div className="space-y-5">
      {/* Quick-Select from Postgame */}
      <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Crown className="h-5 w-5 text-white" />
            <h3 className="text-xl font-bold uppercase tracking-wider text-white">
              Quick-Select MVP from Postgame
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void onUpdate({ ...mvp, visible: !mvp.visible })}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2.5 text-[17px] font-semibold transition ${
                mvp.visible
                  ? "border-white bg-white text-black hover:bg-neutral-200"
                  : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
              }`}
            >
              {mvp.visible ? (
                <>
                  <Eye className="h-4 w-4" /> Visible
                </>
              ) : (
                <>
                  <EyeOff className="h-4 w-4" /> Hidden
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleClearMvp}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
            >
              <Trash2 className="h-4 w-4" />
              Clear MVP
            </button>
            <button
              type="button"
              onClick={() => void onReset()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Default
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(["blue", "red"] as const).map((side) => {
            const team = side === "blue" ? postgame.blueTeam : postgame.redTeam;
            return (
              <div
                key={side}
                className={`flex flex-wrap items-center gap-2 rounded-lg border border-white/15 border-l-2 ${
                  side === "blue" ? "border-l-[#3B82F6]" : "border-l-[#EF4444]"
                } bg-black p-3`}
              >
                <span
                  className={`mr-1 text-sm font-bold uppercase ${
                    side === "blue" ? "text-[#3B82F6]" : "text-[#EF4444]"
                  }`}
                >
                  {side}:
                </span>
                {team.players.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => loadFromPostgamePlayer(side, p)}
                    className="min-h-[42px] rounded-lg border border-white/15 bg-[#111111] px-3 py-1.5 text-base font-semibold text-[#E4E4E7] hover:border-white/50 hover:text-white transition"
                  >
                    {p.name} {p.hero ? `(${p.hero})` : ""}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Manual MVP Editor */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Identity & Visuals */}
        <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 lg:col-span-5 space-y-4">
          <h3 className="text-lg font-semibold uppercase tracking-wider text-white">
            Player Identity &amp; Visuals
          </h3>

          <div className="grid grid-cols-2 gap-3">
            {(["blue", "red"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void onUpdate({ ...mvp, side: s })}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-lg border border-l-4 px-3.5 py-2 text-base font-bold uppercase transition ${
                  s === "blue" ? "border-l-[#3B82F6]" : "border-l-[#EF4444]"
                } ${
                  mvp.side === s
                    ? s === "blue"
                      ? "border-[#3B82F6] bg-white text-black"
                      : "border-[#EF4444] bg-white text-black"
                    : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
                }`}
              >
                {s} Side Accent
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Player Nickname
              </label>
              <input
                type="text"
                value={mvp.playerName}
                onChange={(e) =>
                  void onUpdate({ ...mvp, playerName: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base font-bold text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Team Name
              </label>
              <input
                type="text"
                value={mvp.teamName}
                onChange={(e) =>
                  void onUpdate({ ...mvp, teamName: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Badge Text
              </label>
              <input
                type="text"
                value={mvp.badge}
                onChange={(e) =>
                  void onUpdate({ ...mvp, badge: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Title
              </label>
              <input
                type="text"
                value={mvp.title}
                onChange={(e) =>
                  void onUpdate({ ...mvp, title: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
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
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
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

          <ImageUploadInput
            label="Team Logo"
            value={mvp.teamLogo}
            onChange={(url) => void onUpdate({ ...mvp, teamLogo: url })}
            category="logo"
            onUploaded={onReloadAssets}
          />

          <div className="space-y-2 cursor-pointer" onClick={focusFieldControl}>
            <label className="block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Player Cutout Photo
            </label>
            <div className="flex items-center gap-3">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black flex items-end justify-center">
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
                  className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-base text-[#E4E4E7]"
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

        {/* Right: Stats & Build */}
        <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 lg:col-span-7 space-y-5">
          <h3 className="text-lg font-semibold uppercase tracking-wider text-white">
            Combat Stats &amp; Build
          </h3>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Level
              </label>
              <input
                type="number"
                min={1}
                max={15}
                value={mvp.level}
                onChange={(e) =>
                  void onUpdate({
                    ...mvp,
                    level: Math.max(1, Math.min(15, Number(e.target.value) || 1)),
                  })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Kills
              </label>
              <input
                type="number"
                min={0}
                value={mvp.kills}
                onChange={(e) =>
                  updateKdaField("kills", Number(e.target.value) || 0)
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Deaths
              </label>
              <input
                type="number"
                min={0}
                value={mvp.deaths}
                onChange={(e) =>
                  updateKdaField("deaths", Number(e.target.value) || 0)
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-[#E4E4E7]"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Assists
              </label>
              <input
                type="number"
                min={0}
                value={mvp.assists}
                onChange={(e) =>
                  updateKdaField("assists", Number(e.target.value) || 0)
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-[#E4E4E7]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Gold Earned
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={mvp.gold}
                onChange={(e) =>
                  void onUpdate({
                    ...mvp,
                    gold: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Hero Damage
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={mvp.damage}
                onChange={(e) =>
                  void onUpdate({
                    ...mvp,
                    damage: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Kill Participation
              </label>
              <input
                type="text"
                value={mvp.killParticipation}
                onChange={(e) =>
                  void onUpdate({ ...mvp, killParticipation: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Battle Spell
              </label>
              <select
                value={mvp.spell}
                onChange={(e) =>
                  void onUpdate({ ...mvp, spell: e.target.value })
                }
                className="min-h-[44px] w-full cursor-pointer rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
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
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Emblem
              </label>
              <select
                value={mvp.emblem}
                onChange={(e) =>
                  void onUpdate({ ...mvp, emblem: e.target.value })
                }
                className="min-h-[44px] w-full cursor-pointer rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              >
                {emblems.map((emb) => (
                  <option key={emb} value={emb}>
                    {emb}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-2.5 block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
              6-Slot Item Build
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {mvp.items.map((itemName, idx) => (
                <div
                  key={idx}
                  onClick={focusFieldControl}
                  className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg p-1.5 transition hover:bg-white/5"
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
                  <span className="max-w-[76px] truncate text-sm text-[#A1A1AA]">
                    {itemName || `Slot ${idx + 1}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
