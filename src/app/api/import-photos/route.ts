import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { NextRequest, NextResponse } from "next/server";
import { getSectionState, setSectionState } from "@/lib/db";
import { broadcastStateUpdate } from "@/lib/eventBus";
import type {
  DraftState,
  ImportedPlayer,
  ImportedTeam,
  PostDraftState,
  PostGameState,
  RosterState,
  ScoreboardState,
  StateSection,
} from "@/types/tournament";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const MATCH_THRESHOLD = 0.65;

interface ExtractedPhotoItem {
  sourceLabel: string;
  rawFilename: string;
  folderSegments: string[];
  buffer: Buffer;
}

function normalizeAlnum(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function slugifyTeam(raw: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "unassigned";
}

function sanitizeImageFilename(rawName: string): string {
  const parsed = path.parse(rawName);
  const safeBase = parsed.name
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  const ext = parsed.ext.toLowerCase();
  return `${safeBase || "player"}${ext}`;
}

function isHiddenOrMacOsPath(zipPath: string): boolean {
  const segments = zipPath
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean);
  for (const seg of segments) {
    if (seg.toLowerCase() === "__macosx" || seg.startsWith(".")) {
      return true;
    }
  }
  return false;
}

function diceBigrams(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }

  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      intersection++;
      bigramsA.set(bg, count - 1);
    }
  }

  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

function levenshteinSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return 1 - prev[b.length] / maxLen;
}

/**
 * Computes a similarity score in [0, 1] between an image filename stem and
 * a player's IGN or full name across three levels:
 *  - Level 1 (1.00): exact case-insensitive trimmed match
 *  - Level 2 (0.95): alphanumeric-only normalized match
 *  - Level 3 (0.65..0.92): token / prefix / Dice bigram / Levenshtein similarity
 */
function scoreNameMatch(rawStem: string, candidate: string): number {
  const sTrim = rawStem.trim().toLowerCase();
  const cTrim = candidate.trim().toLowerCase();
  if (!sTrim || !cTrim) return 0;

  // Level 1: exact case-insensitive trimmed match
  if (sTrim === cTrim) return 1.0;

  const sAlnum = normalizeAlnum(rawStem);
  const cAlnum = normalizeAlnum(candidate);
  if (!sAlnum || !cAlnum) return 0;

  // Level 2: alphanumeric-only normalized match
  if (sAlnum === cAlnum) return 0.95;

  // Level 3: token, prefix, Dice bigram & Levenshtein similarity
  let best = 0;

  const sTokens = tokenize(rawStem);
  const cTokens = tokenize(candidate);

  // Exact token match (e.g., "bambino uno" matching "Bambino", or "John" matching "John Doe")
  if (cAlnum.length >= 3 && sTokens.includes(cAlnum)) {
    best = Math.max(best, 0.85);
  }
  if (sAlnum.length >= 3 && cTokens.includes(sAlnum)) {
    best = Math.max(best, 0.85);
  }

  // Prefix / containment match for sufficiently long strings
  const shorterLen = Math.min(sAlnum.length, cAlnum.length);
  const longerLen = Math.max(sAlnum.length, cAlnum.length);
  if (
    shorterLen >= 4 &&
    shorterLen / longerLen >= 0.5 &&
    (sAlnum.startsWith(cAlnum) || cAlnum.startsWith(sAlnum))
  ) {
    best = Math.max(best, 0.78);
  }

  // Dice bigram and Levenshtein similarity on full alphanumeric strings
  if (sAlnum.length >= 3 && cAlnum.length >= 3) {
    const dice = diceBigrams(sAlnum, cAlnum);
    const lev = levenshteinSimilarity(sAlnum, cAlnum);
    best = Math.max(best, Math.min(0.92, Math.max(dice, lev)));
  }

  // Fuzzy match of full candidate against any individual token in stem (for multi-word filenames)
  if (cAlnum.length >= 3 && sTokens.length > 1) {
    for (const tok of sTokens) {
      if (tok.length < 3) continue;
      const dice = diceBigrams(tok, cAlnum);
      const lev = levenshteinSimilarity(tok, cAlnum);
      const tokSim = Math.max(dice, lev);
      if (tokSim >= 0.75) {
        best = Math.max(best, Math.min(0.82, tokSim * 0.9));
      }
    }
  }

  return best;
}

function scorePlayerMatch(rawStem: string, player: ImportedPlayer): number {
  const ignScore = scoreNameMatch(rawStem, player.ign);
  const fullNameScore = scoreNameMatch(rawStem, player.fullName);
  // Slight tie-break preference for IGN over fullName
  if (ignScore >= fullNameScore) {
    return ignScore > 0 ? ignScore + 0.001 : 0;
  }
  return fullNameScore;
}

function matchTeamByFolder(
  folderSegments: string[],
  teams: ImportedTeam[]
): ImportedTeam | null {
  if (folderSegments.length === 0 || teams.length === 0) return null;

  // Check from deepest parent folder up to top-level folder
  for (let i = folderSegments.length - 1; i >= 0; i--) {
    const folder = folderSegments[i].trim();
    if (!folder) continue;

    const folderLower = folder.toLowerCase();
    const folderAlnum = normalizeAlnum(folder);

    // 1. Exact case-insensitive match on name or tag
    const exact = teams.find(
      (t) =>
        t.name.trim().toLowerCase() === folderLower ||
        t.tag.trim().toLowerCase() === folderLower
    );
    if (exact) return exact;

    // 2. Alphanumeric normalized match on name or tag
    if (folderAlnum.length >= 2) {
      const alnum = teams.find(
        (t) =>
          normalizeAlnum(t.name) === folderAlnum ||
          (t.tag && normalizeAlnum(t.tag) === folderAlnum)
      );
      if (alnum) return alnum;
    }

    // 3. High-confidence fuzzy match on team name
    let bestTeam: ImportedTeam | null = null;
    let bestScore = 0;
    for (const team of teams) {
      const score = scoreNameMatch(folder, team.name);
      if (score > bestScore) {
        bestScore = score;
        bestTeam = team;
      }
    }
    if (bestTeam && bestScore >= 0.75) {
      return bestTeam;
    }
  }

  return null;
}

function findBestPlayerInTeams(
  rawStem: string,
  candidateTeams: ImportedTeam[]
): { team: ImportedTeam; player: ImportedPlayer; score: number } | null {
  let best: { team: ImportedTeam; player: ImportedPlayer; score: number } | null =
    null;

  for (const team of candidateTeams) {
    for (const player of team.players) {
      const score = scorePlayerMatch(rawStem, player);
      if (score >= MATCH_THRESHOLD && (!best || score > best.score)) {
        best = { team, player, score };
      }
    }
  }

  return best;
}

function resolveUpdatedPhotoForSlot(
  slotName: string,
  team: ImportedTeam
): string | null {
  const trimmed = slotName.trim().toLowerCase();
  if (!trimmed) return null;
  const alnum = normalizeAlnum(slotName);

  for (const p of team.players) {
    if (!p.photo) continue;
    const ignLower = p.ign.trim().toLowerCase();
    const fullLower = p.fullName.trim().toLowerCase();
    if (ignLower === trimmed || fullLower === trimmed) {
      return p.photo;
    }
    if (
      alnum &&
      (normalizeAlnum(p.ign) === alnum || normalizeAlnum(p.fullName) === alnum)
    ) {
      return p.photo;
    }
  }
  return null;
}

function syncActiveMatchPhotos(
  roster: RosterState,
  matchedTeamIds: Set<string>
): StateSection[] {
  const blueTeam =
    roster.selectedBlueTeamId && matchedTeamIds.has(roster.selectedBlueTeamId)
      ? roster.teams.find((t) => t.id === roster.selectedBlueTeamId) ?? null
      : null;
  const redTeam =
    roster.selectedRedTeamId && matchedTeamIds.has(roster.selectedRedTeamId)
      ? roster.teams.find((t) => t.id === roster.selectedRedTeamId) ?? null
      : null;

  if (!blueTeam && !redTeam) {
    return [];
  }

  const updatedSections: StateSection[] = [];

  // 1. Draft
  {
    const prev = getSectionState("draft");
    let changed = false;
    const next: DraftState = {
      ...prev,
      bluePicks: prev.bluePicks.map((slot) => {
        if (!blueTeam) return slot;
        const photo = resolveUpdatedPhotoForSlot(slot.name, blueTeam);
        if (photo && photo !== slot.photo) {
          changed = true;
          return { ...slot, photo };
        }
        return slot;
      }),
      redPicks: prev.redPicks.map((slot) => {
        if (!redTeam) return slot;
        const photo = resolveUpdatedPhotoForSlot(slot.name, redTeam);
        if (photo && photo !== slot.photo) {
          changed = true;
          return { ...slot, photo };
        }
        return slot;
      }),
    };
    if (changed) {
      setSectionState("draft", next);
      broadcastStateUpdate("draft", next, "section_update");
      updatedSections.push("draft");
    }
  }

  // 2. Post-Draft
  {
    const prev = getSectionState("postdraft");
    let changed = false;
    const next: PostDraftState = {
      ...prev,
      bluePicks: prev.bluePicks.map((slot) => {
        if (!blueTeam) return slot;
        const photo = resolveUpdatedPhotoForSlot(slot.name, blueTeam);
        if (photo && photo !== slot.photo) {
          changed = true;
          return { ...slot, photo };
        }
        return slot;
      }),
      redPicks: prev.redPicks.map((slot) => {
        if (!redTeam) return slot;
        const photo = resolveUpdatedPhotoForSlot(slot.name, redTeam);
        if (photo && photo !== slot.photo) {
          changed = true;
          return { ...slot, photo };
        }
        return slot;
      }),
    };
    if (changed) {
      setSectionState("postdraft", next);
      broadcastStateUpdate("postdraft", next, "section_update");
      updatedSections.push("postdraft");
    }
  }

  // 3. Scoreboard
  {
    const prev = getSectionState("scoreboard");
    let changed = false;
    const next: ScoreboardState = {
      ...prev,
      blue: {
        ...prev.blue,
        players: prev.blue.players.map((slot) => {
          if (!blueTeam) return slot;
          const photo = resolveUpdatedPhotoForSlot(slot.name, blueTeam);
          if (photo && photo !== slot.photo) {
            changed = true;
            return { ...slot, photo };
          }
          return slot;
        }),
      },
      red: {
        ...prev.red,
        players: prev.red.players.map((slot) => {
          if (!redTeam) return slot;
          const photo = resolveUpdatedPhotoForSlot(slot.name, redTeam);
          if (photo && photo !== slot.photo) {
            changed = true;
            return { ...slot, photo };
          }
          return slot;
        }),
      },
    };
    if (changed) {
      setSectionState("scoreboard", next);
      broadcastStateUpdate("scoreboard", next, "section_update");
      updatedSections.push("scoreboard");
    }
  }

  // 4. Post-Game
  {
    const prev = getSectionState("postgame");
    let changed = false;
    const next: PostGameState = {
      ...prev,
      blueTeam: {
        ...prev.blueTeam,
        players: prev.blueTeam.players.map((slot) => {
          if (!blueTeam) return slot;
          const photo = resolveUpdatedPhotoForSlot(slot.name, blueTeam);
          if (photo && photo !== slot.photo) {
            changed = true;
            return { ...slot, photo };
          }
          return slot;
        }),
      },
      redTeam: {
        ...prev.redTeam,
        players: prev.redTeam.players.map((slot) => {
          if (!redTeam) return slot;
          const photo = resolveUpdatedPhotoForSlot(slot.name, redTeam);
          if (photo && photo !== slot.photo) {
            changed = true;
            return { ...slot, photo };
          }
          return slot;
        }),
      },
    };
    if (changed) {
      setSectionState("postgame", next);
      broadcastStateUpdate("postgame", next, "section_update");
      updatedSections.push("postgame");
    }
  }

  return updatedSections;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const rawTeamId = formData.get("teamId");
    const teamId =
      typeof rawTeamId === "string" && rawTeamId.trim() ? rawTeamId.trim() : null;

    const uploadedFiles: File[] = [];
    for (const entry of formData.getAll("files")) {
      if (entry instanceof File) uploadedFiles.push(entry);
    }
    for (const entry of formData.getAll("file")) {
      if (entry instanceof File) uploadedFiles.push(entry);
    }
    const relativePaths = formData
      .getAll("paths")
      .map((entry) => (typeof entry === "string" ? entry : ""));

    if (uploadedFiles.length === 0) {
      return NextResponse.json(
        {
          error:
            "No files uploaded. Provide a .zip archive or image files (.png, .jpg, .jpeg, .webp) in 'files' or 'file'.",
        },
        { status: 400 }
      );
    }

    const currentRoster = getSectionState("roster");
    const updatedRoster: RosterState = {
      ...currentRoster,
      teams: currentRoster.teams.map((t) => ({
        ...t,
        players: t.players.map((p) => ({ ...p })),
      })),
    };

    const explicitTeam = teamId
      ? updatedRoster.teams.find((t) => t.id === teamId) ?? null
      : null;

    if (teamId && !explicitTeam) {
      return NextResponse.json(
        { error: `Team not found: ${teamId}` },
        { status: 404 }
      );
    }

    // Collect all extracted/uploaded image items
    const items: ExtractedPhotoItem[] = [];

    for (let i = 0; i < uploadedFiles.length; i++) {
      const file = uploadedFiles[i];
      const relPath = (relativePaths[i] || file.name)
        .replace(/\\/g, "/")
        .replace(/^\/+/, "");
      const ext = path.posix.extname(relPath).toLowerCase();

      if (ext === ".zip") {
        const zipBuffer = Buffer.from(await file.arrayBuffer());
        const zip = await JSZip.loadAsync(zipBuffer);

        for (const [zipPath, entry] of Object.entries(zip.files)) {
          if (entry.dir) continue;
          if (isHiddenOrMacOsPath(zipPath)) continue;

          const normalizedPath = zipPath.replace(/\\/g, "/").replace(/^\/+/, "");
          const entryExt = path.posix.extname(normalizedPath).toLowerCase();
          if (!ALLOWED_IMAGE_EXTS.has(entryExt)) continue;

          const parts = normalizedPath.split("/").filter(Boolean);
          const rawFilename = parts[parts.length - 1];
          const folderSegments = parts.slice(0, -1);
          const buffer = await entry.async("nodebuffer");

          items.push({
            sourceLabel: normalizedPath,
            rawFilename,
            folderSegments,
            buffer,
          });
        }
      } else if (ALLOWED_IMAGE_EXTS.has(ext)) {
        if (isHiddenOrMacOsPath(relPath)) continue;
        const parts = relPath.split("/").filter(Boolean);
        const rawFilename = parts[parts.length - 1] || path.basename(file.name);
        const folderSegments = parts.slice(0, -1);
        const buffer = Buffer.from(await file.arrayBuffer());
        items.push({
          sourceLabel: relPath,
          rawFilename,
          folderSegments,
          buffer,
        });
      }
    }

    if (items.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid image files (.png, .jpg, .jpeg, .webp) found in the upload.",
        },
        { status: 400 }
      );
    }

    const basePlayersDir = path.join(process.cwd(), "public", "uploads", "players");
    const usedFilesPerSlug = new Map<string, Set<string>>();

    let uploadedCount = 0;
    let matchedCount = 0;
    const unmatchedFiles: string[] = [];
    const matchedTeamIds = new Set<string>();
    const matchedTeamNames = new Set<string>();

    for (const item of items) {
      const rawStem = path.parse(item.rawFilename).name;

      // Determine candidate team(s)
      let targetTeam: ImportedTeam | null = explicitTeam;
      if (!targetTeam && item.folderSegments.length > 0) {
        targetTeam = matchTeamByFolder(item.folderSegments, updatedRoster.teams);
      }

      const candidateTeams = targetTeam ? [targetTeam] : updatedRoster.teams;
      const match = findBestPlayerInTeams(rawStem, candidateTeams);

      // Determine folder slug for saving the photo
      const teamSlugSource =
        match?.team.name ??
        targetTeam?.name ??
        item.folderSegments[item.folderSegments.length - 1] ??
        "unassigned";
      const teamSlug = slugifyTeam(teamSlugSource);

      const targetDir = path.join(basePlayersDir, teamSlug);
      await fs.mkdir(targetDir, { recursive: true });

      const usedSet = usedFilesPerSlug.get(teamSlug) ?? new Set<string>();
      usedFilesPerSlug.set(teamSlug, usedSet);

      const sanitizedBase = sanitizeImageFilename(item.rawFilename);
      let finalFilename = sanitizedBase;
      if (usedSet.has(finalFilename.toLowerCase())) {
        const parsed = path.parse(sanitizedBase);
        let n = 2;
        while (usedSet.has(`${parsed.name}_${n}${parsed.ext}`.toLowerCase())) {
          n++;
        }
        finalFilename = `${parsed.name}_${n}${parsed.ext}`;
      }
      usedSet.add(finalFilename.toLowerCase());

      await fs.writeFile(path.join(targetDir, finalFilename), item.buffer);
      const publicUrl = `/api/media/uploads/players/${encodeURIComponent(teamSlug)}/${encodeURIComponent(finalFilename)}`;
      uploadedCount++;

      if (match) {
        match.player.photo = publicUrl;
        matchedCount++;
        matchedTeamIds.add(match.team.id);
        matchedTeamNames.add(match.team.name);
      } else {
        unmatchedFiles.push(item.sourceLabel);
      }
    }

    // Persist updated roster and broadcast SSE
    setSectionState("roster", updatedRoster);
    broadcastStateUpdate("roster", updatedRoster, "section_update");

    // If any matched team is currently active on Blue or Red, update live sections immediately
    syncActiveMatchPhotos(updatedRoster, matchedTeamIds);

    return NextResponse.json({
      ok: true,
      roster: updatedRoster,
      stats: {
        uploadedCount,
        matchedCount,
        unmatchedFiles,
        matchedTeams: Array.from(matchedTeamNames),
      },
    });
  } catch (error) {
    console.error("[POST /api/import-photos] Error:", error);
    return NextResponse.json(
      { error: "Failed to import player photos" },
      { status: 500 }
    );
  }
}
