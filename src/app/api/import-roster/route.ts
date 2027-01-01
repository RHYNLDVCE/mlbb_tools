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

function normalizeLogoStem(raw: string): string {
  const base = path.posix.basename(raw.replace(/\\/g, "/"));
  const stem = path.posix.parse(base).name;
  return stem
    .toLowerCase()
    .replace(/[\s_-]*logo$/i, "")
    .replace(/[^a-z0-9]/g, "");
}

function parseTeamsFromCsv(
  csvText: string,
  logoLookup: Map<string, string>,
  logoStemLookup: Map<string, string>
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

      // Resolve logo URL from extracted zip/folder map:
      // 1. Exact path or filename from CSV "Logo File" column
      // 2. Same filename stem with different extension (e.g. .jpg -> .png)
      // 3. Fallback match by team name, tag, or tracking code (even if CSV Logo File is blank/outdated)
      let logoUrl = DEFAULT_TEAM_LOGO;
      if (logoFile) {
        const normalizedPath = normalizeZipPath(logoFile);
        const baseName = path.posix.basename(normalizedPath);
        const stemKey = normalizeLogoStem(baseName);
        const matched =
          logoLookup.get(normalizedPath) ??
          logoLookup.get(baseName) ??
          (stemKey ? logoStemLookup.get(stemKey) : undefined);
        if (matched) {
          logoUrl = matched;
        }
      }

      if (!logoUrl) {
        const derivedTag = teamTag || deriveTeamTag(effectiveTeamName);
        const candidateKeys = [
          effectiveTeamName,
          derivedTag,
          trackingCode,
        ]
          .map((v) =>
            v
              .toLowerCase()
              .replace(/[\s_-]*logo$/i, "")
              .replace(/[^a-z0-9]/g, "")
          )
          .filter((k) => k.length >= 2);

        for (const key of candidateKeys) {
          const matched = logoStemLookup.get(key);
          if (matched) {
            logoUrl = matched;
            break;
          }
        }
      }

      if (
        !logoUrl &&
        logoFile &&
        (logoFile.startsWith("/") ||
          logoFile.startsWith("http://") ||
          logoFile.startsWith("https://"))
      ) {
        logoUrl = logoFile;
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
    const singleFile = formData.get("file");
    const folderFiles = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File);
    const folderPaths = formData
      .getAll("paths")
      .map((entry) => (typeof entry === "string" ? entry : ""));
    const rawFolderName = formData.get("folderName");
    const folderName =
      typeof rawFolderName === "string" && rawFolderName.trim()
        ? rawFolderName.trim()
        : "";

    const logoLookup = new Map<string, string>();
    const logoStemLookup = new Map<string, string>();
    let csvText = "";
    let logosCount = 0;
    let sourceFilename = "";

    const uploadsDir = path.join(process.cwd(), "public", "uploads", "teams");
    const usedFilenames = new Set<string>();

    const saveLogoFile = async (relPath: string, imgBuffer: Buffer) => {
      await fs.mkdir(uploadsDir, { recursive: true });
      const normalized = normalizeZipPath(relPath);
      const rawBase = path.posix.basename(normalized);
      const baseSanitized = sanitizeLogoFilename(rawBase);

      let finalFilename = baseSanitized;
      if (usedFilenames.has(finalFilename.toLowerCase())) {
        const parsed = path.parse(baseSanitized);
        let n = 2;
        while (
          usedFilenames.has(`${parsed.name}_${n}${parsed.ext}`.toLowerCase())
        ) {
          n++;
        }
        finalFilename = `${parsed.name}_${n}${parsed.ext}`;
      }
      usedFilenames.add(finalFilename.toLowerCase());

      await fs.writeFile(path.join(uploadsDir, finalFilename), imgBuffer);

      const publicUrl = `/api/media/uploads/teams/${encodeURIComponent(finalFilename)}`;
      logoLookup.set(normalized, publicUrl);

      // Also index without the top-level folder segment (e.g. "export/logos/a.png" -> "logos/a.png")
      const slashIdx = normalized.indexOf("/");
      if (slashIdx > 0) {
        const withoutTop = normalized.slice(slashIdx + 1);
        if (withoutTop && !logoLookup.has(withoutTop)) {
          logoLookup.set(withoutTop, publicUrl);
        }
      }

      const lowerBase = path.posix.basename(normalized);
      if (!logoLookup.has(lowerBase)) {
        logoLookup.set(lowerBase, publicUrl);
      }

      const stemKey = normalizeLogoStem(lowerBase);
      if (stemKey && !logoStemLookup.has(stemKey)) {
        logoStemLookup.set(stemKey, publicUrl);
      }
      logosCount++;
    };

    if (folderFiles.length > 0) {
      // Folder upload mode (multiple files with relative paths)
      let preferredCsvFile: File | null = null;
      let fallbackCsvFile: File | null = null;
      const imageItems: { relPath: string; file: File }[] = [];

      for (let i = 0; i < folderFiles.length; i++) {
        const f = folderFiles[i];
        const relRaw = folderPaths[i] || f.name;
        const normalized = normalizeZipPath(relRaw);
        const baseName = path.posix.basename(normalized);

        if (normalized.startsWith("__macosx/") || baseName.startsWith("._") || baseName.startsWith(".")) {
          continue;
        }

        const entryExt = path.posix.extname(normalized);
        if (entryExt === ".csv") {
          if (baseName === "mlbb-teams-roster.csv") {
            preferredCsvFile = f;
          } else if (!fallbackCsvFile) {
            fallbackCsvFile = f;
          }
        } else if (IMAGE_EXTS.has(entryExt)) {
          imageItems.push({ relPath: normalized, file: f });
        }
      }

      const csvFile = preferredCsvFile ?? fallbackCsvFile;
      if (!csvFile) {
        return NextResponse.json(
          { error: "No CSV roster file found inside the selected folder." },
          { status: 400 }
        );
      }

      for (const { relPath, file: imgFile } of imageItems) {
        const imgBuffer = Buffer.from(await imgFile.arrayBuffer());
        await saveLogoFile(relPath, imgBuffer);
      }

      csvText = Buffer.from(await csvFile.arrayBuffer()).toString("utf-8");
      sourceFilename = folderName || csvFile.name;
    } else if (singleFile instanceof File) {
      const ext = path.extname(singleFile.name).toLowerCase();
      if (ext !== ".zip" && ext !== ".csv") {
        return NextResponse.json(
          { error: `Unsupported file type "${ext}". Upload a .zip, .csv, or folder.` },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await singleFile.arrayBuffer());
      sourceFilename = singleFile.name;

      if (ext === ".zip") {
        const zip = await JSZip.loadAsync(buffer);

        let preferredCsvEntry: JSZip.JSZipObject | null = null;
        let fallbackCsvEntry: JSZip.JSZipObject | null = null;
        const imageEntries: { zipPath: string; entry: JSZip.JSZipObject }[] = [];

        for (const [zipPath, entry] of Object.entries(zip.files)) {
          if (entry.dir) continue;
          const normalized = normalizeZipPath(zipPath);
          if (
            normalized.startsWith("__macosx/") ||
            path.posix.basename(normalized).startsWith("._")
          ) {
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

        for (const { zipPath, entry } of imageEntries) {
          const imgBuffer = await entry.async("nodebuffer");
          await saveLogoFile(zipPath, imgBuffer);
        }

        csvText = await csvEntry.async("string");
      } else {
        csvText = buffer.toString("utf-8");
      }
    } else {
      return NextResponse.json(
        {
          error:
            "No file or folder uploaded. Provide a .zip/.csv file in 'file' or folder files in 'files'.",
        },
        { status: 400 }
      );
    }

    const teams = parseTeamsFromCsv(csvText, logoLookup, logoStemLookup);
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
      sourceFilename,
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
