import { getServerNow } from "@/hooks/useRealtimeState";
import type { PhaseType } from "@/types/tournament";

export interface PhaseMeta {
  phase: PhaseType;
  label: string;
  shortLabel: string;
  overlayPath: string;
  description: string;
  resolution: string;
  accentClass: string;
}

export const PHASE_META_LIST: readonly PhaseMeta[] = [
  {
    phase: "schedule",
    label: "Schedule Match",
    shortLabel: "Schedule",
    overlayPath: "/overlay/schedule",
    description: "Daily match lineup cards with horizontal/vertical layout and auto-rotation.",
    resolution: "1920×1080",
    accentClass: "text-sky-300 border-sky-400/30 bg-sky-400/10",
  },
  {
    phase: "upcoming",
    label: "Upcoming Match",
    shortLabel: "Upcoming",
    overlayPath: "/overlay/upcoming",
    description: "Pre-match versus screen with team logos, series format, and countdown timer.",
    resolution: "1920×1080",
    accentClass: "text-indigo-300 border-indigo-400/30 bg-indigo-400/10",
  },
  {
    phase: "draft",
    label: "Drafting (10-Ban)",
    shortLabel: "Draft 10-Ban",
    overlayPath: "/overlay/draft",
    description: "18-phase MLBB 10-ban draft bar with hero pickers, timer, and voice lines.",
    resolution: "1920×1080",
    accentClass: "text-blue-300 border-blue-400/30 bg-blue-400/10",
  },
  {
    phase: "postdraft",
    label: "Post Drafting",
    shortLabel: "Post-Draft",
    overlayPath: "/overlay/postdraft",
    description: "10-player hero & cutout showcase strip with lane icons and team badges.",
    resolution: "1920×1080",
    accentClass: "text-cyan-300 border-cyan-400/30 bg-cyan-400/10",
  },
  {
    phase: "scoreboard",
    label: "Scoreboard",
    shortLabel: "Scoreboard",
    overlayPath: "/overlay/scoreboard",
    description: "In-game top HUD with kills, gold, objectives, timer, and left-side banner.",
    resolution: "1920×1080",
    accentClass: "text-emerald-300 border-emerald-400/30 bg-emerald-400/10",
  },
  {
    phase: "postgame",
    label: "Postgame",
    shortLabel: "Postgame",
    overlayPath: "/overlay/postgame",
    description: "Full 10-player match summary, team stats, item builds, and 1-click MVP push.",
    resolution: "1920×1080",
    accentClass: "text-slate-200 border-slate-400/30 bg-slate-400/10",
  },
  {
    phase: "mvp",
    label: "MVP Showcase",
    shortLabel: "MVP",
    overlayPath: "/overlay/mvp",
    description: "Cyber HUD spotlight for the Match MVP with cutout photo, KDA, and build.",
    resolution: "1920×1080",
    accentClass: "text-amber-300 border-amber-400/30 bg-amber-400/10",
  },
  {
    phase: "highlight",
    label: "Highlight",
    shortLabel: "Highlight",
    overlayPath: "/overlay/highlight",
    description: "Full-screen MP4/WebM replay player with queue, slow-mo speed, and spotlight.",
    resolution: "1920×1080",
    accentClass: "text-rose-300 border-rose-400/30 bg-rose-400/10",
  },
] as const;

export const PHASE_META_MAP: Record<PhaseType, PhaseMeta> = PHASE_META_LIST.reduce(
  (acc, item) => {
    acc[item.phase] = item;
    return acc;
  },
  {} as Record<PhaseType, PhaseMeta>
);

export function formatSecondsMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatGoldShort(gold: number): string {
  if (!Number.isFinite(gold) || gold <= 0) return "0";
  if (gold >= 10000) {
    return `${(gold / 1000).toFixed(1)}k`;
  }
  return String(Math.round(gold));
}

export async function uploadAssetFile(
  file: File,
  category: string = "general"
): Promise<{ url: string; filename: string; size: number }> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", category);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Upload failed" }));
    throw new Error(err.error || `Upload failed (${res.status})`);
  }

  return (await res.json()) as { url: string; filename: string; size: number };
}

export function computeLiveTimerSeconds(timer: {
  seconds: number;
  running: boolean;
  updatedAt: number | null;
}, direction: "up" | "down"): number {
  if (!timer.running || !timer.updatedAt) {
    return Math.max(0, Math.floor(timer.seconds));
  }
  const elapsed = Math.max(
    0,
    Math.floor((getServerNow() - timer.updatedAt) / 1000)
  );
  if (direction === "up") {
    return Math.max(0, Math.floor(timer.seconds) + elapsed);
  }
  return Math.max(0, Math.floor(timer.seconds) - elapsed);
}
