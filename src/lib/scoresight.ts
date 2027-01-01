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

/**
 * Built-in fallback aliases for common ScoreSight box names & typos
 * (e.g. "red_turrents" observed in live ScoreSight config).
 */
const FIELD_FALLBACK_ALIASES: Record<keyof ScoreSightFieldMap, readonly string[]> = {
  blueKills: ["blue_kills", "blue_kill", "blue_score"],
  redKills: ["red_kills", "red_kill", "red_score"],
  blueGold: ["blue_gold"],
  redGold: ["red_gold"],
  blueTurrets: ["blue_turrets", "blue_turrents", "blue_towers", "blue_tower"],
  redTurrets: ["red_turrets", "red_turrents", "red_towers", "red_tower"],
  blueTurtles: ["blue_turtles", "blue_turtle"],
  redTurtles: ["red_turtles", "red_turtle"],
  blueLords: ["blue_lords", "blue_lord"],
  redLords: ["red_lords", "red_lord"],
  timer: ["timer", "time", "match_timer", "game_timer", "clock"],
};

const REJECTED_SCORESIGHT_STATES = new Set([
  "failedfilter",
  "empty",
  "disabled",
  "error",
  "invalid",
]);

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
        // Respect ScoreSight's built-in accuracy/filter state (skip FailedFilter / Empty frames)
        if (typeof rec.state === "string") {
          const normState = rec.state.trim().toLowerCase().replace(/[^a-z]/g, "");
          if (REJECTED_SCORESIGHT_STATES.has(normState)) {
            continue;
          }
        }
        const name = rec.name ?? rec.label ?? rec.field ?? rec.key ?? rec.id;
        const val = rec.value ?? rec.text ?? rec.result ?? rec.ocr;
        if (
          typeof name === "string" &&
          (typeof val === "string" || typeof val === "number")
        ) {
          const trimmedVal = String(val).trim();
          const norm = normalizeKey(name);
          if (norm && trimmedVal !== "") {
            fields[norm] = trimmedVal;
          }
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
  // Convert decimal commas before "k" (e.g. "27,5k" -> "27.5k") before stripping thousands commas ("12,500")
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/(\d+),(\d{1,2})(?=\s*k\b|$)/g, "$1.$2")
    .replace(/,/g, "");
  if (!cleaned) return null;

  // Explicit "13.5k" / "42.8K" format (reject if noisy letters other than 'k' trail immediately, e.g. "37kN")
  if (/[^0-9.\sk]/.test(cleaned)) {
    return null;
  }
  const kMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*k$/);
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
  // Treat '|' or '/' as colon separator before normalizing OCR lookalikes (O/o -> 0, I/l -> 1)
  const normalized = raw
    .trim()
    .replace(/[|/]/g, ":")
    .replace(/[Oo]/g, "0")
    .replace(/[Il]/g, "1");
  if (!normalized) return null;

  // HH:MM:SS format (e.g. "00:05:23" or "1:02:15")
  const hmsMatch = normalized.match(
    /(\d{1,2})\s*[:.;,\-]\s*(\d{1,2})\s*[:.;,\-]\s*(\d{1,2})/
  );
  if (hmsMatch) {
    const hours = Number.parseInt(hmsMatch[1], 10);
    const mins = Number.parseInt(hmsMatch[2], 10);
    const secs = Number.parseInt(hmsMatch[3], 10);
    if (
      hours >= 0 &&
      hours <= 3 &&
      mins >= 0 &&
      mins < 60 &&
      secs >= 0 &&
      secs < 60
    ) {
      return hours * 3600 + mins * 60 + secs;
    }
  }

  // MM:SS format with separator (colon, dot, semicolon, comma, dash, or whitespace)
  const msMatch = normalized.match(/(\d{1,3})\s*(?:[:.;,\-]|\s+)\s*(\d{1,2})/);
  if (msMatch) {
    const mins = Number.parseInt(msMatch[1], 10);
    const secs = Number.parseInt(msMatch[2], 10);
    if (secs >= 0 && secs < 60 && mins >= 0 && mins <= 180) {
      return mins * 60 + secs;
    }
  }

  // Compact digits without separator:
  // - 1-2 digits (e.g. "5", "05", "30"): seconds in the first minute (00:00..00:59)
  // - 3-4 digits (e.g. "230" -> 02:30, "0230" -> 02:30, "1157" -> 11:57)
  // - 5 digits (e.g. "11157" -> colon ':' between "11" and "57" misread as '1' -> 11:57)
  // - 6 digits (e.g. "000230" -> 00:02:30)
  const compact = normalized.replace(/[^0-9]/g, "");
  if (compact.length >= 1 && compact.length <= 2) {
    const secs = Number.parseInt(compact, 10);
    if (secs >= 0 && secs < 60) {
      return secs;
    }
  }
  if (compact.length >= 3 && compact.length <= 4) {
    const mins = Number.parseInt(compact.slice(0, -2), 10);
    const secs = Number.parseInt(compact.slice(-2), 10);
    if (secs >= 0 && secs < 60 && mins >= 0 && mins <= 99) {
      return mins * 60 + secs;
    }
  }
  if (compact.length === 5) {
    // In MLBB (2-digit MM : 2-digit SS), a 5-digit OCR read like "11157" or "02130"
    // occurs when the ':' separator is read as a digit ('1', '7', etc.).
    const mins = Number.parseInt(compact.slice(0, 2), 10);
    const secs = Number.parseInt(compact.slice(3, 5), 10);
    if (secs >= 0 && secs < 60 && mins >= 0 && mins <= 59) {
      return mins * 60 + secs;
    }
  }
  if (compact.length === 6) {
    const hours = Number.parseInt(compact.slice(0, 2), 10);
    const mins = Number.parseInt(compact.slice(2, 4), 10);
    const secs = Number.parseInt(compact.slice(4, 6), 10);
    if (
      hours >= 0 &&
      hours <= 3 &&
      mins >= 0 &&
      mins < 60 &&
      secs >= 0 &&
      secs < 60
    ) {
      return hours * 3600 + mins * 60 + secs;
    }
  }
  return null;
}

export interface ScoreSightApplyResult {
  nextScoreboard: ScoreboardState;
  changed: boolean;
  appliedFields: Record<string, string | number>;
}

export interface ScoreSightStabilityEntry {
  value: number;
  count: number;
}

export type ScoreSightStabilityTracker = Partial<
  Record<keyof ScoreSightFieldMap, ScoreSightStabilityEntry>
>;

export interface ApplyScoreSightOptions {
  /**
   * When true (e.g. manual Sync Now click or post-reset sync), bypasses the
   * anti-flicker guard so lower values or larger jumps from ScoreSight are
   * accepted directly without deadlocking.
   */
  force?: boolean;
  /**
   * Optional per-field consecutive-reading tracker. When ScoreSight outputs
   * the same non-zero value for `consensusFrames` (default 3) consecutive
   * polls/webhooks, it self-heals from earlier spikes or mid-game joins
   * without deadlocking or flickering.
   */
  tracker?: ScoreSightStabilityTracker;
  consensusFrames?: number;
}

/**
 * Strict anti-flicker OCR guard:
 * - Never sends a value lower than the current value (`nextVal < currentVal`).
 * - Never sends an unexpectedly large jump (`nextVal - currentVal > maxAllowedJump`),
 *   such as kills jumping from 3 -> 10 or gold spiking from 3k -> 10k in one frame.
 */
function isValidOcrUpdate(
  currentVal: number,
  nextVal: number,
  maxAllowedJump: number
): boolean {
  if (nextVal <= currentVal) return false;
  if (nextVal - currentVal > maxAllowedJump) return false;
  return true;
}

export function applyScoreSightFields(
  current: ScoreboardState,
  fields: Record<string, string>,
  mappingPatch?: Partial<ScoreSightFieldMap>,
  options?: ApplyScoreSightOptions
): ScoreSightApplyResult {
  const force = Boolean(options?.force);
  const tracker = options?.tracker;
  const consensusFrames = Math.max(2, options?.consensusFrames ?? 3);

  const map: ScoreSightFieldMap = {
    ...DEFAULT_SCORESIGHT_FIELD_MAP,
    ...(mappingPatch ?? {}),
  };

  const lookupField = (fieldKey: keyof ScoreSightFieldMap): string | undefined => {
    const primaryNorm = normalizeKey(map[fieldKey]);
    if (primaryNorm && fields[primaryNorm] !== undefined) {
      return fields[primaryNorm];
    }
    // Check common fallback aliases / typos (e.g. red_turrents -> redTurrets)
    for (const alias of FIELD_FALLBACK_ALIASES[fieldKey]) {
      if (fields[alias] !== undefined) {
        return fields[alias];
      }
    }
    return undefined;
  };

  const recordStreak = (
    fieldKey: keyof ScoreSightFieldMap,
    nextVal: number
  ): number => {
    if (!tracker) return 1;
    const prev = tracker[fieldKey];
    if (prev && prev.value === nextVal) {
      prev.count += 1;
      return prev.count;
    }
    tracker[fieldKey] = { value: nextVal, count: 1 };
    return 1;
  };

  const shouldAccept = (
    fieldKey: keyof ScoreSightFieldMap,
    currentVal: number,
    nextVal: number,
    maxAllowedJump: number,
    allowTimerTolerance = false
  ): boolean => {
    const streak = recordStreak(fieldKey, nextVal);
    if (force) return nextVal !== currentVal;
    if (nextVal === currentVal) return false;

    // Fast path: normal small forward progression applies immediately on frame 1
    if (isValidOcrUpdate(currentVal, nextVal, maxAllowedJump)) {
      return true;
    }

    // Timer monotonically advances each second, so a shifting timer won't have
    // 3 identical values; allow consensus when within +/-2s across frames or
    // lock-on when starting from 0.
    if (allowTimerTolerance && currentVal === 0 && nextVal > 0) {
      return true;
    }

    // Self-healing consensus path: if ScoreSight stably reports the exact same
    // non-zero value for `consensusFrames` consecutive updates, accept it so
    // an earlier OCR spike (e.g. 35 -> 33 kills, 28.4k -> 27.5k gold) or
    // mid-game start (0 -> 33 kills, 0 -> 7 turrets) automatically recovers.
    // Never auto-drop a non-zero stat down to 0 without explicit Reset/Sync.
    if (nextVal > 0 && streak >= consensusFrames) {
      return true;
    }

    return false;
  };

  let changed = false;
  const appliedFields: Record<string, string | number> = {};

  const nextBlue = { ...current.blue };
  const nextRed = { ...current.red };
  let nextTimer = current.timer;

  const blueKills = parseIntegerStat(lookupField("blueKills"), 250);
  if (blueKills !== null) {
    if (shouldAccept("blueKills", nextBlue.kills, blueKills, 3)) {
      nextBlue.kills = blueKills;
      appliedFields.blueKills = blueKills;
      changed = true;
    } else if (blueKills === nextBlue.kills) {
      appliedFields.blueKills = blueKills;
    }
  }

  const redKills = parseIntegerStat(lookupField("redKills"), 250);
  if (redKills !== null) {
    if (shouldAccept("redKills", nextRed.kills, redKills, 3)) {
      nextRed.kills = redKills;
      appliedFields.redKills = redKills;
      changed = true;
    } else if (redKills === nextRed.kills) {
      appliedFields.redKills = redKills;
    }
  }

  const blueGold = parseGoldStat(lookupField("blueGold"), nextBlue.gold);
  if (blueGold !== null) {
    const streak = recordStreak("blueGold", blueGold.gold);
    const acceptGold = force
      ? blueGold.gold !== nextBlue.gold ||
        blueGold.goldDisplay !== nextBlue.goldDisplay
      : isValidOcrUpdate(nextBlue.gold, blueGold.gold, 4000) ||
        (blueGold.gold !== nextBlue.gold &&
          blueGold.gold > 0 &&
          streak >= consensusFrames);
    if (acceptGold) {
      nextBlue.gold = blueGold.gold;
      nextBlue.goldDisplay = blueGold.goldDisplay;
      appliedFields.blueGold = blueGold.goldDisplay;
      changed = true;
    } else if (blueGold.gold === nextBlue.gold) {
      appliedFields.blueGold = blueGold.goldDisplay;
    }
  }

  const redGold = parseGoldStat(lookupField("redGold"), nextRed.gold);
  if (redGold !== null) {
    const streak = recordStreak("redGold", redGold.gold);
    const acceptGold = force
      ? redGold.gold !== nextRed.gold ||
        redGold.goldDisplay !== nextRed.goldDisplay
      : isValidOcrUpdate(nextRed.gold, redGold.gold, 4000) ||
        (redGold.gold !== nextRed.gold &&
          redGold.gold > 0 &&
          streak >= consensusFrames);
    if (acceptGold) {
      nextRed.gold = redGold.gold;
      nextRed.goldDisplay = redGold.goldDisplay;
      appliedFields.redGold = redGold.goldDisplay;
      changed = true;
    } else if (redGold.gold === nextRed.gold) {
      appliedFields.redGold = redGold.goldDisplay;
    }
  }

  const blueTurrets = parseIntegerStat(lookupField("blueTurrets"), 15);
  if (blueTurrets !== null) {
    if (shouldAccept("blueTurrets", nextBlue.turrets, blueTurrets, 1)) {
      nextBlue.turrets = blueTurrets;
      appliedFields.blueTurrets = blueTurrets;
      changed = true;
    } else if (blueTurrets === nextBlue.turrets) {
      appliedFields.blueTurrets = blueTurrets;
    }
  }

  const redTurrets = parseIntegerStat(lookupField("redTurrets"), 15);
  if (redTurrets !== null) {
    if (shouldAccept("redTurrets", nextRed.turrets, redTurrets, 1)) {
      nextRed.turrets = redTurrets;
      appliedFields.redTurrets = redTurrets;
      changed = true;
    } else if (redTurrets === nextRed.turrets) {
      appliedFields.redTurrets = redTurrets;
    }
  }

  const blueTurtles = parseIntegerStat(lookupField("blueTurtles"), 15);
  if (blueTurtles !== null) {
    if (shouldAccept("blueTurtles", nextBlue.turtles, blueTurtles, 1)) {
      nextBlue.turtles = blueTurtles;
      appliedFields.blueTurtles = blueTurtles;
      changed = true;
    } else if (blueTurtles === nextBlue.turtles) {
      appliedFields.blueTurtles = blueTurtles;
    }
  }

  const redTurtles = parseIntegerStat(lookupField("redTurtles"), 15);
  if (redTurtles !== null) {
    if (shouldAccept("redTurtles", nextRed.turtles, redTurtles, 1)) {
      nextRed.turtles = redTurtles;
      appliedFields.redTurtles = redTurtles;
      changed = true;
    } else if (redTurtles === nextRed.turtles) {
      appliedFields.redTurtles = redTurtles;
    }
  }

  const blueLords = parseIntegerStat(lookupField("blueLords"), 15);
  if (blueLords !== null) {
    if (shouldAccept("blueLords", nextBlue.lords, blueLords, 1)) {
      nextBlue.lords = blueLords;
      appliedFields.blueLords = blueLords;
      changed = true;
    } else if (blueLords === nextBlue.lords) {
      appliedFields.blueLords = blueLords;
    }
  }

  const redLords = parseIntegerStat(lookupField("redLords"), 15);
  if (redLords !== null) {
    if (shouldAccept("redLords", nextRed.lords, redLords, 1)) {
      nextRed.lords = redLords;
      appliedFields.redLords = redLords;
      changed = true;
    } else if (redLords === nextRed.lords) {
      appliedFields.redLords = redLords;
    }
  }

  const timerSeconds = parseTimerStat(lookupField("timer"));
  if (timerSeconds !== null) {
    const currentTimerSeconds =
      current.timer.running && typeof current.timer.updatedAt === "number"
        ? Math.max(
            0,
            Math.floor(current.timer.seconds) +
              Math.max(
                0,
                Math.floor((Date.now() - current.timer.updatedAt) / 1000)
              )
          )
        : Math.max(0, Math.floor(current.timer.seconds));

    const mins = Math.floor(timerSeconds / 60);
    const secs = timerSeconds % 60;
    const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

    // For a ticking timer, track consecutive 1-second progression (e.g. 715 -> 716 -> 717)
    // so if the overlay timer was way ahead/behind, 3 consecutive clean 1s steps self-heal too!
    let timerSequentialStreak = 1;
    if (tracker) {
      const prevT = tracker.timer;
      if (
        prevT &&
        timerSeconds >= prevT.value &&
        timerSeconds - prevT.value <= 3
      ) {
        prevT.value = timerSeconds;
        prevT.count += 1;
        timerSequentialStreak = prevT.count;
      } else {
        tracker.timer = { value: timerSeconds, count: 1 };
      }
    }

    const canAcceptTimer = force
      ? timerSeconds !== currentTimerSeconds || current.timer.running
      : currentTimerSeconds === 0
        ? timerSeconds > 0
        : isValidOcrUpdate(currentTimerSeconds, timerSeconds, 15) ||
          (timerSeconds > 0 &&
            timerSeconds !== currentTimerSeconds &&
            timerSequentialStreak >= consensusFrames);

    if (canAcceptTimer) {
      nextTimer = {
        seconds: timerSeconds,
        running: false,
        updatedAt: null,
      };
      appliedFields.timer = formatted;
      changed = true;
    } else if (timerSeconds === currentTimerSeconds) {
      appliedFields.timer = formatted;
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
