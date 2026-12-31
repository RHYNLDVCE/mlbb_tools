import { NextRequest, NextResponse } from "next/server";
import { getSectionState, resetSectionState, setSectionState } from "@/lib/db";
import {
  createDefaultDraftPicks,
  createDefaultPostGamePlayers,
  createDefaultScoreboardPlayers,
  createEmptyBans,
  createEmptyItems,
  getDefaultSectionState,
} from "@/lib/defaults";
import { broadcastStateUpdate } from "@/lib/eventBus";
import type {
  DraftState,
  MvpState,
  PostDraftState,
  PostGameState,
  ScoreboardState,
  SequenceState,
  StateSection,
} from "@/types/tournament";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ResetRequestBody {
  mode?: "clear-all" | "new-game";
  keepTeams?: boolean;
  incrementGame?: boolean;
}

const CLEAR_ALL_SECTIONS: StateSection[] = [
  "roster",
  "draft",
  "postdraft",
  "scoreboard",
  "postgame",
  "mvp",
  "highlight",
  "upcoming",
  "schedule",
];

function createClearedMvp(gameNumber: number): MvpState {
  const base = getDefaultSectionState("mvp");
  return {
    ...base,
    visible: false,
    playerName: "",
    playerPhoto: "/assets/player/noplayer.png",
    hero: "",
    heroImg: "",
    title: `GAME ${gameNumber} MVP`,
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
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as ResetRequestBody;
    const mode = body.mode;

    if (mode !== "clear-all" && mode !== "new-game") {
      return NextResponse.json(
        { error: "Invalid reset mode. Expected 'clear-all' or 'new-game'." },
        { status: 400 }
      );
    }

    if (mode === "clear-all") {
      const resetSections: StateSection[] = [];

      for (const section of CLEAR_ALL_SECTIONS) {
        const nextVal = resetSectionState(section);
        broadcastStateUpdate(section, nextVal, "section_update");
        resetSections.push(section);
      }

      // Keep sequence steps intact, reset active phase to first enabled step
      const currentSequence = getSectionState("sequence");
      const firstStep =
        currentSequence.steps.find((s) => s.enabled) ?? currentSequence.steps[0];
      if (firstStep) {
        const nextSequence: SequenceState = {
          ...currentSequence,
          activeStepId: firstStep.id,
          activePhase: firstStep.phase,
        };
        setSectionState("sequence", nextSequence);
        broadcastStateUpdate("sequence", nextSequence, "sequence_change");
        resetSections.push("sequence");
      }

      return NextResponse.json({
        ok: true,
        mode,
        resetSections,
      });
    }

    // mode === "new-game"
    const keepTeams = body.keepTeams !== false;
    const incrementGame = body.incrementGame !== false;

    const currentDraft = getSectionState("draft");
    const defaultDraft = getDefaultSectionState("draft");
    const nextGameNumber = incrementGame
      ? (currentDraft.gameNumber || 1) + 1
      : keepTeams
        ? currentDraft.gameNumber || 1
        : 1;

    // 1. Draft
    const nextDraft: DraftState = {
      ...defaultDraft,
      tournamentName: keepTeams
        ? currentDraft.tournamentName
        : defaultDraft.tournamentName,
      tournamentLogo: keepTeams
        ? currentDraft.tournamentLogo
        : defaultDraft.tournamentLogo,
      matchFormat: keepTeams
        ? currentDraft.matchFormat
        : defaultDraft.matchFormat,
      playVoiceLines: currentDraft.playVoiceLines,
      timerDuration: currentDraft.timerDuration,
      timer: currentDraft.timerDuration,
      timerRunning: false,
      timerUpdatedAt: null,
      currentPhase: 0,
      gameNumber: nextGameNumber,
      blueTeam: keepTeams ? { ...currentDraft.blueTeam } : defaultDraft.blueTeam,
      redTeam: keepTeams ? { ...currentDraft.redTeam } : defaultDraft.redTeam,
      blueBans: createEmptyBans(),
      redBans: createEmptyBans(),
      bluePicks: keepTeams
        ? currentDraft.bluePicks.map((p) => ({
            ...p,
            hero: "",
            heroImg: "",
            spell: "",
          }))
        : createDefaultDraftPicks("BLUE"),
      redPicks: keepTeams
        ? currentDraft.redPicks.map((p) => ({
            ...p,
            hero: "",
            heroImg: "",
            spell: "",
          }))
        : createDefaultDraftPicks("RED"),
    };

    // 2. Post-Draft
    const currentPostDraft = getSectionState("postdraft");
    const defaultPostDraft = getDefaultSectionState("postdraft");
    const nextPostDraft: PostDraftState = {
      ...defaultPostDraft,
      syncFromDraft: currentPostDraft.syncFromDraft,
      title: currentPostDraft.title,
      subtitle: `GAME ${nextGameNumber} • ${nextDraft.matchFormat}`,
      showLanes: currentPostDraft.showLanes,
      showPlayerPhotos: currentPostDraft.showPlayerPhotos,
      blueTeam: keepTeams
        ? { ...currentPostDraft.blueTeam }
        : defaultPostDraft.blueTeam,
      redTeam: keepTeams
        ? { ...currentPostDraft.redTeam }
        : defaultPostDraft.redTeam,
      bluePicks: keepTeams
        ? currentPostDraft.bluePicks.map((p) => ({
            ...p,
            hero: "",
            heroImg: "",
            spell: "",
          }))
        : createDefaultDraftPicks("BLUE"),
      redPicks: keepTeams
        ? currentPostDraft.redPicks.map((p) => ({
            ...p,
            hero: "",
            heroImg: "",
            spell: "",
          }))
        : createDefaultDraftPicks("RED"),
    };

    // 3. Scoreboard
    const currentScoreboard = getSectionState("scoreboard");
    const defaultScoreboard = getDefaultSectionState("scoreboard");
    const nextScoreboard: ScoreboardState = {
      ...defaultScoreboard,
      gameNumber: nextGameNumber,
      matchFormat: keepTeams
        ? currentScoreboard.matchFormat
        : defaultScoreboard.matchFormat,
      blueTeam: keepTeams
        ? { ...currentScoreboard.blueTeam }
        : defaultScoreboard.blueTeam,
      redTeam: keepTeams
        ? { ...currentScoreboard.redTeam }
        : defaultScoreboard.redTeam,
      leftBanner: keepTeams
        ? { ...currentScoreboard.leftBanner }
        : defaultScoreboard.leftBanner,
      blue: {
        kills: 0,
        gold: 0,
        goldDisplay: "0.0k",
        turrets: 0,
        turtles: 0,
        lords: 0,
        players: keepTeams
          ? currentScoreboard.blue.players.map((p) => ({
              ...p,
              hero: "",
              heroImg: "",
              spell: "",
              items: createEmptyItems(),
            }))
          : createDefaultScoreboardPlayers("blue"),
      },
      red: {
        kills: 0,
        gold: 0,
        goldDisplay: "0.0k",
        turrets: 0,
        turtles: 0,
        lords: 0,
        players: keepTeams
          ? currentScoreboard.red.players.map((p) => ({
              ...p,
              hero: "",
              heroImg: "",
              spell: "",
              items: createEmptyItems(),
            }))
          : createDefaultScoreboardPlayers("red"),
      },
      timer: {
        seconds: 0,
        running: false,
        updatedAt: null,
      },
    };

    // 4. Post-Game
    const currentPostGame = getSectionState("postgame");
    const defaultPostGame = getDefaultSectionState("postgame");
    const nextPostGame: PostGameState = {
      ...defaultPostGame,
      tournamentName: keepTeams
        ? currentPostGame.tournamentName
        : defaultPostGame.tournamentName,
      gameNumber: nextGameNumber,
      duration: "00:00",
      winner: "none",
      mvpPlayerId: null,
      blueTeam: {
        ...(keepTeams
          ? {
              name: currentPostGame.blueTeam.name,
              shortName: currentPostGame.blueTeam.shortName,
              logo: currentPostGame.blueTeam.logo,
              score: currentPostGame.blueTeam.score,
            }
          : {
              name: defaultPostGame.blueTeam.name,
              shortName: defaultPostGame.blueTeam.shortName,
              logo: defaultPostGame.blueTeam.logo,
              score: defaultPostGame.blueTeam.score,
            }),
        totalGold: 0,
        totalKills: 0,
        turrets: 0,
        turtles: 0,
        lords: 0,
        bans: createEmptyBans(),
        players: keepTeams
          ? currentPostGame.blueTeam.players.map((p, idx) => ({
              id: p.id || `blue-${idx}`,
              name: p.name,
              lane: p.lane,
              photo: p.photo,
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
            }))
          : createDefaultPostGamePlayers("blue").map((p) => ({
              ...p,
              level: 1,
              spell: "",
              emblem: "",
            })),
      },
      redTeam: {
        ...(keepTeams
          ? {
              name: currentPostGame.redTeam.name,
              shortName: currentPostGame.redTeam.shortName,
              logo: currentPostGame.redTeam.logo,
              score: currentPostGame.redTeam.score,
            }
          : {
              name: defaultPostGame.redTeam.name,
              shortName: defaultPostGame.redTeam.shortName,
              logo: defaultPostGame.redTeam.logo,
              score: defaultPostGame.redTeam.score,
            }),
        totalGold: 0,
        totalKills: 0,
        turrets: 0,
        turtles: 0,
        lords: 0,
        bans: createEmptyBans(),
        players: keepTeams
          ? currentPostGame.redTeam.players.map((p, idx) => ({
              id: p.id || `red-${idx}`,
              name: p.name,
              lane: p.lane,
              photo: p.photo,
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
            }))
          : createDefaultPostGamePlayers("red").map((p) => ({
              ...p,
              level: 1,
              spell: "",
              emblem: "",
            })),
      },
    };

    // 5. MVP
    const nextMvp = createClearedMvp(nextGameNumber);

    const updates: [StateSection, unknown][] = [
      ["draft", setSectionState("draft", nextDraft)],
      ["postdraft", setSectionState("postdraft", nextPostDraft)],
      ["scoreboard", setSectionState("scoreboard", nextScoreboard)],
      ["postgame", setSectionState("postgame", nextPostGame)],
      ["mvp", setSectionState("mvp", nextMvp)],
    ];

    for (const [section, data] of updates) {
      broadcastStateUpdate(section, data, "section_update");
    }

    return NextResponse.json({
      ok: true,
      mode,
      keepTeams,
      incrementGame,
      gameNumber: nextGameNumber,
      resetSections: updates.map(([s]) => s),
    });
  } catch (error) {
    console.error("[POST /api/state/reset] Error:", error);
    return NextResponse.json(
      { error: "Failed to reset match state" },
      { status: 500 }
    );
  }
}
