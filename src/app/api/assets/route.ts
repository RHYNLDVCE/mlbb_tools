import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import herolistRaw from "@/data/herolist.json";
import itemsRaw from "@/data/items.json";
import flagsRaw from "@/data/flags.json";
import type { AssetsManifest, HighlightClip } from "@/types/tournament";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BATTLE_SPELLS = [
  "Aegis",
  "Arrival",
  "Execute",
  "Flameshot",
  "Flicker",
  "Inspire",
  "Petrify",
  "Purify",
  "Retribution",
  "Bloody_Retributio",
  "Flame Retribution",
  "Ice Retribution",
  "Revitalize",
  "Sprint",
  "Vengeance",
];

const EMBLEMS = [
  "Basic Common",
  "Tank",
  "Assassin",
  "Mage",
  "Fighter",
  "Support",
  "Marksman",
];

const LANES = [
  { name: "exp", img: "/assets/lane/exp.png" },
  { name: "junggle", img: "/assets/lane/junggle.png" },
  { name: "mid", img: "/assets/lane/mid.png" },
  { name: "gold", img: "/assets/lane/gold.png" },
  { name: "roam", img: "/assets/lane/roam.png" },
  { name: "none", img: "/assets/lane/None.png" },
];

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".m4v"]);

function normalizeAssetPath(rawPath: string): string {
  return rawPath
    .replace(/^\/Assets\/Voicelines\//i, "/assets/VoiceLines/")
    .replace(/^\/Assets\//i, "/assets/");
}

function scanPlayerPhotosDir(
  baseDir: string,
  urlPrefix: string,
  defaultTeamLabel: string,
  results: { team: string; name: string; img: string }[],
  relParts: string[] = []
): void {
  const currentDir = path.join(baseDir, ...relParts);
  if (!fs.existsSync(currentDir)) return;

  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "__MACOSX") continue;

    if (entry.isDirectory()) {
      scanPlayerPhotosDir(baseDir, urlPrefix, defaultTeamLabel, results, [
        ...relParts,
        entry.name,
      ]);
    } else if (
      entry.isFile() &&
      IMAGE_EXTS.has(path.extname(entry.name).toLowerCase())
    ) {
      const encodedPath = [...relParts, entry.name]
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      results.push({
        team: relParts.length > 0 ? relParts.join(" / ") : defaultTeamLabel,
        name: path.parse(entry.name).name,
        img: `${urlPrefix}/${encodedPath}`,
      });
    }
  }
}

function scanPlayerPhotos(): { team: string; name: string; img: string }[] {
  const results: { team: string; name: string; img: string }[] = [];

  scanPlayerPhotosDir(
    path.join(process.cwd(), "public", "assets", "player"),
    "/assets/player",
    "Default",
    results
  );

  scanPlayerPhotosDir(
    path.join(process.cwd(), "public", "uploads", "players"),
    "/api/media/uploads/players",
    "Uploaded",
    results
  );

  return results;
}

function scanUploads(): {
  uploads: { filename: string; url: string; type: "image" | "video" }[];
  uploadedHighlights: HighlightClip[];
} {
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  const uploads: { filename: string; url: string; type: "image" | "video" }[] = [];
  const uploadedHighlights: HighlightClip[] = [];

  if (!fs.existsSync(uploadsDir)) {
    return { uploads, uploadedHighlights };
  }

  const files = fs.readdirSync(uploadsDir, { withFileTypes: true });
  for (const f of files) {
    if (!f.isFile()) continue;
    const ext = path.extname(f.name).toLowerCase();
    const url = `/api/media/uploads/${encodeURIComponent(f.name)}`;
    if (IMAGE_EXTS.has(ext)) {
      uploads.push({ filename: f.name, url, type: "image" });
    } else if (VIDEO_EXTS.has(ext)) {
      const stat = fs.statSync(path.join(uploadsDir, f.name));
      uploads.push({ filename: f.name, url, type: "video" });
      uploadedHighlights.push({
        id: `upload-${f.name}`,
        source: "upload",
        filename: f.name,
        name: path.parse(f.name).name,
        url,
        size: stat.size,
      });
    }
  }

  return { uploads, uploadedHighlights };
}

function scanHighlightFolder(): HighlightClip[] {
  const dir = path.join(process.cwd(), "public", "assets", "highlights");
  if (!fs.existsSync(dir)) return [];

  const clips: HighlightClip[] = [];
  const files = fs.readdirSync(dir, { withFileTypes: true });
  for (const f of files) {
    if (!f.isFile()) continue;
    const ext = path.extname(f.name).toLowerCase();
    if (!VIDEO_EXTS.has(ext)) continue;
    const stat = fs.statSync(path.join(dir, f.name));
    clips.push({
      id: `folder-${f.name}`,
      source: "folder",
      filename: f.name,
      name: path.parse(f.name).name,
      url: `/api/media/highlights/${encodeURIComponent(f.name)}`,
      size: stat.size,
    });
  }
  return clips;
}

export async function GET() {
  try {
    const heroes = (
      herolistRaw as { name: string; img: string; voice: string }[]
    ).map((h) => ({
      name: h.name,
      img: normalizeAssetPath(h.img),
      voice: normalizeAssetPath(h.voice),
    }));

    const spells = BATTLE_SPELLS.map((name) => ({
      name,
      img: `/assets/Itemandspell/${encodeURIComponent(name)}.png`,
    }));

    const items = (itemsRaw as string[]).map((name) => ({
      name,
      img: `/assets/Itemandspell/${encodeURIComponent(name)}.png`,
    }));

    const flags = (flagsRaw as string[]).map((filename) => ({
      name: path.parse(filename).name,
      img: `/assets/nationalflag/${encodeURIComponent(filename)}`,
    }));

    const players = scanPlayerPhotos();
    const { uploads, uploadedHighlights } = scanUploads();
    const highlights = [...scanHighlightFolder(), ...uploadedHighlights];

    const manifest: AssetsManifest = {
      heroes,
      spells,
      items,
      emblems: EMBLEMS,
      lanes: LANES,
      flags,
      players,
      uploads,
      highlights,
    };

    return NextResponse.json(manifest);
  } catch (error) {
    console.error("[GET /api/assets] Error:", error);
    return NextResponse.json(
      { error: "Failed to load assets manifest" },
      { status: 500 }
    );
  }
}
