import { NextRequest, NextResponse } from "next/server";
import { getSectionState, setSectionState } from "@/lib/db";
import {
  createEmptyBans,
  createEmptyItems,
  DEFAULT_LANES,
  getDefaultSectionState,
} from "@/lib/defaults";
import { broadcastStateUpdate } from "@/lib/eventBus";
import type {
  DraftState,
  ImportedPlayer,
  ImportedTeam,
  LaneRole,
  MvpState,
  PostDraftState,
  PostGameState,
  RosterState,
  ScheduleItem,
  ScheduleState,
  ScoreboardState,
  StateSection,
} from "@/types/tournament";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_TEAM_LOGO = "";

interface ApplyRosterBody {
  action?: "apply-match" | "populate-schedule";
  blueTeamId?: string | null;
  redTeamId?: string | null;
  bluePlayerIds?: string[];
  redPlayerIds?: string[];
  blueLanes?: LaneRole[];
  redLanes?: LaneRole[];
  nameDisplay?: "ign" | "fullName";
  includeAll?: boolean;
  resetGame?: boolean;
}

function formatPlayerName(
  player: ImportedPlayer,
  nameDisplay: "ign" | "fullName"
): string {
  if (nameDisplay === "fullName") {
    return player.fullName || player.ign;
  }
  return player.ign || player.fullName;
}

function selectLineup(
  team: ImportedTeam,
  requestedIds?: string[]
): ImportedPlayer[] {
  const chosen: ImportedPlayer[] = [];
  const chosenSet = new Set<string>();

  if (Array.isArray(requestedIds) && requestedIds.length > 0) {
    const byId = new Map(team.players.map((p) => [p.id, p]));
    for (const id of requestedIds) {
      if (chosen.length >= 5) break;
      const p = byId.get(id);
      if (p && !chosenSet.has(p.id)) {
        chosen.push(p);
        chosenSet.add(p.id);
      }
    }
  }

  for (const player of team.players) {
    if (chosen.length >= 5) break;
    if (!chosenSet.has(player.id)) {
      chosen.push(player);
      chosenSet.add(player.id);
    }
  }

  return chosen;
}

function getTeamShortName(team: ImportedTeam): string {
  if (team.tag && team.tag.trim()) {
    return team.tag.trim();
  }
  return team.name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) || "TEAM";
}

function getTeamLogo(team: ImportedTeam): string {
  return team.logoUrl || DEFAULT_TEAM_LOGO;
}

function handlePopulateSchedule(roster: RosterState, includeAll: boolean) {
  const approvedTeams = roster.teams.filter(
    (t) => t.status.trim().toLowerCase() === "approved"
  );
  const sourceTeams =
    includeAll || approvedTeams.length < 2 ? roster.teams : approvedTeams;

  if (sourceTeams.length < 2) {
    return NextResponse.json(
      { error: "At least 2 imported teams are required to populate the schedule." },
      { status: 400 }
    );
  }

  const currentSchedule = getSectionState("schedule");
  const items: ScheduleItem[] = [];

  for (let i = 0; i < sourceTeams.length; i += 2) {
    const matchIndex = Math.floor(i / 2);
    const t1 = sourceTeams[i];
    const t2 = sourceTeams[i + 1];
    const existingTime = currentSchedule.items[matchIndex]?.time;
    const defaultHour = (14 + matchIndex * 2) % 24;
    const timeLabel =
      existingTime || `${String(defaultHour).padStart(2, "0")}:00`;

    items.push({
      id: `match-${matchIndex + 1}`,
      show: true,
      time: timeLabel,
      team1: t1.name,
      logo1: getTeamLogo(t1),
      score1: "0",
      team2: t2 ? t2.name : "TBD",
      logo2: t2 ? getTeamLogo(t2) : DEFAULT_TEAM_LOGO,
      score2: "0",
      status: matchIndex === 0 ? "live" : "upcoming",
    });
  }

  const updatedSchedule: ScheduleState = {
    ...currentSchedule,
    items,
  };

  setSectionState("schedule", updatedSchedule);
  broadcastStateUpdate("schedule", updatedSchedule, "section_update");

  return NextResponse.json({
    ok: true,
    schedule: updatedSchedule,
    matchesCount: items.length,
    teamsUsed: sourceTeams.length,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ApplyRosterBody;
    const action = body.action ?? "apply-match";
    const roster = getSectionState("roster");

    if (action === "populate-schedule") {
      return handlePopulateSchedule(roster, Boolean(body.includeAll));
    }

    const nameDisplay: "ign" | "fullName" =
      body.nameDisplay === "fullName" || body.nameDisplay === "ign"
        ? body.nameDisplay
        : roster.nameDisplay ?? "ign";

    const blueTeam = body.blueTeamId
      ? roster.teams.find((t) => t.id === body.blueTeamId) ?? null
      : null;
    const redTeam = body.redTeamId
      ? roster.teams.find((t) => t.id === body.redTeamId) ?? null
      : null;

    if (body.blueTeamId && !blueTeam) {
      return NextResponse.json(
        { error: `Blue team not found: ${body.blueTeamId}` },
        { status: 404 }
      );
    }
    if (body.redTeamId && !redTeam) {
      return NextResponse.json(
        { error: `Red team not found: ${body.redTeamId}` },
        { status: 404 }
      );
    }
    if (!blueTeam && !redTeam) {
      return NextResponse.json(
        { error: "Provide at least blueTeamId or redTeamId to apply." },
        { status: 400 }
      );
    }

    const blueLineup = blueTeam
      ? selectLineup(blueTeam, body.bluePlayerIds)
      : [];
    const redLineup = redTeam
      ? selectLineup(redTeam, body.redPlayerIds)
      : [];
    const resetGame = body.resetGame !== false;

    const resolveSlotLane = (
      sideLanes: LaneRole[] | undefined,
      player: ImportedPlayer,
      idx: number
    ): LaneRole => {
      const explicit = sideLanes?.[idx];
      if (explicit && explicit !== "none") return explicit;
      if (player.lane && player.lane !== "none") return player.lane;
      return DEFAULT_LANES[idx] ?? "none";
    };

    // 1. Update draft
    const currentDraft = getSectionState("draft");
    const updatedDraft: DraftState = {
      ...currentDraft,
      ...(resetGame
        ? {
            gameNumber: 1,
            currentPhase: 0,
            timer: currentDraft.timerDuration,
            timerRunning: false,
            timerUpdatedAt: null,
            blueBans: createEmptyBans(),
            redBans: createEmptyBans(),
          }
        : {}),
      blueTeam: blueTeam
        ? {
            ...currentDraft.blueTeam,
            name: blueTeam.name,
            shortName: getTeamShortName(blueTeam),
            logo: getTeamLogo(blueTeam),
            score: resetGame ? 0 : currentDraft.blueTeam.score,
          }
        : currentDraft.blueTeam,
      redTeam: redTeam
        ? {
            ...currentDraft.redTeam,
            name: redTeam.name,
            shortName: getTeamShortName(redTeam),
            logo: getTeamLogo(redTeam),
            score: resetGame ? 0 : currentDraft.redTeam.score,
          }
        : currentDraft.redTeam,
      bluePicks: currentDraft.bluePicks.map((slot, idx) => {
        const p = blueTeam ? blueLineup[idx] : undefined;
        return {
          ...slot,
          ...(p
            ? {
                name: formatPlayerName(p, nameDisplay),
                lane: resolveSlotLane(body.blueLanes, p, idx),
                photo: p.photo || (blueTeam ? getTeamLogo(blueTeam) : ""),
              }
            : {}),
          ...(resetGame ? { hero: "", heroImg: "", spell: "" } : {}),
        };
      }),
      redPicks: currentDraft.redPicks.map((slot, idx) => {
        const p = redTeam ? redLineup[idx] : undefined;
        return {
          ...slot,
          ...(p
            ? {
                name: formatPlayerName(p, nameDisplay),
                lane: resolveSlotLane(body.redLanes, p, idx),
                photo: p.photo || (redTeam ? getTeamLogo(redTeam) : ""),
              }
            : {}),
          ...(resetGame ? { hero: "", heroImg: "", spell: "" } : {}),
        };
      }),
    };

    // 2. Update postdraft
    const currentPostDraft = getSectionState("postdraft");
    const updatedPostDraft: PostDraftState = {
      ...currentPostDraft,
      ...(resetGame
        ? {
            subtitle: `GAME 1 • ${updatedDraft.matchFormat}`,
          }
        : {}),
      blueTeam: blueTeam
        ? {
            ...currentPostDraft.blueTeam,
            name: blueTeam.name,
            shortName: getTeamShortName(blueTeam),
            logo: getTeamLogo(blueTeam),
            score: resetGame ? 0 : currentPostDraft.blueTeam.score,
          }
        : currentPostDraft.blueTeam,
      redTeam: redTeam
        ? {
            ...currentPostDraft.redTeam,
            name: redTeam.name,
            shortName: getTeamShortName(redTeam),
            logo: getTeamLogo(redTeam),
            score: resetGame ? 0 : currentPostDraft.redTeam.score,
          }
        : currentPostDraft.redTeam,
      bluePicks: currentPostDraft.bluePicks.map((slot, idx) => {
        const p = blueTeam ? blueLineup[idx] : undefined;
        return {
          ...slot,
          ...(p
            ? {
                name: formatPlayerName(p, nameDisplay),
                lane: resolveSlotLane(body.blueLanes, p, idx),
                photo: p.photo || (blueTeam ? getTeamLogo(blueTeam) : ""),
              }
            : {}),
          ...(resetGame ? { hero: "", heroImg: "", spell: "" } : {}),
        };
      }),
      redPicks: currentPostDraft.redPicks.map((slot, idx) => {
        const p = redTeam ? redLineup[idx] : undefined;
        return {
          ...slot,
          ...(p
            ? {
                name: formatPlayerName(p, nameDisplay),
                lane: resolveSlotLane(body.redLanes, p, idx),
                photo: p.photo || (redTeam ? getTeamLogo(redTeam) : ""),
              }
            : {}),
          ...(resetGame ? { hero: "", heroImg: "", spell: "" } : {}),
        };
      }),
    };

    // 3. Update scoreboard (including blue.players & red.players)
    const currentScoreboard = getSectionState("scoreboard");
    const updatedScoreboard: ScoreboardState = {
      ...currentScoreboard,
      ...(resetGame
        ? {
            gameNumber: 1,
            timer: { seconds: 0, running: false, updatedAt: null },
          }
        : {}),
      blueTeam: blueTeam
        ? {
            ...currentScoreboard.blueTeam,
            name: blueTeam.name,
            shortName: getTeamShortName(blueTeam),
            logo: getTeamLogo(blueTeam),
            score: resetGame ? 0 : currentScoreboard.blueTeam.score,
          }
        : currentScoreboard.blueTeam,
      redTeam: redTeam
        ? {
            ...currentScoreboard.redTeam,
            name: redTeam.name,
            shortName: getTeamShortName(redTeam),
            logo: getTeamLogo(redTeam),
            score: resetGame ? 0 : currentScoreboard.redTeam.score,
          }
        : currentScoreboard.redTeam,
      blue: {
        ...(resetGame
          ? {
              kills: 0,
              gold: 0,
              goldDisplay: "0.0k",
              turrets: 0,
              turtles: 0,
              lords: 0,
            }
          : currentScoreboard.blue),
        players: currentScoreboard.blue.players.map((slot, idx) => {
          const p = blueTeam ? blueLineup[idx] : undefined;
          return {
            ...slot,
            ...(p
              ? {
                  name: formatPlayerName(p, nameDisplay),
                  lane: resolveSlotLane(body.blueLanes, p, idx),
                  photo: p.photo || (blueTeam ? getTeamLogo(blueTeam) : ""),
                }
              : {}),
            ...(resetGame
              ? {
                  hero: "",
                  heroImg: "",
                  spell: "",
                  items: createEmptyItems(),
                }
              : {}),
          };
        }),
      },
      red: {
        ...(resetGame
          ? {
              kills: 0,
              gold: 0,
              goldDisplay: "0.0k",
              turrets: 0,
              turtles: 0,
              lords: 0,
            }
          : currentScoreboard.red),
        players: currentScoreboard.red.players.map((slot, idx) => {
          const p = redTeam ? redLineup[idx] : undefined;
          return {
            ...slot,
            ...(p
              ? {
                  name: formatPlayerName(p, nameDisplay),
                  lane: resolveSlotLane(body.redLanes, p, idx),
                  photo: p.photo || (redTeam ? getTeamLogo(redTeam) : ""),
                }
              : {}),
            ...(resetGame
              ? {
                  hero: "",
                  heroImg: "",
                  spell: "",
                  items: createEmptyItems(),
                }
              : {}),
          };
        }),
      },
    };

    // 4. Update postgame
    const currentPostGame = getSectionState("postgame");
    const updatedPostGame: PostGameState = {
      ...currentPostGame,
      ...(resetGame
        ? {
            gameNumber: 1,
            duration: "00:00",
            winner: "none" as const,
            mvpPlayerId: null,
          }
        : {}),
      blueTeam: {
        ...currentPostGame.blueTeam,
        ...(blueTeam
          ? {
              name: blueTeam.name,
              shortName: getTeamShortName(blueTeam),
              logo: getTeamLogo(blueTeam),
              score: resetGame ? 0 : currentPostGame.blueTeam.score,
            }
          : {}),
        ...(resetGame
          ? {
              totalGold: 0,
              totalKills: 0,
              turrets: 0,
              turtles: 0,
              lords: 0,
              bans: createEmptyBans(),
            }
          : {}),
        players: currentPostGame.blueTeam.players.map((slot, idx) => {
          const p = blueTeam ? blueLineup[idx] : undefined;
          return {
            ...slot,
            ...(p
              ? {
                  name: formatPlayerName(p, nameDisplay),
                  lane: resolveSlotLane(body.blueLanes, p, idx),
                  photo: p.photo || (blueTeam ? getTeamLogo(blueTeam) : ""),
                }
              : {}),
            ...(resetGame
              ? {
                  hero: "",
                  heroImg: "",
                  banHero: "",
                  banHeroImg: "",
                  level: 1,
                  kills: 0,
                  deaths: 0,
                  assists: 0,
                  kda: "0/0/0",
                  gold: 0,
                  damage: 0,
                  spell: "",
                  emblem: "",
                  items: createEmptyItems(),
                }
              : {}),
          };
        }),
      },
      redTeam: {
        ...currentPostGame.redTeam,
        ...(redTeam
          ? {
              name: redTeam.name,
              shortName: getTeamShortName(redTeam),
              logo: getTeamLogo(redTeam),
              score: resetGame ? 0 : currentPostGame.redTeam.score,
            }
          : {}),
        ...(resetGame
          ? {
              totalGold: 0,
              totalKills: 0,
              turrets: 0,
              turtles: 0,
              lords: 0,
              bans: createEmptyBans(),
            }
          : {}),
        players: currentPostGame.redTeam.players.map((slot, idx) => {
          const p = redTeam ? redLineup[idx] : undefined;
          return {
            ...slot,
            ...(p
              ? {
                  name: formatPlayerName(p, nameDisplay),
                  lane: resolveSlotLane(body.redLanes, p, idx),
                  photo: p.photo || (redTeam ? getTeamLogo(redTeam) : ""),
                }
              : {}),
            ...(resetGame
              ? {
                  hero: "",
                  heroImg: "",
                  banHero: "",
                  banHeroImg: "",
                  level: 1,
                  kills: 0,
                  deaths: 0,
                  assists: 0,
                  kda: "0/0/0",
                  gold: 0,
                  damage: 0,
                  spell: "",
                  emblem: "",
                  items: createEmptyItems(),
                }
              : {}),
          };
        }),
      },
    };

    // 5. Update roster selection state
    const updatedRoster: RosterState = {
      ...roster,
      selectedBlueTeamId:
        body.blueTeamId !== undefined
          ? blueTeam?.id ?? null
          : roster.selectedBlueTeamId,
      selectedRedTeamId:
        body.redTeamId !== undefined
          ? redTeam?.id ?? null
          : roster.selectedRedTeamId,
      nameDisplay,
    };

    // Persist and broadcast every updated section
    const updates: [StateSection, unknown][] = [
      ["draft", setSectionState("draft", updatedDraft)],
      ["postdraft", setSectionState("postdraft", updatedPostDraft)],
      ["scoreboard", setSectionState("scoreboard", updatedScoreboard)],
      ["postgame", setSectionState("postgame", updatedPostGame)],
      ["roster", setSectionState("roster", updatedRoster)],
    ];

    if (resetGame) {
      const baseMvp = getDefaultSectionState("mvp");
      const clearedMvp: MvpState = {
        ...baseMvp,
        visible: false,
        playerName: "",
        playerPhoto: "/assets/player/noplayer.png",
        hero: "",
        heroImg: "",
        title: "GAME 1 MVP",
        level: 1,
        kills: 0,
        deaths: 0,
        assists: 0,
        kda: "0/0/0",
        gold: 0,
        damage: 0,
        killParticipation: "0%",
        spell: "",
        emblem: "",
        items: createEmptyItems(),
      };
      updates.push(["mvp", setSectionState("mvp", clearedMvp)]);
    }

    for (const [section, data] of updates) {
      broadcastStateUpdate(section, data, "section_update");
    }

    return NextResponse.json({
      ok: true,
      resetGame,
      updatedSections: updates.map(([s]) => s),
      roster: updatedRoster,
    });
  } catch (error) {
    console.error("[POST /api/roster/apply] Error:", error);
    return NextResponse.json(
      { error: "Failed to apply roster" },
      { status: 500 }
    );
  }
}
