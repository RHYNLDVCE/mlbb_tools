import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  getDefaultSectionState,
  getDefaultState,
  normalizeScoreboardState,
  sanitizeWatermarkedUrlsDeep,
} from "@/lib/defaults";
import {
  STATE_SECTIONS,
  type FullState,
  type ScoreboardState,
  type StateSection,
} from "@/types/tournament";

function normalizeSectionData<K extends StateSection>(
  section: K,
  data: FullState[K]
): FullState[K] {
  const cleaned = sanitizeWatermarkedUrlsDeep(data);
  if (section === "scoreboard") {
    return normalizeScoreboardState(cleaned as ScoreboardState) as FullState[K];
  }
  return cleaned;
}

declare global {
  var __mlbbDb: DatabaseSync | undefined;
}

function getDb(): DatabaseSync {
  if (globalThis.__mlbbDb) {
    return globalThis.__mlbbDb;
  }

  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, "mlbb.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      section TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  const defaults = getDefaultState();
  const insertStmt = db.prepare(
    "INSERT OR IGNORE INTO app_state (section, data, updated_at) VALUES (?, ?, ?)"
  );
  const now = Date.now();
  for (const section of STATE_SECTIONS) {
    insertStmt.run(section, JSON.stringify(defaults[section]), now);
  }

  globalThis.__mlbbDb = db;
  return db;
}

export function isValidSection(section: string): section is StateSection {
  return (STATE_SECTIONS as readonly string[]).includes(section);
}

export function getSectionState<K extends StateSection>(section: K): FullState[K] {
  const db = getDb();
  const row = db
    .prepare("SELECT data FROM app_state WHERE section = ?")
    .get(section) as { data: string } | undefined;

  if (!row) {
    const fallback = getDefaultSectionState(section);
    setSectionState(section, fallback);
    return fallback;
  }

  try {
    const parsed = JSON.parse(row.data) as FullState[K];
    return normalizeSectionData(section, parsed);
  } catch {
    const fallback = getDefaultSectionState(section);
    setSectionState(section, fallback);
    return fallback;
  }
}

export function getFullState(): FullState {
  const db = getDb();
  const rows = db.prepare("SELECT section, data FROM app_state").all() as {
    section: string;
    data: string;
  }[];

  const defaults = getDefaultState();
  const result: Record<string, unknown> = { ...defaults };

  for (const row of rows) {
    if (isValidSection(row.section)) {
      try {
        const parsed = JSON.parse(row.data);
        result[row.section] = normalizeSectionData(row.section, parsed);
      } catch {
        result[row.section] = defaults[row.section];
      }
    }
  }

  const full = result as unknown as FullState;

  // Unify player spell & hero across draft / postdraft / scoreboard / postgame
  // so every overlay and controller shares one consistent setting when any
  // section has it populated and another section still has an older empty slot.
  for (const side of ["blue", "red"] as const) {
    const draftPicks =
      side === "blue" ? full.draft.bluePicks : full.draft.redPicks;
    const postDraftPicks =
      side === "blue" ? full.postdraft.bluePicks : full.postdraft.redPicks;
    const sbPlayers =
      side === "blue" ? full.scoreboard.blue.players : full.scoreboard.red.players;
    const pgPlayers =
      side === "blue"
        ? full.postgame.blueTeam.players
        : full.postgame.redTeam.players;

    for (let i = 0; i < 5; i++) {
      const dp = draftPicks?.[i];
      const pd = postDraftPicks?.[i];
      const sb = sbPlayers?.[i];
      const pg = pgPlayers?.[i];

      // Authoritative global spell priority: Draft -> Scoreboard -> Post-Draft -> Postgame
      const sharedSpell =
        dp?.spell || sb?.spell || pd?.spell || pg?.spell || "";
      if (sharedSpell) {
        if (dp && !dp.spell) dp.spell = sharedSpell;
        if (pd && !pd.spell) pd.spell = sharedSpell;
        if (sb && !sb.spell) sb.spell = sharedSpell;
        if (pg && !pg.spell) pg.spell = sharedSpell;
      }

      const sharedHero = dp?.hero || sb?.hero || pd?.hero || pg?.hero || "";
      const sharedHeroImg =
        dp?.heroImg || sb?.heroImg || pd?.heroImg || pg?.heroImg || "";
      if (sharedHero) {
        if (dp && !dp.hero) {
          dp.hero = sharedHero;
          dp.heroImg = dp.heroImg || sharedHeroImg;
        }
        if (pd && !pd.hero) {
          pd.hero = sharedHero;
          pd.heroImg = pd.heroImg || sharedHeroImg;
        }
        if (sb && !sb.hero) {
          sb.hero = sharedHero;
          sb.heroImg = sb.heroImg || sharedHeroImg;
        }
        if (pg && !pg.hero) {
          pg.hero = sharedHero;
          pg.heroImg = pg.heroImg || sharedHeroImg;
        }
      }
    }
  }

  return full;
}

export function setSectionState<K extends StateSection>(
  section: K,
  data: FullState[K]
): FullState[K] {
  const normalized = normalizeSectionData(section, data);
  const db = getDb();
  const now = Date.now();
  db.prepare(
    `INSERT INTO app_state (section, data, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(section) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(section, JSON.stringify(normalized), now);
  return normalized;
}

export function patchSectionState<K extends StateSection>(
  section: K,
  partial: Partial<FullState[K]>
): FullState[K] {
  const current = getSectionState(section);
  const merged = { ...current, ...partial } as FullState[K];
  return setSectionState(section, merged);
}

export function resetSectionState<K extends StateSection>(section: K): FullState[K] {
  const fallback = getDefaultSectionState(section);
  return setSectionState(section, fallback);
}
