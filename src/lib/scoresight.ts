import type { ScoreboardState } from "@/types/tournament";

export interface ScoreSightFieldMap {
  blueKills: string;
  redKills: string;
  blueGold: string;
  redGold: string;
  blueTurrets: string;
  redTurrets: string;
  blueTurtles: string;
  redTurtles: string;
  blueLords: string;
  redLords: string;
  timer: string;
}

export const DEFAULT_SCORESIGHT_FIELD_MAP: ScoreSightFieldMap = {
  blueKills: "blue_kills",
  redKills: "red_kills",
  blueGold: "blue_gold",
  redGold: "red_gold",
  blueTurrets: "blue_turrets",
  redTurrets: "red_turrets",
  blueTurtles: "blue_turtles",
  redTurtles: "red_turtles",
  blueLords: "blue_lords",
  redLords: "red_lords",
  timer: "timer",
};

export function normalizeKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Extracts a flat map of normalized field name -> raw string value from
 * ScoreSight JSON payloads (flat object, nested boxes/results/detections arrays)
 * or CSV exports.
 */
export function extractScoreSightFields(input: unknown): Record<string, string> {
  const fields: Record<string, string> = {};

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return fields;

    // Try JSON first
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return extractScoreSightFields(JSON.parse(trimmed));
      } catch {
        // Fall through to CSV parser
      }
    }

    // Parse CSV: supports either (header row + data row) or (key,value rows)
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length >= 2) {
      const firstCols = parseCsvLine(lines[0]);
      const lastCols = parseCsvLine(lines[lines.length - 1]);
      if (firstCols.length > 2 && lastCols.length >= firstCols.length) {
        firstCols.forEach((header, idx) => {
          const norm = normalizeKey(header);
          if (norm && lastCols[idx] !== undefined) {
            fields[norm] = lastCols[idx];
          }
        });
        return fields;
      }
    }

    for (const line of lines) {
      const cols = parseCsvLine(line);
      if (cols.length >= 2) {
        const norm = normalizeKey(cols[0]);
        if (norm) fields[norm] = cols[1];
      }
    }
    return fields;
  }

  if (Array.isArray(input)) {
    for (const item of input) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const name = rec.name ?? rec.label ?? rec.field ?? rec.key ?? rec.id;
        const val = rec.value ?? rec.text ?? rec.result ?? rec.ocr;
        if (typeof name === "string" && (typeof val === "string" || typeof val === "number")) {
          const norm = normalizeKey(name);
          if (norm) fields[norm] = String(val).trim();
        }
      }
    }
    return fields;
  }

  if (input && typeof input === "object") {
    const obj = input as Record<string, unknown>;

    // Check common ScoreSight nested array containers
    for (const containerKey of ["boxes", "results", "detections", "fields", "items", "data"]) {
      const nested = obj[containerKey];
      if (Array.isArray(nested)) {
        Object.assign(fields, extractScoreSightFields(nested));
      } else if (nested && typeof nested === "object" && !Array.isArray(nested)) {
        Object.assign(fields, extractScoreSightFields(nested));
      }
    }

    // Also inspect top-level primitive properties
    for (const [k, v] of Object.entries(obj)) {
      if (k === "mapping" || k === "url" || k === "file") continue;
      if (typeof v === "string" || typeof v === "number") {
        const norm = normalizeKey(k);
        if (norm) fields[norm] = String(v).trim();
      } else if (v && typeof v === "object" && !Array.isArray(v)) {
        const rec = v as Record<string, unknown>;
        const innerVal = rec.value ?? rec.text ?? rec.result;
        if (typeof innerVal === "string" || typeof innerVal === "number") {
          const norm = normalizeKey(k);
          if (norm) fields[norm] = String(innerVal).trim();
        }
      }
    }
  }

  return fields;
}

export function parseIntegerStat(raw?: string, maxVal = 999): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9]/g, "");
  if (!cleaned) return null;
  const parsed = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > maxVal) return null;
  return parsed;
}

export function parseGoldStat(
  raw?: string,
  currentGold = 0
): { gold: number; goldDisplay: string } | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/,/g, "");
  if (!cleaned) return null;

  // Explicit "13.5k" / "42.8K" format
  const kMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*k/);
  if (kMatch) {
    const num = Number.parseFloat(kMatch[1]);
    if (!Number.isFinite(num) || num < 0 || num > 999) return null;
    const gold = Math.round(num * 1000);
    return { gold, goldDisplay: `${num.toFixed(1)}k` };
  }

  // Decimal without "k" (e.g. "13.5" -> 13.5k)
  const decimalMatch = cleaned.match(/(\d+\.\d+)/);
  if (decimalMatch) {
    const num = Number.parseFloat(decimalMatch[1]);
    if (!Number.isFinite(num) || num < 0 || num > 999) return null;
    const gold = Math.round(num * 1000);
    return { gold, goldDisplay: `${num.toFixed(1)}k` };
  }

  // Digits only (no "." and no "k")
  const digits = cleaned.replace(/[^0-9]/g, "");
  if (!digits) return null;
  const num = Number.parseInt(digits, 10);
  if (!Number.isFinite(num) || num < 0 || num > 999999) return null;

  // Only interpret 3 digits (100..999) as stripped "10.0k..99.9k" once team gold
  // has already reached the 10k transition (>= 9000). Below 9000, 3-digit values
  // like 500 or 950 are exact early-game gold with no "k".
  if (currentGold >= 9000 && digits.length === 3 && num >= 100 && num <= 999) {
    const kVal = num / 10;
    return {
      gold: num * 100,
      goldDisplay: `${kVal.toFixed(1)}k`,
    };
  }

  // Under 10,000 (1-4 digits, e.g. 500, 1002, 9850): exact gold without "k"
  if (num < 10000) {
    return {
      gold: num,
      goldDisplay: String(num),
    };
  }

  // 10,000+ (5+ digits): format as "k" (e.g. 13500 -> 13.5k)
  return {
    gold: num,
    goldDisplay: `${(num / 1000).toFixed(1)}k`,
  };
}

export function parseTimerStat(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const colonMatch = trimmed.match(/(\d{1,2})\s*[:.;]\s*(\d{2})/);
  if (colonMatch) {
    const mins = Number.parseInt(colonMatch[1], 10);
    const secs = Number.parseInt(colonMatch[2], 10);
    if (secs >= 0 && secs < 60 && mins >= 0 && mins <= 180) {
      return mins * 60 + secs;
    }
  }
  const compact = trimmed.replace(/[^0-9]/g, "");
  if (compact.length >= 3 && compact.length <= 5) {
    const mins = Number.parseInt(compact.slice(0, -2), 10);
    const secs = Number.parseInt(compact.slice(-2), 10);
    if (secs >= 0 && secs < 60 && mins >= 0 && mins <= 180) {
      return mins * 60 + secs;
    }
  }
  return null;
}

export interface ScoreSightApplyResult {
  nextScoreboard: ScoreboardState;
  changed: boolean;
  appliedFields: Record<string, string | number>;
}

export type ScoreSightStabilityTracker = Record<
  string,
  { candidate: number; count: number }
>;

/**
 * Anti-flicker OCR stability guard:
 * - Normal forward increments (e.g. +1..+2 kills, +1 turret/turtle/lord, +0.1k..+5k gold,
 *   +1..+15s timer) are accepted immediately.
 * - Large upward jumps (e.g. 1 -> 7 single-frame glitch) require 2 consecutive consistent reads.
 * - Downward drops (e.g. 7 -> 1 glitch, OR a new game starting at 00:01 / 1500 gold) require
 *   3 consecutive consistent reads (allowing steady forward progress like 00:01 -> 00:02 -> 00:03
 *   or 1500 -> 1540 -> 1590 so new games auto-reset without manual intervention while 1-2 frame
 *   OCR flickers stay blocked).
 */
function acceptStableNumber(
  tracker: ScoreSightStabilityTracker | undefined,
  key: string,
  currentVal: number,
  nextVal: number,
  maxNormalIncrease: number
): boolean {
  if (nextVal === currentVal) {
    if (tracker) delete tracker[key];
    return false;
  }

  if (!tracker) return true;

  const delta = nextVal - currentVal;
  if (delta > 0 && delta <= maxNormalIncrease) {
    delete tracker[key];
    return true;
  }

  const requiredFrames = delta < 0 ? 3 : 2;
  const prev = tracker[key];
  const isConsistentWithCandidate =
    prev !== undefined &&
    nextVal >= prev.candidate &&
    nextVal <= prev.candidate + maxNormalIncrease;

  if (isConsistentWithCandidate) {
    const nextCount = prev.count + 1;
    if (nextCount >= requiredFrames) {
      delete tracker[key];
      return true;
    }
    tracker[key] = { candidate: nextVal, count: nextCount };
    return false;
  }

  tracker[key] = { candidate: nextVal, count: 1 };
  return false;
}

export function applyScoreSightFields(
  current: ScoreboardState,
  fields: Record<string, string>,
  mappingPatch?: Partial<ScoreSightFieldMap>,
  tracker?: ScoreSightStabilityTracker
): ScoreSightApplyResult {
  const map: ScoreSightFieldMap = {
    ...DEFAULT_SCORESIGHT_FIELD_MAP,
    ...(mappingPatch ?? {}),
  };

  const lookup = (mappedName: string): string | undefined => {
    const norm = normalizeKey(mappedName);
    return norm ? fields[norm] : undefined;
  };

  let changed = false;
  const appliedFields: Record<string, string | number> = {};

  const nextBlue = { ...current.blue };
  const nextRed = { ...current.red };
  let nextTimer = current.timer;

  const blueKills = parseIntegerStat(lookup(map.blueKills), 250);
  if (blueKills !== null) {
    appliedFields.blueKills = blueKills;
    if (acceptStableNumber(tracker, "blueKills", nextBlue.kills, blueKills, 2)) {
      nextBlue.kills = blueKills;
      changed = true;
    }
  }

  const redKills = parseIntegerStat(lookup(map.redKills), 250);
  if (redKills !== null) {
    appliedFields.redKills = redKills;
    if (acceptStableNumber(tracker, "redKills", nextRed.kills, redKills, 2)) {
      nextRed.kills = redKills;
      changed = true;
    }
  }

  const blueGold = parseGoldStat(lookup(map.blueGold), nextBlue.gold);
  if (blueGold !== null) {
    appliedFields.blueGold = blueGold.goldDisplay;
    if (
      acceptStableNumber(tracker, "blueGold", nextBlue.gold, blueGold.gold, 5000)
    ) {
      nextBlue.gold = blueGold.gold;
      nextBlue.goldDisplay = blueGold.goldDisplay;
      changed = true;
    }
  }

  const redGold = parseGoldStat(lookup(map.redGold), nextRed.gold);
  if (redGold !== null) {
    appliedFields.redGold = redGold.goldDisplay;
    if (
      acceptStableNumber(tracker, "redGold", nextRed.gold, redGold.gold, 5000)
    ) {
      nextRed.gold = redGold.gold;
      nextRed.goldDisplay = redGold.goldDisplay;
      changed = true;
    }
  }

  const blueTurrets = parseIntegerStat(lookup(map.blueTurrets), 15);
  if (blueTurrets !== null) {
    appliedFields.blueTurrets = blueTurrets;
    if (
      acceptStableNumber(tracker, "blueTurrets", nextBlue.turrets, blueTurrets, 1)
    ) {
      nextBlue.turrets = blueTurrets;
      changed = true;
    }
  }

  const redTurrets = parseIntegerStat(lookup(map.redTurrets), 15);
  if (redTurrets !== null) {
    appliedFields.redTurrets = redTurrets;
    if (
      acceptStableNumber(tracker, "redTurrets", nextRed.turrets, redTurrets, 1)
    ) {
      nextRed.turrets = redTurrets;
      changed = true;
    }
  }

  const blueTurtles = parseIntegerStat(lookup(map.blueTurtles), 15);
  if (blueTurtles !== null) {
    appliedFields.blueTurtles = blueTurtles;
    if (
      acceptStableNumber(tracker, "blueTurtles", nextBlue.turtles, blueTurtles, 1)
    ) {
      nextBlue.turtles = blueTurtles;
      changed = true;
    }
  }

  const redTurtles = parseIntegerStat(lookup(map.redTurtles), 15);
  if (redTurtles !== null) {
    appliedFields.redTurtles = redTurtles;
    if (
      acceptStableNumber(tracker, "redTurtles", nextRed.turtles, redTurtles, 1)
    ) {
      nextRed.turtles = redTurtles;
      changed = true;
    }
  }

  const blueLords = parseIntegerStat(lookup(map.blueLords), 15);
  if (blueLords !== null) {
    appliedFields.blueLords = blueLords;
    if (acceptStableNumber(tracker, "blueLords", nextBlue.lords, blueLords, 1)) {
      nextBlue.lords = blueLords;
      changed = true;
    }
  }

  const redLords = parseIntegerStat(lookup(map.redLords), 15);
  if (redLords !== null) {
    appliedFields.redLords = redLords;
    if (acceptStableNumber(tracker, "redLords", nextRed.lords, redLords, 1)) {
      nextRed.lords = redLords;
      changed = true;
    }
  }

  const timerSeconds = parseTimerStat(lookup(map.timer));
  if (timerSeconds !== null) {
    const mins = Math.floor(timerSeconds / 60);
    const secs = timerSeconds % 60;
    appliedFields.timer = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    if (
      acceptStableNumber(
        tracker,
        "timer",
        current.timer.seconds,
        timerSeconds,
        15
      )
    ) {
      nextTimer = {
        seconds: timerSeconds,
        running: false,
        updatedAt: null,
      };
      changed = true;
    }
  }

  const nextScoreboard: ScoreboardState = changed
    ? {
        ...current,
        blue: nextBlue,
        red: nextRed,
        timer: nextTimer,
      }
    : current;

  return { nextScoreboard, changed, appliedFields };
}
