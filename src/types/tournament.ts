export type Side = "blue" | "red";

export type LaneRole = "none" | "gold" | "junggle" | "mid" | "roam" | "exp";

export type Lane = LaneRole;

export type PhaseType =
  | "upcoming"
  | "schedule"
  | "draft"
  | "postdraft"
  | "scoreboard"
  | "highlight"
  | "postgame"
  | "mvp";

export type StateSection = PhaseType | "sequence" | "roster";

export const STATE_SECTIONS: readonly StateSection[] = [
  "draft",
  "postdraft",
  "scoreboard",
  "postgame",
  "mvp",
  "highlight",
  "upcoming",
  "schedule",
  "sequence",
  "roster",
] as const;

export const PHASE_TYPES: readonly PhaseType[] = [
  "upcoming",
  "schedule",
  "draft",
  "postdraft",
  "scoreboard",
  "highlight",
  "postgame",
  "mvp",
] as const;

export interface HeroSlot {
  hero: string;
  img: string;
}

export interface TeamInfo {
  name: string;
  shortName: string;
  logo: string;
  score: number;
}

export interface PlayerDraftSlot {
  name: string;
  lane: LaneRole;
  hero: string;
  heroImg: string;
  photo: string;
  spell?: string;
}

export interface DraftPhaseDefinition {
  index: number;
  side: Side | "both";
  action: "ban" | "pick" | "adjustment";
  label: string;
  slots: number[];
}

export const DRAFT_PHASES: readonly DraftPhaseDefinition[] = [
  { index: 0, side: "blue", action: "ban", label: "BLUE BAN 1", slots: [0] },
  { index: 1, side: "red", action: "ban", label: "RED BAN 1", slots: [0] },
  { index: 2, side: "blue", action: "ban", label: "BLUE BAN 2", slots: [1] },
  { index: 3, side: "red", action: "ban", label: "RED BAN 2", slots: [1] },
  { index: 4, side: "blue", action: "ban", label: "BLUE BAN 3", slots: [2] },
  { index: 5, side: "red", action: "ban", label: "RED BAN 3", slots: [2] },
  { index: 6, side: "blue", action: "pick", label: "BLUE PICK 1", slots: [0] },
  { index: 7, side: "red", action: "pick", label: "RED PICK 1 & 2", slots: [0, 1] },
  { index: 8, side: "blue", action: "pick", label: "BLUE PICK 2 & 3", slots: [1, 2] },
  { index: 9, side: "red", action: "pick", label: "RED PICK 3", slots: [2] },
  { index: 10, side: "red", action: "ban", label: "RED BAN 4", slots: [3] },
  { index: 11, side: "blue", action: "ban", label: "BLUE BAN 4", slots: [3] },
  { index: 12, side: "red", action: "ban", label: "RED BAN 5", slots: [4] },
  { index: 13, side: "blue", action: "ban", label: "BLUE BAN 5", slots: [4] },
  { index: 14, side: "red", action: "pick", label: "RED PICK 4", slots: [3] },
  { index: 15, side: "blue", action: "pick", label: "BLUE PICK 4 & 5", slots: [3, 4] },
  { index: 16, side: "red", action: "pick", label: "RED PICK 5", slots: [4] },
  { index: 17, side: "both", action: "adjustment", label: "ADJUSTMENT", slots: [] },
] as const;

export interface DraftState {
  tournamentName: string;
  tournamentLogo: string;
  matchFormat: string;
  gameNumber: number;
  timer: number;
  timerDuration: number;
  timerRunning: boolean;
  timerUpdatedAt: number | null;
  currentPhase: number;
  playVoiceLines: boolean;
  blueTeam: TeamInfo;
  redTeam: TeamInfo;
  blueBans: HeroSlot[];
  redBans: HeroSlot[];
  bluePicks: PlayerDraftSlot[];
  redPicks: PlayerDraftSlot[];
}

export interface PostDraftState {
  syncFromDraft: boolean;
  title: string;
  subtitle: string;
  showLanes: boolean;
  showPlayerPhotos: boolean;
  blueTeam: TeamInfo;
  redTeam: TeamInfo;
  bluePicks: PlayerDraftSlot[];
  redPicks: PlayerDraftSlot[];
}

export interface ScoreboardPlayer {
  name: string;
  lane: LaneRole;
  photo: string;
  hero: string;
  heroImg?: string;
  spell: string;
  items: string[];
}

export interface ScoreboardSideStats {
  kills: number;
  gold: number;
  goldDisplay: string;
  turrets: number;
  turtles: number;
  lords: number;
  players: ScoreboardPlayer[];
}

export type ScoreboardTeamState = ScoreboardSideStats;

export interface ScoreboardBannerConfig {
  visible: boolean;
  position: "hud-left" | "under-minimap";
  imageUrl: string;
  title: string;
  subtitle: string;
  sponsor: string;
  accentColor: string;
}

export interface ScoreboardState {
  gameNumber: number;
  matchFormat: string;
  blueTeam: TeamInfo;
  redTeam: TeamInfo;
  blue: ScoreboardSideStats;
  red: ScoreboardSideStats;
  timer: {
    seconds: number;
    running: boolean;
    updatedAt: number | null;
  };
  leftBanner: ScoreboardBannerConfig;
}

export interface PlayerPostGameStats {
  id: string;
  name: string;
  lane: LaneRole;
  hero: string;
  heroImg: string;
  banHero: string;
  banHeroImg: string;
  photo: string;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  kda: string;
  gold: number;
  damage: number;
  spell: string;
  emblem: string;
  items: string[];
}

export interface PostGameTeamStats extends TeamInfo {
  totalGold: number;
  totalKills: number;
  turrets: number;
  turtles: number;
  lords: number;
  bans: HeroSlot[];
  players: PlayerPostGameStats[];
}

export interface PostGameState {
  tournamentName: string;
  gameNumber: number;
  duration: string;
  winner: "none" | Side;
  mvpPlayerId: string | null;
  blueTeam: PostGameTeamStats;
  redTeam: PostGameTeamStats;
}

export interface MvpState {
  visible: boolean;
  side: Side;
  teamName: string;
  teamLogo: string;
  playerName: string;
  playerPhoto: string;
  hero: string;
  heroImg: string;
  lane: LaneRole;
  badge: string;
  title: string;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  kda: string;
  gold: number;
  damage: number;
  killParticipation: string;
  spell: string;
  emblem: string;
  items: string[];
}

export interface HighlightClip {
  id: string;
  source: "folder" | "upload";
  filename: string;
  name: string;
  url: string;
  size?: number;
}

export interface HighlightSpotlight {
  playerName: string;
  teamName: string;
  side: Side;
  hero: string;
  heroImg: string;
  playerPhoto: string;
  statLabel: string;
  statValue: string;
  mediaUrl: string;
  caption: string;
}

export interface HighlightState {
  active: boolean;
  mode: "video" | "spotlight";
  playing: boolean;
  bannerText: string;
  subText: string;
  speed: number;
  muted: boolean;
  currentClip: HighlightClip | null;
  queue: HighlightClip[];
  spotlight: HighlightSpotlight;
  timestamp: number;
}

export interface UpcomingTeamInfo extends TeamInfo {
  roster: string[];
}

export interface UpcomingState {
  tournamentName: string;
  tournamentLogo: string;
  badgeText: string;
  matchFormat: string;
  matchTimeLabel: string;
  team1: UpcomingTeamInfo;
  team2: UpcomingTeamInfo;
  timerFormat: "mmss" | "min";
  timer: {
    seconds: number;
    duration: number;
    running: boolean;
    updatedAt: number | null;
  };
}

export interface ScheduleItem {
  id: string;
  show: boolean;
  time: string;
  team1: string;
  logo1: string;
  score1: string;
  team2: string;
  logo2: string;
  score2: string;
  status: "upcoming" | "live" | "finished";
}

export interface ScheduleState {
  title: string;
  subtitle: string;
  layout: "horizontal" | "vertical";
  rotateSeconds: number;
  items: ScheduleItem[];
}

export interface SequenceStep {
  id: string;
  phase: PhaseType;
  label: string;
  enabled: boolean;
}

export interface SequenceState {
  activeStepId: string;
  activePhase: PhaseType;
  autoTransition: boolean;
  steps: SequenceStep[];
}

export interface ImportedPlayer {
  id: string;
  ign: string;
  fullName: string;
  role: string;
  lane: LaneRole;
  playerType: "Main" | "Sub";
  rank: string;
  mlbbId: string;
  photo?: string;
}

export interface ImportedTeam {
  id: string;
  trackingCode: string;
  status: string;
  name: string;
  tag: string;
  captainName: string;
  logoUrl: string;
  players: ImportedPlayer[];
}

export interface RosterState {
  teams: ImportedTeam[];
  selectedBlueTeamId: string | null;
  selectedRedTeamId: string | null;
  nameDisplay: "ign" | "fullName";
  importedAt: number | null;
  sourceFilename: string;
}

export interface FullState {
  draft: DraftState;
  postdraft: PostDraftState;
  scoreboard: ScoreboardState;
  postgame: PostGameState;
  mvp: MvpState;
  highlight: HighlightState;
  upcoming: UpcomingState;
  schedule: ScheduleState;
  sequence: SequenceState;
  roster: RosterState;
}

export interface SSEEventPayload {
  type: "init" | "section_update" | "sequence_change" | "full_sync";
  section?: StateSection;
  data: unknown;
  timestamp: number;
}

export interface HeroAsset {
  name: string;
  img: string;
  voice: string;
}

export interface NamedAsset {
  name: string;
  img: string;
}

export interface AssetsManifest {
  heroes: HeroAsset[];
  spells: NamedAsset[];
  items: NamedAsset[];
  emblems: string[];
  lanes: NamedAsset[];
  flags: NamedAsset[];
  players: { team: string; name: string; img: string }[];
  uploads: { filename: string; url: string; type: "image" | "video" }[];
  highlights: HighlightClip[];
}
