"use client";

import React, { useState } from "react";
import { Calculator, Crown, RefreshCw, RotateCcw } from "lucide-react";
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
    setNotice(`Pushed ${player.name} (${player.hero || "Hero"}) to MVP!`);
    setTimeout(() => setNotice(null), 3000);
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
          const ban = draft.blueBans[idx];
          return {
            ...p,
            name: pick?.name || p.name,
            lane: pick?.lane || p.lane,
            hero: pick?.hero || p.hero,
            heroImg: pick?.heroImg || p.heroImg,
            photo: pick?.photo || p.photo,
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
          const ban = draft.redBans[idx];
          return {
            ...p,
            name: pick?.name || p.name,
            lane: pick?.lane || p.lane,
            hero: pick?.hero || p.hero,
            heroImg: pick?.heroImg || p.heroImg,
            photo: pick?.photo || p.photo,
            banHero: ban?.hero || "",
            banHeroImg: ban?.img || "",
          };
        }),
      },
    });
    setNotice("Synced Draft & Scoreboard into Postgame!");
    setTimeout(() => setNotice(null), 2500);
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
  };

  return (
    <div className="space-y-5">
      {/* Match Summary Header */}
      <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Game #
              </label>
              <input
                type="number"
                min={1}
                value={postgame.gameNumber}
                onChange={(e) =>
                  void onUpdate({
                    ...postgame,
                    gameNumber: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Duration (MM:SS)
              </label>
              <input
                type="text"
                value={postgame.duration}
                onChange={(e) =>
                  void onUpdate({ ...postgame, duration: e.target.value })
                }
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1.5 block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Match Winner
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(["none", "blue", "red"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => void onUpdate({ ...postgame, winner: w })}
                    className={`min-h-[44px] rounded-lg border px-3 py-2 text-base font-bold uppercase transition ${
                      postgame.winner === w
                        ? w === "blue"
                          ? "border-[#3B82F6] bg-white text-black"
                          : w === "red"
                            ? "border-[#EF4444] bg-white text-black"
                            : "border-white bg-white text-black"
                        : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
                    }`}
                  >
                    {w === "none" ? "None" : `${w} Win`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleSyncFromDraftAndScoreboard()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-[17px] font-semibold text-black hover:bg-neutral-200 transition"
            >
              <RefreshCw className="h-4 w-4" />
              Sync Draft &amp; Scoreboard
            </button>
            <button
              type="button"
              onClick={handleAutoSumTotals}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-white hover:border-white/40 transition"
            >
              <Calculator className="h-4 w-4" />
              Auto-Sum Totals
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
        {notice && (
          <p className="mt-3 text-base font-semibold text-emerald-400">{notice}</p>
        )}
      </div>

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
          <div
            key={side}
            className={`rounded-xl border border-white/15 border-t-2 ${
              isBlue ? "border-t-[#3B82F6]" : "border-t-[#EF4444]"
            } bg-[#0A0A0A] p-5 space-y-4`}
          >
            {/* Team Totals Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
              <div className="flex items-center gap-2.5">
                <h3 className="text-xl font-bold uppercase tracking-wider text-white">
                  {isBlue ? "Blue Team" : "Red Team"}: {team.name}
                </h3>
                {postgame.winner === side && (
                  <span className="rounded-sm bg-white px-2.5 py-1 text-sm font-bold uppercase text-black">
                    WINNER
                  </span>
                )}
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                {(
                  [
                    ["totalKills", "Kills"],
                    ["totalGold", "Gold"],
                    ["turrets", "Turret"],
                    ["turtles", "Turtle"],
                    ["lords", "Lord"],
                  ] as const
                ).map(([field, label]) => (
                  <div
                    key={field}
                    onClick={focusFieldControl}
                    className="flex cursor-pointer flex-col gap-1"
                  >
                    <span className="text-sm font-semibold uppercase text-[#A1A1AA]">
                      {label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={team[field]}
                      onChange={(e) =>
                        updateTeam({
                          [field]: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="min-h-[44px] w-28 rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-base font-bold text-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 5 Players Stat Grid */}
            <div className="space-y-3">
              {team.players.map((player, idx) => {
                const isMvp = postgame.mvpPlayerId === player.id;
                return (
                  <div
                    key={player.id}
                    className={`rounded-xl border p-3.5 transition ${
                      isMvp
                        ? "border-white bg-[#111111]"
                        : "border-white/15 bg-black"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      {/* MVP Button */}
                      <button
                        type="button"
                        onClick={() => void pushPlayerToMvp(side, player)}
                        title="Set as Match MVP & push to MVP overlay"
                        className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 py-2 text-base font-bold uppercase transition ${
                          isMvp
                            ? "border-white bg-white text-black"
                            : "border-white/15 bg-[#111111] text-[#A1A1AA] hover:border-white/50 hover:text-white"
                        }`}
                      >
                        <Crown className="h-4 w-4" />
                        MVP
                      </button>

                      {/* Hero Picker */}
                      <div
                        className="w-40 cursor-pointer"
                        onClick={focusFieldControl}
                      >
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

                      {/* Name */}
                      <input
                        type="text"
                        value={player.name}
                        onChange={(e) =>
                          updatePlayer(idx, { name: e.target.value })
                        }
                        className="min-h-[44px] w-36 rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-base font-semibold text-white"
                      />

                      {/* Level */}
                      <div
                        className="flex cursor-pointer items-center gap-1.5"
                        onClick={focusFieldControl}
                      >
                        <span className="text-sm font-semibold text-[#A1A1AA]">
                          LV
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={15}
                          value={player.level}
                          onChange={(e) =>
                            updatePlayer(idx, {
                              level: Math.max(
                                1,
                                Math.min(15, Number(e.target.value) || 1)
                              ),
                            })
                          }
                          className="min-h-[44px] w-16 rounded-lg border border-white/15 bg-[#111111] px-2 py-2 text-center font-mono text-base text-white"
                        />
                      </div>

                      {/* K / D / A */}
                      <div
                        className="flex cursor-pointer items-center gap-1.5"
                        onClick={focusFieldControl}
                      >
                        <span className="text-sm font-semibold text-[#A1A1AA]">
                          KDA
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={player.kills}
                          onChange={(e) =>
                            updatePlayer(idx, {
                              kills: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="min-h-[44px] w-16 rounded-lg border border-white/15 bg-[#111111] px-2 py-2 text-center font-mono text-base text-white"
                        />
                        <span className="text-base text-[#A1A1AA]">/</span>
                        <input
                          type="number"
                          min={0}
                          value={player.deaths}
                          onChange={(e) =>
                            updatePlayer(idx, {
                              deaths: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="min-h-[44px] w-16 rounded-lg border border-white/15 bg-[#111111] px-2 py-2 text-center font-mono text-base text-[#E4E4E7]"
                        />
                        <span className="text-base text-[#A1A1AA]">/</span>
                        <input
                          type="number"
                          min={0}
                          value={player.assists}
                          onChange={(e) =>
                            updatePlayer(idx, {
                              assists: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="min-h-[44px] w-16 rounded-lg border border-white/15 bg-[#111111] px-2 py-2 text-center font-mono text-base text-[#E4E4E7]"
                        />
                      </div>

                      {/* Gold */}
                      <div
                        className="flex cursor-pointer items-center gap-1.5"
                        onClick={focusFieldControl}
                      >
                        <span className="text-sm font-semibold text-[#A1A1AA]">
                          G
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={player.gold}
                          onChange={(e) =>
                            updatePlayer(idx, {
                              gold: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="min-h-[44px] w-28 rounded-lg border border-white/15 bg-[#111111] px-2.5 py-2 font-mono text-base text-white"
                        />
                      </div>

                      {/* Spell */}
                      <select
                        value={player.spell}
                        onChange={(e) =>
                          updatePlayer(idx, { spell: e.target.value })
                        }
                        className="min-h-[44px] cursor-pointer rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-base text-white"
                      >
                        <option value="">No Spell</option>
                        {spells.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>

                      {/* Emblem */}
                      <select
                        value={player.emblem}
                        onChange={(e) =>
                          updatePlayer(idx, { emblem: e.target.value })
                        }
                        className="min-h-[44px] cursor-pointer rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-base text-white"
                      >
                        {emblems.map((emb) => (
                          <option key={emb} value={emb}>
                            {emb}
                          </option>
                        ))}
                      </select>

                      {/* 6 Item Pickers */}
                      <div className="ml-auto flex items-center gap-1.5">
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
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
