import type {
  DraftState,
  FullState,
  HighlightState,
  LaneRole,
  MvpState,
  PlayerDraftSlot,
  PlayerPostGameStats,
  PostDraftState,
  PostGameState,
  RosterState,
  ScheduleState,
  ScoreboardPlayer,
  ScoreboardSideStats,
  ScoreboardState,
  SequenceState,
  StateSection,
  UpcomingState,
} from "@/types/tournament";

export const DEFAULT_LANES: LaneRole[] = ["exp", "junggle", "mid", "gold", "roam"];

const WATERMARKED_ASSET_PATTERNS = [
  "/assets/other/tourlogo",
  "/assets/other/nologo",
  "/assets/other/postgame",
  "/assets/other/full1",
  "/assets/other/draftbg",
  "/assets/other/teamframe",
  "/assets/other/tourinfo",
  "/assets/other/bab2",
  "/assets/other/leftbanning",
  "/assets/other/rightbanning",
  "/assets/other/leftpicking",
  "/assets/other/rightpicking",
  "/assets/other/adjustment",
  "falselogowhite",
];

/**
 * Strips legacy watermarked reference asset paths (e.g. tourlogo.png,
 * nologo.png, postgame.png, full1.png) so persisted SQLite rows immediately
 * render clean monochrome geometry instead of baked-in watermarks.
 */
export function sanitizeOverlayAssetUrl(url?: string | null): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (WATERMARKED_ASSET_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return "";
  }
  return trimmed;
}

/**
 * Returns true if a player photo path is an actual imported/selected photo
 * rather than empty or a built-in placeholder (`noplayer.png`, `transparent.png`).
 */
export function hasRealPlayerPhoto(photo?: string | null): boolean {
  const clean = sanitizeOverlayAssetUrl(photo);
  if (!clean) return false;
  const lower = clean.toLowerCase();
  if (lower.endsWith("/noplayer.png") || lower === "noplayer.png") return false;
  if (lower.endsWith("/transparent.png") || lower === "transparent.png") {
    return false;
  }
  return true;
}

/**
 * Resolves a player's display image: uses the imported player photo if present,
 * otherwise falls back to the team's logo when available.
 */
export function resolvePlayerPhotoOrTeamLogo(
  photo?: string | null,
  teamLogo?: string | null
): { src: string; isTeamLogo: boolean } {
  const cleanLogo = sanitizeOverlayAssetUrl(teamLogo);
  if (hasRealPlayerPhoto(photo)) {
    const cleanPhoto = sanitizeOverlayAssetUrl(photo);
    if (cleanLogo && cleanPhoto === cleanLogo) {
      return { src: cleanLogo, isTeamLogo: true };
    }
    return { src: cleanPhoto, isTeamLogo: false };
  }
  if (cleanLogo) {
    return { src: cleanLogo, isTeamLogo: true };
  }
  return { src: "", isTeamLogo: false };
}

/**
 * Recursively clears legacy watermarked asset URLs from any persisted state object.
 */
export function sanitizeWatermarkedUrlsDeep<T>(value: T): T {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    if (WATERMARKED_ASSET_PATTERNS.some((pattern) => lower.includes(pattern))) {
      return "" as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeWatermarkedUrlsDeep(item)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeWatermarkedUrlsDeep(v);
    }
    return out as T;
  }
  return value;
}

export function createEmptyItems(): string[] {
  return ["", "", "", "", "", ""];
}

export function normalizeItems(items?: string[] | null): string[] {
  const arr = Array.isArray(items) ? items.slice(0, 6) : [];
  while (arr.length < 6) {
    arr.push("");
  }
  return arr.map((item) => (typeof item === "string" ? item : ""));
}

export function createDefaultDraftPicks(prefix: string): PlayerDraftSlot[] {
  return DEFAULT_LANES.map((lane, idx) => ({
    name: `${prefix} Player ${idx + 1}`,
    lane,
    hero: "",
    heroImg: "",
    photo: "/assets/player/noplayer.png",
    spell: "",
  }));
}

export function createEmptyBans() {
  return Array.from({ length: 5 }, () => ({ hero: "", img: "" }));
}

export function createDefaultScoreboardPlayers(
  side: "blue" | "red"
): ScoreboardPlayer[] {
  const prefix = side === "blue" ? "BLUE" : "RED";
  return DEFAULT_LANES.map((lane, idx) => ({
    name: `${prefix} Player ${idx + 1}`,
    lane,
    photo: "/assets/player/noplayer.png",
    hero: "",
    heroImg: "",
    spell: "",
    items: createEmptyItems(),
  }));
}

export function normalizeScoreboardSide(
  side: "blue" | "red",
  raw?: Partial<ScoreboardSideStats> | null
): ScoreboardSideStats {
  const defaults = createDefaultScoreboardPlayers(side);
  const rawPlayers = Array.isArray(raw?.players) ? raw.players : [];
  const players: ScoreboardPlayer[] = defaults.map((def, idx) => {
    const p = rawPlayers[idx];
    if (!p || typeof p !== "object") {
      return def;
    }
    return {
      name: typeof p.name === "string" ? p.name : def.name,
      lane: p.lane ?? def.lane,
      photo: typeof p.photo === "string" ? p.photo : def.photo,
      hero: typeof p.hero === "string" ? p.hero : "",
      heroImg: typeof p.heroImg === "string" ? p.heroImg : "",
      spell: typeof p.spell === "string" ? p.spell : "",
      items: normalizeItems(p.items),
    };
  });

  return {
    kills: typeof raw?.kills === "number" ? raw.kills : 0,
    gold: typeof raw?.gold === "number" ? raw.gold : 0,
    goldDisplay:
      typeof raw?.goldDisplay === "string" ? raw.goldDisplay : "0.0k",
    turrets: typeof raw?.turrets === "number" ? raw.turrets : 0,
    turtles: typeof raw?.turtles === "number" ? raw.turtles : 0,
    lords: typeof raw?.lords === "number" ? raw.lords : 0,
    players,
  };
}

export function normalizeScoreboardState(
  raw: ScoreboardState
): ScoreboardState {
  return {
    ...DEFAULT_SCOREBOARD_STATE,
    ...raw,
    blue: normalizeScoreboardSide("blue", raw?.blue),
    red: normalizeScoreboardSide("red", raw?.red),
  };
}

export function createDefaultPostGamePlayers(side: "blue" | "red"): PlayerPostGameStats[] {
  const prefix = side === "blue" ? "BLUE" : "RED";
  return DEFAULT_LANES.map((lane, idx) => ({
    id: `${side}-${idx}`,
    name: `${prefix} Player ${idx + 1}`,
    lane,
    hero: "",
    heroImg: "",
    banHero: "",
    banHeroImg: "",
    photo: "/assets/player/noplayer.png",
    level: 15,
    kills: 0,
    deaths: 0,
    assists: 0,
    kda: "0/0/0",
    gold: 0,
    damage: 0,
    spell: "Flicker",
    emblem: "Assassin",
    items: ["", "", "", "", "", ""],
  }));
}

export const DEFAULT_DRAFT_STATE: DraftState = {
  tournamentName: "MLBB CHAMPIONSHIP",
  tournamentLogo: "",
  matchFormat: "BEST OF 3",
  gameNumber: 1,
  timer: 30,
  timerDuration: 30,
  timerRunning: false,
  timerUpdatedAt: null,
  currentPhase: 0,
  playVoiceLines: true,
  blueTeam: {
    name: "BLUE TEAM",
    shortName: "BLU",
    logo: "",
    score: 0,
  },
  redTeam: {
    name: "RED TEAM",
    shortName: "RED",
    logo: "",
    score: 0,
  },
  blueBans: createEmptyBans(),
  redBans: createEmptyBans(),
  bluePicks: createDefaultDraftPicks("BLUE"),
  redPicks: createDefaultDraftPicks("RED"),
};

export const DEFAULT_POSTDRAFT_STATE: PostDraftState = {
  syncFromDraft: true,
  title: "DRAFT SHOWCASE",
  subtitle: "GAME 1 • BEST OF 3",
  showLanes: true,
  showPlayerPhotos: true,
  blueTeam: { ...DEFAULT_DRAFT_STATE.blueTeam },
  redTeam: { ...DEFAULT_DRAFT_STATE.redTeam },
  bluePicks: createDefaultDraftPicks("BLUE"),
  redPicks: createDefaultDraftPicks("RED"),
};

export const DEFAULT_SCOREBOARD_STATE: ScoreboardState = {
  gameNumber: 1,
  matchFormat: "BO3",
  blueTeam: { ...DEFAULT_DRAFT_STATE.blueTeam },
  redTeam: { ...DEFAULT_DRAFT_STATE.redTeam },
  blue: {
    kills: 0,
    gold: 0,
    goldDisplay: "0.0k",
    turrets: 0,
    turtles: 0,
    lords: 0,
    players: createDefaultScoreboardPlayers("blue"),
  },
  red: {
    kills: 0,
    gold: 0,
    goldDisplay: "0.0k",
    turrets: 0,
    turtles: 0,
    lords: 0,
    players: createDefaultScoreboardPlayers("red"),
  },
  timer: {
    seconds: 0,
    running: false,
    updatedAt: null,
  },
  leftBanner: {
    visible: true,
    position: "under-minimap",
    imageUrl: "",
    title: "REYES MLBB CUP",
    subtitle: "SEASON 1",
    sponsor: "OFFICIAL BROADCAST",
    accentColor: "#38bdf8",
  },
};

export const DEFAULT_POSTGAME_STATE: PostGameState = {
  tournamentName: "MLBB CHAMPIONSHIP",
  gameNumber: 1,
  duration: "15:30",
  winner: "none",
  mvpPlayerId: null,
  blueTeam: {
    ...DEFAULT_DRAFT_STATE.blueTeam,
    totalGold: 0,
    totalKills: 0,
    turrets: 0,
    turtles: 0,
    lords: 0,
    bans: createEmptyBans(),
    players: createDefaultPostGamePlayers("blue"),
  },
  redTeam: {
    ...DEFAULT_DRAFT_STATE.redTeam,
    totalGold: 0,
    totalKills: 0,
    turrets: 0,
    turtles: 0,
    lords: 0,
    bans: createEmptyBans(),
    players: createDefaultPostGamePlayers("red"),
  },
};

export const DEFAULT_MVP_STATE: MvpState = {
  visible: true,
  side: "blue",
  teamName: "BLUE TEAM",
  teamLogo: "",
  playerName: "BLUE Player 1",
  playerPhoto: "/assets/player/noplayer.png",
  hero: "Aamon",
  heroImg: "/assets/HeroPick/aamon.png",
  lane: "junggle",
  badge: "MATCH MVP",
  title: "GAME 1 MVP",
  level: 15,
  kills: 8,
  deaths: 1,
  assists: 7,
  kda: "8/1/7",
  gold: 13450,
  damage: 64200,
  killParticipation: "75%",
  spell: "Retribution",
  emblem: "Assassin",
  items: [
    "Arcane Boots",
    "Feather of Heaven",
    "Genius Wand",
    "Concentrated Energy",
    "Divine Glaive",
    "Blood Wings",
  ],
};

export const DEFAULT_HIGHLIGHT_STATE: HighlightState = {
  active: false,
  mode: "spotlight",
  playing: false,
  bannerText: "MATCH HIGHLIGHT",
  subText: "BLUE TEAM VS RED TEAM • GAME 1",
  speed: 1,
  muted: false,
  currentClip: null,
  queue: [],
  spotlight: {
    playerName: "BLUE Player 1",
    teamName: "BLUE TEAM",
    side: "blue",
    hero: "Aamon",
    heroImg: "/assets/HeroPick/aamon.png",
    playerPhoto: "/assets/player/noplayer.png",
    statLabel: "SAVAGE PLAY",
    statValue: "8/1/7 KDA",
    mediaUrl: "",
    caption: "Unstoppable teamfight execution around the Lord pit.",
  },
  timestamp: 0,
};

export const DEFAULT_UPCOMING_STATE: UpcomingState = {
  tournamentName: "MLBB CHAMPIONSHIP",
  tournamentLogo: "",
  badgeText: "LIVE BROADCAST",
  matchFormat: "BEST OF 3",
  matchTimeLabel: "UP NEXT",
  team1: {
    name: "BLUE TEAM",
    shortName: "BLU",
    logo: "",
    score: 0,
    roster: ["Player 1", "Player 2", "Player 3", "Player 4", "Player 5"],
  },
  team2: {
    name: "RED TEAM",
    shortName: "RED",
    logo: "",
    score: 0,
    roster: ["Player 1", "Player 2", "Player 3", "Player 4", "Player 5"],
  },
  timerFormat: "mmss",
  timer: {
    seconds: 300,
    duration: 300,
    running: false,
    updatedAt: null,
  },
};

export const DEFAULT_SCHEDULE_STATE: ScheduleState = {
  title: "MATCH SCHEDULE",
  subtitle: "TODAY'S LINEUP",
  layout: "horizontal",
  rotateSeconds: 10,
  items: [
    {
      id: "match-1",
      show: true,
      time: "14:00",
      team1: "BLUE TEAM",
      logo1: "",
      score1: "0",
      team2: "RED TEAM",
      logo2: "",
      score2: "0",
      status: "live",
    },
    {
      id: "match-2",
      show: true,
      time: "16:00",
      team1: "TEAM ALPHA",
      logo1: "",
      score1: "0",
      team2: "TEAM OMEGA",
      logo2: "",
      score2: "0",
      status: "upcoming",
    },
    {
      id: "match-3",
      show: true,
      time: "18:00",
      team1: "TEAM NOVA",
      logo1: "",
      score1: "0",
      team2: "TEAM APEX",
      logo2: "",
      score2: "0",
      status: "upcoming",
    },
    {
      id: "match-4",
      show: true,
      time: "20:00",
      team1: "TEAM TITAN",
      logo1: "",
      score1: "0",
      team2: "TEAM VORTEX",
      logo2: "",
      score2: "0",
      status: "upcoming",
    },
  ],
};

export const DEFAULT_SEQUENCE_STATE: SequenceState = {
  activeStepId: "step-upcoming",
  activePhase: "upcoming",
  autoTransition: false,
  steps: [
    { id: "step-upcoming", phase: "upcoming", label: "Upcoming Match", enabled: true },
    { id: "step-schedule", phase: "schedule", label: "Match Schedule", enabled: true },
    { id: "step-draft", phase: "draft", label: "10-Ban Draft", enabled: true },
    { id: "step-postdraft", phase: "postdraft", label: "Post-Draft Showcase", enabled: true },
    { id: "step-scoreboard", phase: "scoreboard", label: "Live Scoreboard", enabled: true },
    { id: "step-highlight", phase: "highlight", label: "Match Highlight", enabled: true },
    { id: "step-postgame", phase: "postgame", label: "Post-Game Stats", enabled: true },
    { id: "step-mvp", phase: "mvp", label: "Match MVP", enabled: true },
  ],
};

export const DEFAULT_ROSTER_STATE: RosterState = {
  teams: [],
  selectedBlueTeamId: null,
  selectedRedTeamId: null,
  nameDisplay: "ign",
  importedAt: null,
  sourceFilename: "",
};

export function getDefaultState(): FullState {
  return structuredClone({
    draft: DEFAULT_DRAFT_STATE,
    postdraft: DEFAULT_POSTDRAFT_STATE,
    scoreboard: DEFAULT_SCOREBOARD_STATE,
    postgame: DEFAULT_POSTGAME_STATE,
    mvp: DEFAULT_MVP_STATE,
    highlight: DEFAULT_HIGHLIGHT_STATE,
    upcoming: DEFAULT_UPCOMING_STATE,
    schedule: DEFAULT_SCHEDULE_STATE,
    sequence: DEFAULT_SEQUENCE_STATE,
    roster: DEFAULT_ROSTER_STATE,
  });
}

export function getDefaultSectionState<K extends StateSection>(section: K): FullState[K] {
  return getDefaultState()[section];
}
