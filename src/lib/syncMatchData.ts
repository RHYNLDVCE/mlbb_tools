import { getSectionState, setSectionState } from "@/lib/db";
import { normalizeItems, normalizeScoreboardState } from "@/lib/defaults";
import { broadcastStateUpdate } from "@/lib/eventBus";
import type {
  DraftState,
  FullState,
  HeroSlot,
  LaneRole,
  MvpState,
  PostDraftState,
  PostGameState,
  ScoreboardState,
  StateSection,
  TeamInfo,
} from "@/types/tournament";

const SYNC_SOURCE_SECTIONS = new Set<StateSection>([
  "draft",
  "postdraft",
  "scoreboard",
  "postgame",
]);

interface PlayerSyncPatch {
  name: string;
  lane?: LaneRole;
  photo?: string;
  hero?: string;
  heroImg?: string;
  spell?: string;
  items?: string[];
  level?: number;
  kills?: number;
  deaths?: number;
  assists?: number;
  kda?: string;
  gold?: number;
  damage?: number;
  emblem?: string;
}

interface ExtractedMatchPatch {
  blueTeam: TeamInfo;
  redTeam: TeamInfo;
  gameNumber?: number;
  matchFormat?: string;
  tournamentName?: string;
  tournamentLogo?: string;
  bluePlayers: PlayerSyncPatch[];
  redPlayers: PlayerSyncPatch[];
  blueBans?: HeroSlot[];
  redBans?: HeroSlot[];
  scoreboardStats?: {
    blue: {
      kills: number;
      gold: number;
      turrets: number;
      turtles: number;
      lords: number;
    };
    red: {
      kills: number;
      gold: number;
      turrets: number;
      turtles: number;
      lords: number;
    };
    duration: string;
  };
  mvpPlayerId?: string | null;
}

function pickTeamInfo(team: TeamInfo): TeamInfo {
  return {
    name: team.name,
    shortName: team.shortName,
    logo: team.logo,
    score: team.score,
  };
}

function resolveHeroImg(
  nextHero: string | undefined,
  nextHeroImg: string | undefined,
  prevHero: string,
  prevHeroImg: string
): string {
  if (nextHero === undefined) {
    return prevHeroImg;
  }
  if (!nextHero) {
    return "";
  }
  if (typeof nextHeroImg === "string" && nextHeroImg.length > 0) {
    return nextHeroImg;
  }
  if (nextHero === prevHero) {
    return prevHeroImg;
  }
  return nextHeroImg ?? "";
}

function formatScoreboardDuration(timer: ScoreboardState["timer"]): string {
  let totalSeconds = Math.max(0, Math.floor(timer?.seconds || 0));
  if (timer?.running && typeof timer.updatedAt === "number") {
    const elapsed = Math.max(
      0,
      Math.floor((Date.now() - timer.updatedAt) / 1000)
    );
    totalSeconds += elapsed;
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function extractPatch(
  sourceSection: StateSection,
  updatedData: unknown
): ExtractedMatchPatch | null {
  switch (sourceSection) {
    case "draft": {
      const d = updatedData as DraftState;
      return {
        blueTeam: pickTeamInfo(d.blueTeam),
        redTeam: pickTeamInfo(d.redTeam),
        gameNumber: d.gameNumber,
        matchFormat: d.matchFormat,
        tournamentName: d.tournamentName,
        tournamentLogo: d.tournamentLogo,
        bluePlayers: d.bluePicks.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          spell: p.spell ?? "",
        })),
        redPlayers: d.redPicks.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          spell: p.spell ?? "",
        })),
        blueBans: d.blueBans.slice(0, 5).map((b) => ({
          hero: b.hero,
          img: b.img,
        })),
        redBans: d.redBans.slice(0, 5).map((b) => ({
          hero: b.hero,
          img: b.img,
        })),
      };
    }

    case "postdraft": {
      const pd = updatedData as PostDraftState;
      return {
        blueTeam: pickTeamInfo(pd.blueTeam),
        redTeam: pickTeamInfo(pd.redTeam),
        bluePlayers: pd.bluePicks.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          ...(p.spell !== undefined ? { spell: p.spell } : {}),
        })),
        redPlayers: pd.redPicks.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          ...(p.spell !== undefined ? { spell: p.spell } : {}),
        })),
      };
    }

    case "scoreboard": {
      const sb = normalizeScoreboardState(updatedData as ScoreboardState);
      return {
        blueTeam: pickTeamInfo(sb.blueTeam),
        redTeam: pickTeamInfo(sb.redTeam),
        gameNumber: sb.gameNumber,
        matchFormat: sb.matchFormat,
        bluePlayers: sb.blue.players.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          spell: p.spell,
          items: normalizeItems(p.items),
        })),
        redPlayers: sb.red.players.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          spell: p.spell,
          items: normalizeItems(p.items),
        })),
        scoreboardStats: {
          blue: {
            kills: sb.blue.kills,
            gold: sb.blue.gold,
            turrets: sb.blue.turrets,
            turtles: sb.blue.turtles,
            lords: sb.blue.lords,
          },
          red: {
            kills: sb.red.kills,
            gold: sb.red.gold,
            turrets: sb.red.turrets,
            turtles: sb.red.turtles,
            lords: sb.red.lords,
          },
          duration: formatScoreboardDuration(sb.timer),
        },
      };
    }

    case "postgame": {
      const pg = updatedData as PostGameState;
      return {
        blueTeam: pickTeamInfo(pg.blueTeam),
        redTeam: pickTeamInfo(pg.redTeam),
        gameNumber: pg.gameNumber,
        tournamentName: pg.tournamentName,
        mvpPlayerId: pg.mvpPlayerId,
        bluePlayers: pg.blueTeam.players.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          spell: p.spell,
          items: normalizeItems(p.items),
          level: p.level,
          kills: p.kills,
          deaths: p.deaths,
          assists: p.assists,
          kda: p.kda,
          gold: p.gold,
          damage: p.damage,
          emblem: p.emblem,
        })),
        redPlayers: pg.redTeam.players.slice(0, 5).map((p) => ({
          name: p.name,
          lane: p.lane,
          photo: p.photo,
          hero: p.hero,
          heroImg: p.heroImg,
          spell: p.spell,
          items: normalizeItems(p.items),
          level: p.level,
          kills: p.kills,
          deaths: p.deaths,
          assists: p.assists,
          kda: p.kda,
          gold: p.gold,
          damage: p.damage,
          emblem: p.emblem,
        })),
      };
    }

    default:
      return null;
  }
}

function saveAndBroadcastIfChanged<K extends StateSection>(
  section: K,
  prev: FullState[K],
  next: FullState[K],
  updatedSections: StateSection[]
): void {
  if (JSON.stringify(prev) === JSON.stringify(next)) {
    return;
  }
  const saved = setSectionState(section, next);
  broadcastStateUpdate(section, saved, "section_update");
  updatedSections.push(section);
}

function findMvpPlayerIndex(
  mvp: MvpState,
  sidePlayers: PlayerSyncPatch[],
  mvpPlayerId?: string | null
): number {
  if (typeof mvpPlayerId === "string" && mvpPlayerId.startsWith(`${mvp.side}-`)) {
    const parsed = Number.parseInt(mvpPlayerId.slice(mvp.side.length + 1), 10);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed < sidePlayers.length) {
      return parsed;
    }
  }

  const targetName = mvp.playerName.trim().toLowerCase();
  if (!targetName) {
    return -1;
  }
  return sidePlayers.findIndex(
    (p) => p.name.trim().toLowerCase() === targetName
  );
}

/**
 * Automatically synchronizes shared match data across sibling overlay sections
 * after a controller updates `sourceSection`. Persists changes in SQLite and
 * broadcasts SSE `section_update` events for every modified sibling section.
 */
/**
 * Lightweight sync used by ScoreSight OCR updates: syncs ONLY scoreboard team
 * stats and match duration into Postgame without touching player spells, heroes,
 * names, or lanes across Draft / Post-Draft / Postgame.
 */
export function syncScoreboardStatsOnly(sbRaw: ScoreboardState): void {
  const sb = normalizeScoreboardState(sbRaw);
  const prev = getSectionState("postgame");
  const next: PostGameState = {
    ...prev,
    duration: formatScoreboardDuration(sb.timer),
    blueTeam: {
      ...prev.blueTeam,
      totalKills: sb.blue.kills,
      totalGold: sb.blue.gold,
      turrets: sb.blue.turrets,
      turtles: sb.blue.turtles,
      lords: sb.blue.lords,
    },
    redTeam: {
      ...prev.redTeam,
      totalKills: sb.red.kills,
      totalGold: sb.red.gold,
      turrets: sb.red.turrets,
      turtles: sb.red.turtles,
      lords: sb.red.lords,
    },
  };
  const updated: StateSection[] = [];
  saveAndBroadcastIfChanged("postgame", prev, next, updated);
}

export function syncAfterSectionUpdate(
  sourceSection: StateSection,
  updatedData: unknown
): StateSection[] {
  if (!SYNC_SOURCE_SECTIONS.has(sourceSection)) {
    return [];
  }

  const patch = extractPatch(sourceSection, updatedData);
  if (!patch) {
    return [];
  }

  const updatedSections: StateSection[] = [];

  // 1. Sync to draft
  if (sourceSection !== "draft") {
    const prev = getSectionState("draft");
    const next: DraftState = {
      ...prev,
      tournamentName: patch.tournamentName ?? prev.tournamentName,
      tournamentLogo: patch.tournamentLogo ?? prev.tournamentLogo,
      matchFormat: patch.matchFormat ?? prev.matchFormat,
      gameNumber: patch.gameNumber ?? prev.gameNumber,
      blueTeam: { ...prev.blueTeam, ...patch.blueTeam },
      redTeam: { ...prev.redTeam, ...patch.redTeam },
      bluePicks: prev.bluePicks.map((slot, idx) => {
        const p = patch.bluePlayers[idx];
        if (!p) return slot;
        return {
          ...slot,
          name: p.name,
          lane: p.lane ?? slot.lane,
          photo: p.photo ?? slot.photo,
          hero: p.hero ?? slot.hero,
          heroImg: resolveHeroImg(p.hero, p.heroImg, slot.hero, slot.heroImg),
          spell: p.spell !== undefined ? p.spell : slot.spell,
        };
      }),
      redPicks: prev.redPicks.map((slot, idx) => {
        const p = patch.redPlayers[idx];
        if (!p) return slot;
        return {
          ...slot,
          name: p.name,
          lane: p.lane ?? slot.lane,
          photo: p.photo ?? slot.photo,
          hero: p.hero ?? slot.hero,
          heroImg: resolveHeroImg(p.hero, p.heroImg, slot.hero, slot.heroImg),
          spell: p.spell !== undefined ? p.spell : slot.spell,
        };
      }),
    };
    saveAndBroadcastIfChanged("draft", prev, next, updatedSections);
  }

  // 2. Sync to postdraft
  if (sourceSection !== "postdraft") {
    const prev = getSectionState("postdraft");
    const next: PostDraftState = {
      ...prev,
      blueTeam: { ...prev.blueTeam, ...patch.blueTeam },
      redTeam: { ...prev.redTeam, ...patch.redTeam },
      bluePicks: prev.bluePicks.map((slot, idx) => {
        const p = patch.bluePlayers[idx];
        if (!p) return slot;
        return {
          ...slot,
          name: p.name,
          lane: p.lane ?? slot.lane,
          photo: p.photo ?? slot.photo,
          hero: p.hero ?? slot.hero,
          heroImg: resolveHeroImg(p.hero, p.heroImg, slot.hero, slot.heroImg),
          spell: p.spell !== undefined ? p.spell : slot.spell,
        };
      }),
      redPicks: prev.redPicks.map((slot, idx) => {
        const p = patch.redPlayers[idx];
        if (!p) return slot;
        return {
          ...slot,
          name: p.name,
          lane: p.lane ?? slot.lane,
          photo: p.photo ?? slot.photo,
          hero: p.hero ?? slot.hero,
          heroImg: resolveHeroImg(p.hero, p.heroImg, slot.hero, slot.heroImg),
          spell: p.spell !== undefined ? p.spell : slot.spell,
        };
      }),
    };
    saveAndBroadcastIfChanged("postdraft", prev, next, updatedSections);
  }

  // 3. Sync to scoreboard
  if (sourceSection !== "scoreboard") {
    const prev = getSectionState("scoreboard");
    const next: ScoreboardState = {
      ...prev,
      gameNumber: patch.gameNumber ?? prev.gameNumber,
      matchFormat: patch.matchFormat ?? prev.matchFormat,
      blueTeam: { ...prev.blueTeam, ...patch.blueTeam },
      redTeam: { ...prev.redTeam, ...patch.redTeam },
      blue: {
        ...prev.blue,
        players: prev.blue.players.map((slot, idx) => {
          const p = patch.bluePlayers[idx];
          if (!p) return slot;
          return {
            ...slot,
            name: p.name,
            lane: p.lane ?? slot.lane,
            photo: p.photo ?? slot.photo,
            hero: p.hero ?? slot.hero,
            heroImg: resolveHeroImg(
              p.hero,
              p.heroImg,
              slot.hero,
              slot.heroImg ?? ""
            ),
            spell: p.spell !== undefined ? p.spell : slot.spell,
            items: p.items !== undefined ? normalizeItems(p.items) : slot.items,
          };
        }),
      },
      red: {
        ...prev.red,
        players: prev.red.players.map((slot, idx) => {
          const p = patch.redPlayers[idx];
          if (!p) return slot;
          return {
            ...slot,
            name: p.name,
            lane: p.lane ?? slot.lane,
            photo: p.photo ?? slot.photo,
            hero: p.hero ?? slot.hero,
            heroImg: resolveHeroImg(
              p.hero,
              p.heroImg,
              slot.hero,
              slot.heroImg ?? ""
            ),
            spell: p.spell !== undefined ? p.spell : slot.spell,
            items: p.items !== undefined ? normalizeItems(p.items) : slot.items,
          };
        }),
      },
    };
    saveAndBroadcastIfChanged("scoreboard", prev, next, updatedSections);
  }

  // 4. Sync to postgame
  let latestPostGameMvpId: string | null | undefined = patch.mvpPlayerId;
  if (sourceSection !== "postgame") {
    const prev = getSectionState("postgame");
    latestPostGameMvpId = prev.mvpPlayerId;

    const nextBlueBans = patch.blueBans ?? prev.blueTeam.bans;
    const nextRedBans = patch.redBans ?? prev.redTeam.bans;

    const next: PostGameState = {
      ...prev,
      tournamentName: patch.tournamentName ?? prev.tournamentName,
      gameNumber: patch.gameNumber ?? prev.gameNumber,
      duration: patch.scoreboardStats?.duration ?? prev.duration,
      blueTeam: {
        ...prev.blueTeam,
        ...patch.blueTeam,
        totalKills:
          patch.scoreboardStats?.blue.kills ?? prev.blueTeam.totalKills,
        totalGold: patch.scoreboardStats?.blue.gold ?? prev.blueTeam.totalGold,
        turrets: patch.scoreboardStats?.blue.turrets ?? prev.blueTeam.turrets,
        turtles: patch.scoreboardStats?.blue.turtles ?? prev.blueTeam.turtles,
        lords: patch.scoreboardStats?.blue.lords ?? prev.blueTeam.lords,
        bans: nextBlueBans,
        players: prev.blueTeam.players.map((slot, idx) => {
          const p = patch.bluePlayers[idx];
          const ban = patch.blueBans?.[idx];
          return {
            ...slot,
            ...(p
              ? {
                  name: p.name,
                  lane: p.lane ?? slot.lane,
                  photo: p.photo ?? slot.photo,
                  hero: p.hero ?? slot.hero,
                  heroImg: resolveHeroImg(
                    p.hero,
                    p.heroImg,
                    slot.hero,
                    slot.heroImg
                  ),
                  spell: p.spell !== undefined ? p.spell : slot.spell,
                  items:
                    p.items !== undefined
                      ? normalizeItems(p.items)
                      : slot.items,
                }
              : {}),
            ...(ban
              ? {
                  banHero: ban.hero,
                  banHeroImg: ban.img,
                }
              : {}),
          };
        }),
      },
      redTeam: {
        ...prev.redTeam,
        ...patch.redTeam,
        totalKills: patch.scoreboardStats?.red.kills ?? prev.redTeam.totalKills,
        totalGold: patch.scoreboardStats?.red.gold ?? prev.redTeam.totalGold,
        turrets: patch.scoreboardStats?.red.turrets ?? prev.redTeam.turrets,
        turtles: patch.scoreboardStats?.red.turtles ?? prev.redTeam.turtles,
        lords: patch.scoreboardStats?.red.lords ?? prev.redTeam.lords,
        bans: nextRedBans,
        players: prev.redTeam.players.map((slot, idx) => {
          const p = patch.redPlayers[idx];
          const ban = patch.redBans?.[idx];
          return {
            ...slot,
            ...(p
              ? {
                  name: p.name,
                  lane: p.lane ?? slot.lane,
                  photo: p.photo ?? slot.photo,
                  hero: p.hero ?? slot.hero,
                  heroImg: resolveHeroImg(
                    p.hero,
                    p.heroImg,
                    slot.hero,
                    slot.heroImg
                  ),
                  spell: p.spell !== undefined ? p.spell : slot.spell,
                  items:
                    p.items !== undefined
                      ? normalizeItems(p.items)
                      : slot.items,
                }
              : {}),
            ...(ban
              ? {
                  banHero: ban.hero,
                  banHeroImg: ban.img,
                }
              : {}),
          };
        }),
      },
    };
    saveAndBroadcastIfChanged("postgame", prev, next, updatedSections);
  }

  // 5. Sync to mvp when draft, scoreboard, or postgame updates the active MVP player
  if (
    sourceSection === "draft" ||
    sourceSection === "scoreboard" ||
    sourceSection === "postgame"
  ) {
    const prevMvp = getSectionState("mvp");
    if (prevMvp.visible) {
      const sideTeam =
        prevMvp.side === "blue" ? patch.blueTeam : patch.redTeam;
      const sidePlayers =
        prevMvp.side === "blue" ? patch.bluePlayers : patch.redPlayers;
      const matchedIdx = findMvpPlayerIndex(
        prevMvp,
        sidePlayers,
        latestPostGameMvpId
      );

      if (matchedIdx >= 0) {
        const p = sidePlayers[matchedIdx];
        const nextMvp: MvpState = {
          ...prevMvp,
          teamName: sideTeam.name,
          teamLogo: sideTeam.logo,
          playerName: p.name,
          lane: p.lane ?? prevMvp.lane,
          playerPhoto: p.photo ?? prevMvp.playerPhoto,
          hero: p.hero ?? prevMvp.hero,
          heroImg: resolveHeroImg(
            p.hero,
            p.heroImg,
            prevMvp.hero,
            prevMvp.heroImg
          ),
          spell: p.spell !== undefined ? p.spell : prevMvp.spell,
          items: p.items !== undefined ? normalizeItems(p.items) : prevMvp.items,
          level: p.level ?? prevMvp.level,
          kills: p.kills ?? prevMvp.kills,
          deaths: p.deaths ?? prevMvp.deaths,
          assists: p.assists ?? prevMvp.assists,
          kda: p.kda ?? prevMvp.kda,
          gold: p.gold ?? prevMvp.gold,
          damage: p.damage ?? prevMvp.damage,
          emblem: p.emblem ?? prevMvp.emblem,
        };
        saveAndBroadcastIfChanged("mvp", prevMvp, nextMvp, updatedSections);
      }
    }
  }

  return updatedSections;
}
