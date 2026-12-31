import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { NextRequest, NextResponse } from "next/server";
import { getSectionState, setSectionState } from "@/lib/db";
import { broadcastStateUpdate } from "@/lib/eventBus";
import type {
  ImportedPlayer,
  ImportedTeam,
  LaneRole,
  RosterState,
} from "@/types/tournament";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"]);
const DEFAULT_TEAM_LOGO = "";

const LANE_ORDER: Record<LaneRole, number> = {
  exp: 0,
  junggle: 1,
  mid: 2,
  gold: 3,
  roam: 4,
  none: 5,
};

function sanitizeLogoFilename(rawName: string): string {
  const parsed = path.parse(rawName);
  const safeBase = parsed.name
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  const ext = parsed.ext.toLowerCase();
  return `${safeBase || "team_logo"}${ext}`;
}

function normalizeZipPath(p: string): string {
  return p
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .trim()
    .toLowerCase();
}

function slugifyId(raw: string, fallback: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || fallback;
}

function deriveTeamTag(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0] ?? "")
      .join("")
      .toUpperCase()
      .slice(0, 4);
  }
  return name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) || "TEAM";
}

function mapRoleToLane(roleRaw: string): LaneRole {
  const normalized = roleRaw.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (!normalized) return "none";

  if (normalized === "exp" || normalized === "explane" || normalized === "explaner") {
    return "exp";
  }
  if (
    normalized === "jungle" ||
    normalized === "jungler" ||
    normalized === "junggle" ||
    normalized === "jg" ||
    normalized === "core"
  ) {
    return "junggle";
  }
  if (normalized === "mid" || normalized === "midlane" || normalized === "midlaner") {
    return "mid";
  }
  if (normalized === "gold" || normalized === "goldlane" || normalized === "goldlaner") {
    return "gold";
  }
  if (
    normalized === "roam" ||
    normalized === "roamer" ||
    normalized === "tank" ||
    normalized === "support"
  ) {
    return "roam";
  }
  return "none";
}

function parsePlayerType(raw: string): "Main" | "Sub" {
  const normalized = raw.trim().toLowerCase();
  if (
    normalized.startsWith("sub") ||
    normalized === "reserve" ||
    normalized === "bench"
  ) {
    return "Sub";
  }
  return "Main";
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, quoted fields with
 * embedded commas/newlines, escaped double-quotes (""), and CRLF/LF/CR endings.
 */
function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) {
      rows.push(row);
    }
  }

  return rows;
}

function parseTeamsFromCsv(
  csvText: string,
  logoLookup: Map<string, string>
): ImportedTeam[] {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return [];
  }

  const headerRow = rows[0];
  const colIndex = new Map<string, number>();
  headerRow.forEach((col, idx) => {
    colIndex.set(col.trim().toLowerCase(), idx);
  });

  const getCell = (row: string[], ...headerNames: string[]): string => {
    for (const name of headerNames) {
      const idx = colIndex.get(name.toLowerCase());
      if (idx !== undefined && idx < row.length) {
        return row[idx].trim();
      }
    }
    return "";
  };

  interface TeamAccumulator {
    team: ImportedTeam;
    indexedPlayers: { player: ImportedPlayer; order: number }[];
  }

  const teamMap = new Map<string, TeamAccumulator>();
  const usedTeamIds = new Set<string>();

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const trackingCode = getCell(row, "Tracking Code");
    const status = getCell(row, "Status") || "pending";
    const teamName = getCell(row, "Team Name");
    const teamTag = getCell(row, "Team Tag");
    const captainName = getCell(row, "Captain Name");
    const playerTypeRaw = getCell(row, "Player Type");
    const roleRaw = getCell(row, "Role");
    const fullName = getCell(row, "Player Full Name", "Full Name");
    const ign = getCell(row, "IGN", "In-Game Name");
    const userId = getCell(row, "MLBB User ID");
    const serverId = getCell(row, "MLBB Server ID");
    const combinedId = getCell(row, "MLBB ID (Server)", "MLBB ID");
    const rank = getCell(row, "Rank");
    const logoFile = getCell(row, "Logo File", "Logo");

    if (!teamName && !ign && !fullName) {
      continue;
    }

    const effectiveTeamName = teamName || trackingCode || `Team ${teamMap.size + 1}`;
    const groupKey = trackingCode
      ? `code:${trackingCode.toLowerCase()}`
      : `name:${effectiveTeamName.toLowerCase()}`;

    let acc = teamMap.get(groupKey);
    if (!acc) {
      let baseId = `team-${slugifyId(trackingCode || effectiveTeamName, `t${teamMap.size + 1}`)}`;
      let candidateId = baseId;
      let suffix = 2;
      while (usedTeamIds.has(candidateId)) {
        candidateId = `${baseId}-${suffix++}`;
      }
      usedTeamIds.add(candidateId);

      // Resolve logo URL from extracted zip map
      let logoUrl = DEFAULT_TEAM_LOGO;
      if (logoFile) {
        const normalizedPath = normalizeZipPath(logoFile);
        const baseName = path.posix.basename(normalizedPath);
        const matched = logoLookup.get(normalizedPath) ?? logoLookup.get(baseName);
        if (matched) {
          logoUrl = matched;
        } else if (
          logoFile.startsWith("/") ||
          logoFile.startsWith("http://") ||
          logoFile.startsWith("https://")
        ) {
          logoUrl = logoFile;
        }
      }

      acc = {
        team: {
          id: candidateId,
          trackingCode,
          status,
          name: effectiveTeamName,
          tag: teamTag || deriveTeamTag(effectiveTeamName),
          captainName,
          logoUrl,
          players: [],
        },
        indexedPlayers: [],
      };
      teamMap.set(groupKey, acc);
    }

    if (ign || fullName) {
      const mlbbId =
        combinedId ||
        (userId && serverId ? `${userId} (${serverId})` : userId || serverId);

      const playerOrder = acc.indexedPlayers.length;
      const player: ImportedPlayer = {
        id: `${acc.team.id}-p${playerOrder + 1}`,
        ign: ign || fullName,
        fullName: fullName || ign,
        role: roleRaw || "Flex",
        lane: mapRoleToLane(roleRaw),
        playerType: parsePlayerType(playerTypeRaw),
        rank,
        mlbbId,
      };
      acc.indexedPlayers.push({ player, order: playerOrder });
    }
  }

  const teams: ImportedTeam[] = [];
  for (const { team, indexedPlayers } of teamMap.values()) {
    indexedPlayers.sort((a, b) => {
      if (a.player.playerType !== b.player.playerType) {
        return a.player.playerType === "Main" ? -1 : 1;
      }
      const laneDiff = LANE_ORDER[a.player.lane] - LANE_ORDER[b.player.lane];
      if (laneDiff !== 0) {
        return laneDiff;
      }
      return a.order - b.order;
    });

    team.players = indexedPlayers.map((entry) => entry.player);
    teams.push(team);
  }

  return teams;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No file uploaded. Provide a .zip or .csv file in the 'file' field." },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase();
    if (ext !== ".zip" && ext !== ".csv") {
      return NextResponse.json(
        { error: `Unsupported file type "${ext}". Upload a .zip or .csv file.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const logoLookup = new Map<string, string>();
    let csvText = "";
    let logosCount = 0;

    if (ext === ".zip") {
      const zip = await JSZip.loadAsync(buffer);
      const uploadsDir = path.join(process.cwd(), "public", "uploads", "teams");
      const usedFilenames = new Set<string>();

      let preferredCsvEntry: JSZip.JSZipObject | null = null;
      let fallbackCsvEntry: JSZip.JSZipObject | null = null;
      const imageEntries: { zipPath: string; entry: JSZip.JSZipObject }[] = [];

      for (const [zipPath, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        const normalized = normalizeZipPath(zipPath);
        if (normalized.startsWith("__macosx/") || path.posix.basename(normalized).startsWith("._")) {
          continue;
        }

        const entryExt = path.posix.extname(normalized);
        if (entryExt === ".csv") {
          const baseName = path.posix.basename(normalized);
          if (baseName === "mlbb-teams-roster.csv") {
            preferredCsvEntry = entry;
          } else if (!fallbackCsvEntry) {
            fallbackCsvEntry = entry;
          }
        } else if (IMAGE_EXTS.has(entryExt)) {
          imageEntries.push({ zipPath, entry });
        }
      }

      const csvEntry = preferredCsvEntry ?? fallbackCsvEntry;
      if (!csvEntry) {
        return NextResponse.json(
          { error: "No CSV roster file found inside the ZIP archive." },
          { status: 400 }
        );
      }

      if (imageEntries.length > 0) {
        await fs.mkdir(uploadsDir, { recursive: true });
      }

      for (const { zipPath, entry } of imageEntries) {
        const normalized = normalizeZipPath(zipPath);
        const rawBase = path.posix.basename(zipPath);
        const baseSanitized = sanitizeLogoFilename(rawBase);

        let finalFilename = baseSanitized;
        if (usedFilenames.has(finalFilename.toLowerCase())) {
          const parsed = path.parse(baseSanitized);
          let n = 2;
          while (usedFilenames.has(`${parsed.name}_${n}${parsed.ext}`.toLowerCase())) {
            n++;
          }
          finalFilename = `${parsed.name}_${n}${parsed.ext}`;
        }
        usedFilenames.add(finalFilename.toLowerCase());

        const imgBuffer = await entry.async("nodebuffer");
        await fs.writeFile(path.join(uploadsDir, finalFilename), imgBuffer);

        const publicUrl = `/uploads/teams/${finalFilename}`;
        logoLookup.set(normalized, publicUrl);
        const lowerBase = path.posix.basename(normalized);
        if (!logoLookup.has(lowerBase)) {
          logoLookup.set(lowerBase, publicUrl);
        }
        logosCount++;
      }

      csvText = await csvEntry.async("string");
    } else {
      csvText = buffer.toString("utf-8");
    }

    const teams = parseTeamsFromCsv(csvText, logoLookup);
    const playersCount = teams.reduce((sum, t) => sum + t.players.length, 0);

    const currentRoster = getSectionState("roster");
    const teamIds = new Set(teams.map((t) => t.id));

    const roster: RosterState = {
      teams,
      selectedBlueTeamId:
        currentRoster.selectedBlueTeamId && teamIds.has(currentRoster.selectedBlueTeamId)
          ? currentRoster.selectedBlueTeamId
          : null,
      selectedRedTeamId:
        currentRoster.selectedRedTeamId && teamIds.has(currentRoster.selectedRedTeamId)
          ? currentRoster.selectedRedTeamId
          : null,
      nameDisplay: currentRoster.nameDisplay ?? "ign",
      importedAt: Date.now(),
      sourceFilename: file.name,
    };

    setSectionState("roster", roster);
    broadcastStateUpdate("roster", roster, "section_update");

    return NextResponse.json({
      ok: true,
      roster,
      stats: {
        teamsCount: teams.length,
        playersCount,
        logosCount,
      },
    });
  } catch (error) {
    console.error("[POST /api/import-roster] Error:", error);
    return NextResponse.json(
      { error: "Failed to import roster archive" },
      { status: 500 }
    );
  }
}
