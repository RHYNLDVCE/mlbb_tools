"use client";

import React, { useState } from "react";
import { Calculator, CheckCircle2, Crown, RefreshCw, RotateCcw } from "lucide-react";
import type {
  AssetsManifest,
  FullState,
  MvpState,
  PlayerPostGameStats,
  PostGameState,
  Side,
  StateSection,
} from "@/types/tournament";
import {
  focusFieldControl,
  HeroPickerButton,
  ItemPickerButton,
  NumberInput,
} from "./AssetPicker";
import { computeLiveTimerSeconds, formatSecondsMMSS } from "./types";

interface PostGameControllerProps {
  postgame: PostGameState;
  fullState: FullState;
  assets: AssetsManifest | null;
  onUpdate: (next: PostGameState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onUpdateOtherSection: <K extends StateSection>(
    section: K,
    next: FullState[K]
  ) => Promise<unknown>;
}

const INPUT_BASE_CLASS =
  "min-h-[38px] w-full rounded-lg border border-slate-400/25 bg-[#191F2B] py-1.5 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70";

const INPUT_CLASS = `${INPUT_BASE_CLASS} px-3`;

const COMPACT_NUM_INPUT_CLASS = `${INPUT_BASE_CLASS} px-1 text-center tabular-nums`;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70";

export function PostGameController({
  postgame,
  fullState,
  assets,
  onUpdate,
  onReset,
  onUpdateOtherSection,
}: PostGameControllerProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const heroes = assets?.heroes ?? [];
  const items = assets?.items ?? [];
  const spells = assets?.spells ?? [];
  const emblems = assets?.emblems ?? [];

  const showNotice = (message: string, durationMs = 2800) => {
    setNotice(message);
    setTimeout(() => setNotice(null), durationMs);
  };

  const pushPlayerToMvp = async (side: Side, player: PlayerPostGameStats) => {
    const team = side === "blue" ? postgame.blueTeam : postgame.redTeam;
    const totalKills =
      team.totalKills ||
      team.players.reduce((sum, p) => sum + (Number(p.kills) || 0), 0);
    const kp =
      totalKills > 0
        ? `${Math.min(
            100,
            Math.round(((player.kills + player.assists) / totalKills) * 100)
          )}%`
        : "0%";

    const mvpPayload: MvpState = {
      visible: true,
      side,
      teamName: team.name,
      teamLogo: team.logo,
      playerName: player.name,
      playerPhoto: player.photo || "/assets/player/noplayer.png",
      hero: player.hero,
      heroImg: player.heroImg,
      lane: player.lane,
      badge: "MATCH MVP",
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
    };

    await onUpdate({ ...postgame, mvpPlayerId: player.id });
    await onUpdateOtherSection("mvp", mvpPayload);
    showNotice(`Pushed ${player.name} (${player.hero || "Hero"}) to MVP overlay.`, 3000);
  };

  const handleSyncFromDraftAndScoreboard = async () => {
    const { draft, scoreboard } = fullState;
    const liveDuration = formatSecondsMMSS(
      computeLiveTimerSeconds(scoreboard.timer, "up")
    );

    await onUpdate({
      ...postgame,
      tournamentName: draft.tournamentName,
      gameNumber: scoreboard.gameNumber || draft.gameNumber,
      duration: liveDuration !== "00:00" ? liveDuration : postgame.duration,
      blueTeam: {
        ...postgame.blueTeam,
        ...draft.blueTeam,
        totalGold: scoreboard.blue.gold || postgame.blueTeam.totalGold,
        totalKills: scoreboard.blue.kills || postgame.blueTeam.totalKills,
        turrets: scoreboard.blue.turrets,
        turtles: scoreboard.blue.turtles,
        lords: scoreboard.blue.lords,
        bans: draft.blueBans.map((b) => ({ ...b })),
        players: postgame.blueTeam.players.map((p, idx) => {
          const pick = draft.bluePicks[idx];
          const sbPlayer = scoreboard.blue.players?.[idx];
          const ban = draft.blueBans[idx];
          return {
            ...p,
            name: pick?.name || sbPlayer?.name || p.name,
            lane: pick?.lane || sbPlayer?.lane || p.lane,
            hero: pick?.hero || sbPlayer?.hero || p.hero,
            heroImg: pick?.heroImg || sbPlayer?.heroImg || p.heroImg,
            photo: pick?.photo || sbPlayer?.photo || p.photo,
            spell: pick?.spell || sbPlayer?.spell || p.spell,
            items: sbPlayer?.items?.some(Boolean) ? [...sbPlayer.items] : p.items,
            banHero: ban?.hero || "",
            banHeroImg: ban?.img || "",
          };
        }),
      },
      redTeam: {
        ...postgame.redTeam,
        ...draft.redTeam,
        totalGold: scoreboard.red.gold || postgame.redTeam.totalGold,
        totalKills: scoreboard.red.kills || postgame.redTeam.totalKills,
        turrets: scoreboard.red.turrets,
        turtles: scoreboard.red.turtles,
        lords: scoreboard.red.lords,
        bans: draft.redBans.map((b) => ({ ...b })),
        players: postgame.redTeam.players.map((p, idx) => {
          const pick = draft.redPicks[idx];
          const sbPlayer = scoreboard.red.players?.[idx];
          const ban = draft.redBans[idx];
          return {
            ...p,
            name: pick?.name || sbPlayer?.name || p.name,
            lane: pick?.lane || sbPlayer?.lane || p.lane,
            hero: pick?.hero || sbPlayer?.hero || p.hero,
            heroImg: pick?.heroImg || sbPlayer?.heroImg || p.heroImg,
            photo: pick?.photo || sbPlayer?.photo || p.photo,
            spell: pick?.spell || sbPlayer?.spell || p.spell,
            items: sbPlayer?.items?.some(Boolean) ? [...sbPlayer.items] : p.items,
            banHero: ban?.hero || "",
            banHeroImg: ban?.img || "",
          };
        }),
      },
    });
    showNotice("Synced draft and scoreboard data into postgame.", 2500);
  };

  const handleAutoSumTotals = () => {
    const sumTeam = (team: PostGameState["blueTeam"]) => ({
      ...team,
      totalKills: team.players.reduce((s, p) => s + (Number(p.kills) || 0), 0),
      totalGold: team.players.reduce((s, p) => s + (Number(p.gold) || 0), 0),
    });
    void onUpdate({
      ...postgame,
      blueTeam: sumTeam(postgame.blueTeam),
      redTeam: sumTeam(postgame.redTeam),
    });
    showNotice("Recalculated team kills and gold from player rows.", 2200);
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Match Summary Header */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-400/15">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
            Match summary
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncFromDraftAndScoreboard()}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#F1F5F9] px-3.5 py-2 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-white ${FOCUS_RING}`}
            >
              <RefreshCw className="h-4 w-4" />
              Sync draft &amp; scoreboard
            </button>
            <button
              type="button"
              onClick={handleAutoSumTotals}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
            >
              <Calculator className="h-4 w-4" />
              Auto-sum totals
            </button>
            <button
              type="button"
              onClick={() => void onReset()}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 items-end">
          <div className="cursor-pointer sm:col-span-2" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
              Game number
            </label>
            <NumberInput
              min={1}
              value={postgame.gameNumber}
              onValueChange={(gameNumber) =>
                void onUpdate({
                  ...postgame,
                  gameNumber,
                })
              }
              className={`${INPUT_CLASS} tabular-nums font-semibold`}
            />
          </div>

          <div className="cursor-pointer sm:col-span-3" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
              Duration (MM:SS)
            </label>
            <input
              type="text"
              value={postgame.duration}
              onChange={(e) =>
                void onUpdate({ ...postgame, duration: e.target.value })
              }
              className={`${INPUT_CLASS} tabular-nums font-semibold`}
            />
          </div>

          <div className="sm:col-span-7">
            <label className="mb-1.5 block text-[13px] font-medium text-[#94A3B8]">
              Match winner
            </label>
            <div
              role="group"
              aria-label="Match winner"
              className="grid grid-cols-3 rounded-lg border border-slate-400/25 bg-[#191F2B] p-1"
            >
              {(["none", "blue", "red"] as const).map((w) => {
                const isSelected = postgame.winner === w;
                const activeClass =
                  w === "blue"
                    ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                    : w === "red"
                      ? "bg-red-500/10 border-red-500/30 text-red-400"
                      : "bg-[#222A3A] border-slate-300/35 text-[#F1F5F9]";
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => void onUpdate({ ...postgame, winner: w })}
                    className={`min-h-[34px] rounded-md border px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                      isSelected
                        ? activeClass
                        : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    {w === "none" ? "None" : w === "blue" ? "Blue win" : "Red win"}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 border-t border-slate-400/15 pt-3 text-sm font-medium text-emerald-400"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
      </section>

      {/* Blue & Red Team Panels */}
      {(["blue", "red"] as const).map((side) => {
        const isBlue = side === "blue";
        const team = isBlue ? postgame.blueTeam : postgame.redTeam;

        const updateTeam = (patch: Partial<typeof team>) => {
          void onUpdate(
            isBlue
              ? { ...postgame, blueTeam: { ...postgame.blueTeam, ...patch } }
              : { ...postgame, redTeam: { ...postgame.redTeam, ...patch } }
          );
        };

        const updatePlayer = (
          idx: number,
          patch: Partial<PlayerPostGameStats>
        ) => {
          const nextPlayers = team.players.map((p, i) => {
            if (i !== idx) return p;
            const merged = { ...p, ...patch };
            merged.kda = `${merged.kills}/${merged.deaths}/${merged.assists}`;
            return merged;
          });
          updateTeam({ players: nextPlayers });
        };

        return (
          <section
            key={side}
            className="overflow-hidden rounded-xl border border-slate-400/15 bg-[#12161F]"
          >
            {/* Team Totals Row */}
            <div
              className={`flex flex-wrap items-end justify-between gap-4 border-b border-slate-400/15 p-5 ${
                isBlue ? "bg-blue-500/[0.06]" : "bg-red-500/[0.06]"
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
                    <span className={isBlue ? "text-blue-400" : "text-red-400"}>
                      {isBlue ? "Blue team" : "Red team"}
                    </span>
                    <span className="mx-2 text-[#94A3B8]">/</span>
                    <span>{team.name}</span>
                  </h3>
                  {postgame.winner === side && (
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300">
                      <Crown className="h-4 w-4 text-amber-400" />
                      Match winner
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                {(
                  [
                    ["totalKills", "Kills"],
                    ["totalGold", "Gold"],
                    ["turrets", "Turrets"],
                    ["turtles", "Turtles"],
                    ["lords", "Lords"],
                  ] as const
                ).map(([field, label]) => (
                  <div
                    key={field}
                    onClick={focusFieldControl}
                    className="flex cursor-pointer flex-col gap-1"
                  >
                    <span className="text-[13px] font-medium text-[#94A3B8]">
                      {label}
                    </span>
                    <NumberInput
                      min={0}
                      value={team[field]}
                      onValueChange={(val) =>
                        updateTeam({
                          [field]: val,
                        })
                      }
                      className="min-h-[38px] w-24 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 py-1.5 text-sm font-semibold tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 5 Players Stat Grid */}
            <div className="overflow-x-auto">
              <div className="min-w-[1060px]">
                {/* Aligned Column Header */}
                <div className="grid grid-cols-[68px_156px_136px_64px_176px_94px_122px_122px_1fr] items-center gap-2.5 border-b border-slate-400/15 bg-[#0B0D11]/50 px-5 py-2.5 text-[13px] font-medium text-[#94A3B8]">
                  <span>MVP</span>
                  <span>Hero</span>
                  <span>Player</span>
                  <span className="text-center">Level</span>
                  <span className="text-center">K / D / A</span>
                  <span className="text-right">Gold</span>
                  <span>Spell</span>
                  <span>Emblem</span>
                  <span className="text-right">Item build</span>
                </div>

                {/* Player Rows */}
                <div className="divide-y divide-slate-400/15">
                  {team.players.map((player, idx) => {
                    const isMvp = postgame.mvpPlayerId === player.id;
                    return (
                      <div
                        key={player.id}
                        className={`grid grid-cols-[68px_156px_136px_64px_176px_94px_122px_122px_1fr] items-center gap-2.5 px-5 py-3 transition-colors duration-150 ease-out ${
                          isMvp
                            ? "bg-amber-500/[0.08]"
                            : "hover:bg-[#191F2B]/50"
                        }`}
                      >
                        {/* MVP Button */}
                        <button
                          type="button"
                          onClick={() => void pushPlayerToMvp(side, player)}
                          title="Set as Match MVP and push to MVP overlay"
                          className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-sm font-semibold transition-colors duration-150 ease-out ${FOCUS_RING} ${
                            isMvp
                              ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                              : "border-slate-400/25 bg-[#191F2B] text-[#94A3B8] hover:border-amber-500/35 hover:bg-[#222A3A] hover:text-amber-300"
                          }`}
                        >
                          <Crown className="h-3.5 w-3.5" />
                          <span>MVP</span>
                        </button>

                        {/* Hero Picker */}
                        <div className="cursor-pointer" onClick={focusFieldControl}>
                          <HeroPickerButton
                            heroes={heroes}
                            selectedHero={player.hero}
                            selectedImg={player.heroImg}
                            onSelect={(h) =>
                              updatePlayer(idx, { hero: h.name, heroImg: h.img })
                            }
                            size="sm"
                            accent={side}
                          />
                        </div>

                        {/* Player Name */}
                        <input
                          type="text"
                          value={player.name}
                          aria-label={`Player ${idx + 1} name`}
                          onChange={(e) =>
                            updatePlayer(idx, { name: e.target.value })
                          }
                          className={`${INPUT_CLASS} font-medium`}
                        />

                        {/* Level */}
                        <NumberInput
                          min={1}
                          max={15}
                          value={player.level}
                          aria-label={`${player.name} level`}
                          onValueChange={(level) =>
                            updatePlayer(idx, { level })
                          }
                          className={COMPACT_NUM_INPUT_CLASS}
                        />

                        {/* K / D / A */}
                        <div className="flex items-center gap-1">
                          <NumberInput
                            min={0}
                            value={player.kills}
                            aria-label={`${player.name} kills`}
                            onValueChange={(kills) =>
                              updatePlayer(idx, { kills })
                            }
                            className={`${COMPACT_NUM_INPUT_CLASS} font-semibold`}
                          />
                          <span className="text-sm text-[#94A3B8]">/</span>
                          <NumberInput
                            min={0}
                            value={player.deaths}
                            aria-label={`${player.name} deaths`}
                            onValueChange={(deaths) =>
                              updatePlayer(idx, { deaths })
                            }
                            className={`${COMPACT_NUM_INPUT_CLASS} text-[#CBD5E1]`}
                          />
                          <span className="text-sm text-[#94A3B8]">/</span>
                          <NumberInput
                            min={0}
                            value={player.assists}
                            aria-label={`${player.name} assists`}
                            onValueChange={(assists) =>
                              updatePlayer(idx, { assists })
                            }
                            className={`${COMPACT_NUM_INPUT_CLASS} text-[#CBD5E1]`}
                          />
                        </div>

                        {/* Gold */}
                        <NumberInput
                          min={0}
                          step={100}
                          value={player.gold}
                          aria-label={`${player.name} gold`}
                          onValueChange={(gold) =>
                            updatePlayer(idx, { gold })
                          }
                          className={`${INPUT_BASE_CLASS} px-2 text-right tabular-nums`}
                        />

                        {/* Spell */}
                        <select
                          value={player.spell}
                          aria-label={`${player.name} spell`}
                          onChange={(e) =>
                            updatePlayer(idx, { spell: e.target.value })
                          }
                          className={`${INPUT_BASE_CLASS} cursor-pointer px-2`}
                        >
                          <option value="">No spell</option>
                          {spells.map((s) => (
                            <option key={s.name} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                        </select>

                        {/* Emblem */}
                        <select
                          value={player.emblem}
                          aria-label={`${player.name} emblem`}
                          onChange={(e) =>
                            updatePlayer(idx, { emblem: e.target.value })
                          }
                          className={`${INPUT_BASE_CLASS} cursor-pointer px-2`}
                        >
                          {emblems.map((emb) => (
                            <option key={emb} value={emb}>
                              {emb}
                            </option>
                          ))}
                        </select>

                        {/* 6 Item Pickers */}
                        <div className="flex items-center justify-end gap-1">
                          {player.items.map((itemName, itemIdx) => (
                            <ItemPickerButton
                              key={itemIdx}
                              items={items}
                              selectedItem={itemName}
                              slotIndex={itemIdx}
                              onSelect={(nextItem) => {
                                const nextItems = [...player.items];
                                nextItems[itemIdx] = nextItem;
                                updatePlayer(idx, { items: nextItems });
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
