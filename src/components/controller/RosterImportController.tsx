"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  FolderOpen,
  Loader2,
  Play,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import type {
  ImportedPlayer,
  ImportedTeam,
  LaneRole,
  PhaseType,
  RosterState,
} from "@/types/tournament";

interface RosterImportControllerProps {
  roster: RosterState;
  onRefresh?: () => Promise<unknown>;
  onClear?: () => Promise<unknown>;
  onGoToPhase: (phase: PhaseType) => void;
  onReloadAssets?: () => void;
}

interface ImportStats {
  teamsCount: number;
  playersCount: number;
  logosCount: number;
}

interface PhotoImportStats {
  uploadedCount: number;
  matchedCount: number;
  unmatchedFiles: string[];
  matchedTeams: string[];
}

interface PhotoImportResultBanner {
  type: "success" | "error";
  message: string;
  unmatchedFiles?: string[];
  scopedTeamName?: string;
}

interface FeedbackBanner {
  type: "success" | "error";
  message: string;
  actionLabel?: string;
  actionPhase?: PhaseType;
}

const DEFAULT_TEAM_LOGO = "";
const SLOT_DEFAULT_LANES: readonly LaneRole[] = [
  "exp",
  "junggle",
  "mid",
  "gold",
  "roam",
];
const LANE_SHORT_LABELS: Record<LaneRole, string> = {
  exp: "EXP",
  junggle: "JGL",
  mid: "MID",
  gold: "GOLD",
  roam: "ROAM",
  none: "FLEX",
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

const INPUT_CLASS =
  "min-h-[40px] w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";

function getTeamSlotLanes(team: ImportedTeam | null): LaneRole[] {
  if (!team) return [];
  return team.players.slice(0, 5).map((p, idx) =>
    p.lane && p.lane !== "none" ? p.lane : SLOT_DEFAULT_LANES[idx] ?? "none"
  );
}

function getTeamFlexPlayers(team: ImportedTeam): ImportedPlayer[] {
  return team.players.filter(
    (p, idx) =>
      idx >= 5 ||
      p.playerType === "Sub" ||
      p.lane === "none" ||
      p.role.trim().toLowerCase().includes("flex")
  );
}

interface FileWithRelPath {
  file: File;
  relPath: string;
}

/**
 * Recursively collects files (preserving relative folder paths) when a user
 * drags and drops a directory onto a dropzone.
 */
async function collectDroppedFiles(
  dataTransfer: DataTransfer
): Promise<{ items: FileWithRelPath[]; rootFolderName: string }> {
  const results: FileWithRelPath[] = [];
  let rootFolderName = "";

  const dtItems = Array.from(dataTransfer.items ?? []);
  const entries = dtItems
    .map((item) =>
      typeof item.webkitGetAsEntry === "function"
        ? item.webkitGetAsEntry()
        : null
    )
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (entries.length === 0) {
    for (const file of Array.from(dataTransfer.files ?? [])) {
      results.push({
        file,
        relPath: file.webkitRelativePath || file.name,
      });
    }
    return { items: results, rootFolderName };
  }

  const walkEntry = async (
    entry: FileSystemEntry,
    prefix: string
  ): Promise<void> => {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      await new Promise<void>((resolve) => {
        fileEntry.file(
          (file) => {
            results.push({
              file,
              relPath: prefix ? `${prefix}/${file.name}` : file.name,
            });
            resolve();
          },
          () => resolve()
        );
      });
    } else if (entry.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      if (!rootFolderName) rootFolderName = dirEntry.name;
      const reader = dirEntry.createReader();
      const nextPrefix = prefix ? `${prefix}/${dirEntry.name}` : dirEntry.name;

      // readEntries returns batches until an empty array is returned
      while (true) {
        const batch = await new Promise<FileSystemEntry[]>((resolve) => {
          reader.readEntries(
            (entriesBatch) => resolve(entriesBatch),
            () => resolve([])
          );
        });
        if (batch.length === 0) break;
        for (const child of batch) {
          await walkEntry(child, nextPrefix);
        }
      }
    }
  };

  for (const entry of entries) {
    await walkEntry(entry, "");
  }

  return { items: results, rootFolderName };
}

export function RosterImportController({
  roster,
  onRefresh,
  onGoToPhase,
  onReloadAssets,
}: RosterImportControllerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const photoFolderInputRef = useRef<HTMLInputElement | null>(null);
  const teamPhotoInputRefs = useRef<Record<string, HTMLInputElement | null>>(
    {}
  );

  const [isDragging, setIsDragging] = useState(false);
  const [isDraggingPhotos, setIsDraggingPhotos] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadingTeamPhotoId, setUploadingTeamPhotoId] = useState<
    string | null
  >(null);
  const [startingNewGame, setStartingNewGame] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [applyingMatch, setApplyingMatch] = useState(false);
  const [populatingSchedule, setPopulatingSchedule] = useState(false);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastImportStats, setLastImportStats] = useState<ImportStats | null>(
    null
  );
  const [photoImportBanner, setPhotoImportBanner] =
    useState<PhotoImportResultBanner | null>(null);
  const [teamPhotoBanner, setTeamPhotoBanner] =
    useState<PhotoImportResultBanner | null>(null);
  const [systemBanner, setSystemBanner] = useState<FeedbackBanner | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  const [blueTeamId, setBlueTeamId] = useState<string | null>(
    roster.selectedBlueTeamId
  );
  const [redTeamId, setRedTeamId] = useState<string | null>(
    roster.selectedRedTeamId
  );
  const [bluePlayerIds, setBluePlayerIds] = useState<string[]>([]);
  const [redPlayerIds, setRedPlayerIds] = useState<string[]>([]);
  const [nameDisplay, setNameDisplay] = useState<"ign" | "fullName">(
    roster.nameDisplay ?? "ign"
  );
  const [searchQuery, setSearchQuery] = useState("");

  // Sync local selection when roster state updates from server/SSE
  useEffect(() => {
    setNameDisplay(roster.nameDisplay ?? "ign");
  }, [roster.nameDisplay]);

  useEffect(() => {
    const ids = new Set(roster.teams.map((t) => t.id));
    setBlueTeamId((prev) => {
      if (prev && ids.has(prev)) return prev;
      if (roster.selectedBlueTeamId && ids.has(roster.selectedBlueTeamId)) {
        return roster.selectedBlueTeamId;
      }
      return roster.teams[0]?.id ?? null;
    });
    setRedTeamId((prev) => {
      if (prev && ids.has(prev)) return prev;
      if (roster.selectedRedTeamId && ids.has(roster.selectedRedTeamId)) {
        return roster.selectedRedTeamId;
      }
      return roster.teams[1]?.id ?? null;
    });
  }, [roster.teams, roster.selectedBlueTeamId, roster.selectedRedTeamId]);

  const blueTeam = useMemo(
    () => roster.teams.find((t) => t.id === blueTeamId) ?? null,
    [roster.teams, blueTeamId]
  );

  const redTeam = useMemo(
    () => roster.teams.find((t) => t.id === redTeamId) ?? null,
    [roster.teams, redTeamId]
  );

  // Sync default 5 starter IDs whenever selected Blue/Red team changes
  useEffect(() => {
    if (!blueTeam) {
      setBluePlayerIds([]);
      return;
    }
    const validIds = new Set(blueTeam.players.map((p) => p.id));
    setBluePlayerIds((prev) => {
      if (prev.length > 0 && prev.every((id) => validIds.has(id))) {
        return prev;
      }
      return blueTeam.players.slice(0, 5).map((p) => p.id);
    });
  }, [blueTeam]);

  useEffect(() => {
    if (!redTeam) {
      setRedPlayerIds([]);
      return;
    }
    const validIds = new Set(redTeam.players.map((p) => p.id));
    setRedPlayerIds((prev) => {
      if (prev.length > 0 && prev.every((id) => validIds.has(id))) {
        return prev;
      }
      return redTeam.players.slice(0, 5).map((p) => p.id);
    });
  }, [redTeam]);

  const totalPlayers = useMemo(
    () => roster.teams.reduce((sum, team) => sum + team.players.length, 0),
    [roster.teams]
  );

  const logosCount = useMemo(() => {
    if (lastImportStats) return lastImportStats.logosCount;
    return roster.teams.filter(
      (t) => t.logoUrl && t.logoUrl !== DEFAULT_TEAM_LOGO
    ).length;
  }, [lastImportStats, roster.teams]);

  const filteredTeams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return roster.teams;
    return roster.teams.filter(
      (team) =>
        team.name.toLowerCase().includes(q) ||
        team.tag.toLowerCase().includes(q) ||
        team.trackingCode.toLowerCase().includes(q) ||
        team.status.toLowerCase().includes(q)
    );
  }, [roster.teams, searchQuery]);

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    setFeedback(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/import-roster", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        roster?: RosterState;
        stats?: ImportStats;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || `Import failed (HTTP ${res.status})`);
      }

      if (payload.stats) {
        setLastImportStats(payload.stats);
      }

      if (payload.roster?.teams && payload.roster.teams.length > 0) {
        setBlueTeamId(payload.roster.teams[0]?.id ?? null);
        setRedTeamId(payload.roster.teams[1]?.id ?? null);
      }

      onReloadAssets?.();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to import roster file."
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleUploadRosterFolder = async (
    items: FileWithRelPath[],
    folderName?: string
  ) => {
    if (items.length === 0) return;
    setUploadError(null);
    setFeedback(null);
    setUploading(true);

    try {
      const formData = new FormData();
      const derivedFolder =
        folderName ||
        items[0]?.relPath.split("/").filter(Boolean)[0] ||
        "imported-folder";
      formData.append("folderName", derivedFolder);

      for (const item of items) {
        formData.append("files", item.file);
        formData.append("paths", item.relPath);
      }

      const res = await fetch("/api/import-roster", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        roster?: RosterState;
        stats?: ImportStats;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || `Import failed (HTTP ${res.status})`);
      }

      if (payload.stats) {
        setLastImportStats(payload.stats);
      }

      if (payload.roster?.teams && payload.roster.teams.length > 0) {
        setBlueTeamId(payload.roster.teams[0]?.id ?? null);
        setRedTeamId(payload.roster.teams[1]?.id ?? null);
      }

      await onRefresh?.();
      onReloadAssets?.();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to import roster folder."
      );
    } finally {
      setUploading(false);
      if (folderInputRef.current) {
        folderInputRef.current.value = "";
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleUploadFile(file);
    }
  };

  const handleFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    const items: FileWithRelPath[] = Array.from(list).map((file) => ({
      file,
      relPath: file.webkitRelativePath || file.name,
    }));
    void handleUploadRosterFolder(items);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const { items, rootFolderName } = await collectDroppedFiles(e.dataTransfer);
    if (items.length === 0) return;
    if (rootFolderName || items.length > 1) {
      void handleUploadRosterFolder(items, rootFolderName);
    } else {
      void handleUploadFile(items[0].file);
    }
  };

  const handleUploadPhotos = async (
    files: FileList | File[] | FileWithRelPath[],
    options?: { teamId?: string; teamName?: string }
  ) => {
    const normalizedItems: FileWithRelPath[] = Array.from(
      files as ArrayLike<File | FileWithRelPath>
    ).map((entry) =>
      entry instanceof File
        ? { file: entry, relPath: entry.webkitRelativePath || entry.name }
        : entry
    );
    if (normalizedItems.length === 0) return;

    const isTeamScoped = Boolean(options?.teamId);
    if (isTeamScoped && options?.teamId) {
      setUploadingTeamPhotoId(options.teamId);
      setTeamPhotoBanner(null);
    } else {
      setUploadingPhotos(true);
      setPhotoImportBanner(null);
    }

    try {
      const formData = new FormData();
      if (options?.teamId) {
        formData.append("teamId", options.teamId);
      }
      for (const item of normalizedItems) {
        formData.append("files", item.file);
        formData.append("paths", item.relPath);
      }

      const res = await fetch("/api/import-photos", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        roster?: RosterState;
        stats?: PhotoImportStats;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(
          payload.error || `Photo import failed (HTTP ${res.status})`
        );
      }

      await onRefresh?.();
      onReloadAssets?.();

      const stats = payload.stats;
      const matched = stats?.matchedCount ?? 0;
      const total = stats?.uploadedCount ?? normalizedItems.length;
      const matchedTeams = stats?.matchedTeams ?? [];
      const unmatchedFiles = stats?.unmatchedFiles ?? [];

      const teamsSuffix =
        matchedTeams.length > 0
          ? ` across ${matchedTeams.join(", ")}`
          : options?.teamName
          ? ` for ${options.teamName}`
          : "";

      const banner: PhotoImportResultBanner = {
        type: "success",
        message: `Matched ${matched} of ${total} photo${
          total === 1 ? "" : "s"
        }${teamsSuffix}.`,
        unmatchedFiles,
        scopedTeamName: options?.teamName,
      };

      if (isTeamScoped) {
        setTeamPhotoBanner(banner);
      } else {
        setPhotoImportBanner(banner);
      }
    } catch (err) {
      const errorBanner: PhotoImportResultBanner = {
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to import player photos.",
        scopedTeamName: options?.teamName,
      };
      if (isTeamScoped) {
        setTeamPhotoBanner(errorBanner);
      } else {
        setPhotoImportBanner(errorBanner);
      }
    } finally {
      if (isTeamScoped && options?.teamId) {
        setUploadingTeamPhotoId(null);
        const inputEl = teamPhotoInputRefs.current[options.teamId];
        if (inputEl) inputEl.value = "";
      } else {
        setUploadingPhotos(false);
        if (photoFileInputRef.current) {
          photoFileInputRef.current.value = "";
        }
        if (photoFolderInputRef.current) {
          photoFolderInputRef.current.value = "";
        }
      }
    }
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleUploadPhotos(e.target.files);
    }
  };

  const handlePhotoDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingPhotos(false);
    const { items } = await collectDroppedFiles(e.dataTransfer);
    if (items.length > 0) {
      void handleUploadPhotos(items);
    }
  };

  // Auto-dismiss 2-click confirm after 6 seconds
  useEffect(() => {
    if (!confirmClearAll) return;
    const id = setTimeout(() => setConfirmClearAll(false), 6000);
    return () => clearTimeout(id);
  }, [confirmClearAll]);

  const handleStartNewGame = async () => {
    setStartingNewGame(true);
    setConfirmClearAll(false);
    setUploadError(null);
    setSystemBanner(null);

    try {
      const res = await fetch("/api/state/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "new-game",
          keepTeams: true,
          incrementGame: true,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        gameNumber?: number;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(
          payload.error || `Start New Game failed (HTTP ${res.status})`
        );
      }

      await onRefresh?.();
      const gameLabel = payload.gameNumber
        ? `Game ${payload.gameNumber}`
        : "New game";
      setSystemBanner({
        type: "success",
        message: `Started ${gameLabel}. Cleared picks, bans, scoreboard stats, items, spells, postgame stats, and MVP across all overlays while keeping your teams.`,
        actionLabel: "Open 10-Ban Draft",
        actionPhase: "draft",
      });
    } catch (err) {
      setSystemBanner({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to start new game across overlays.",
      });
    } finally {
      setStartingNewGame(false);
    }
  };

  const handleClearAllData = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }

    setClearingAll(true);
    setConfirmClearAll(false);
    setUploadError(null);
    setPhotoImportBanner(null);
    setTeamPhotoBanner(null);
    setFeedback(null);
    setSystemBanner(null);

    try {
      const res = await fetch("/api/state/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "clear-all" }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(
          payload.error || `Clear All Data failed (HTTP ${res.status})`
        );
      }

      await onRefresh?.();
      setLastImportStats(null);
      setBlueTeamId(null);
      setRedTeamId(null);
      setSearchQuery("");
      setSystemBanner({
        type: "success",
        message:
          "Cleared all data. Reset imported teams and all 8 broadcast overlays back to clean defaults.",
      });
    } catch (err) {
      setSystemBanner({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to clear all broadcast data.",
      });
    } finally {
      setClearingAll(false);
    }
  };

  const handleApplyMatch = async () => {
    if (!blueTeamId && !redTeamId) return;
    setApplyingMatch(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/roster/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "apply-match",
          blueTeamId,
          redTeamId,
          bluePlayerIds: blueTeam ? bluePlayerIds : undefined,
          redPlayerIds: redTeam ? redPlayerIds : undefined,
          blueLanes: blueTeam ? getTeamSlotLanes(blueTeam) : undefined,
          redLanes: redTeam ? getTeamSlotLanes(redTeam) : undefined,
          nameDisplay,
          resetGame: true,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        updatedSections?: string[];
      };

      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || `Apply failed (HTTP ${res.status})`);
      }

      await onRefresh?.();

      const appliedNames = [
        blueTeam ? `${blueTeam.name} (Blue)` : null,
        redTeam ? `${redTeam.name} (Red)` : null,
      ]
        .filter(Boolean)
        .join(" vs ");

      setFeedback({
        type: "success",
        message: `Started game for ${appliedNames}. Auto-filled starters, roles, and logos across Draft (10-Ban), Post-Draft, Scoreboard, and Postgame (Upcoming Match remains independent).`,
        actionLabel: "Open 10-Ban Draft",
        actionPhase: "draft",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to start game and apply teams.",
      });
    } finally {
      setApplyingMatch(false);
    }
  };

  const handlePopulateSchedule = async () => {
    if (roster.teams.length < 2) return;
    setPopulatingSchedule(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/roster/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "populate-schedule",
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        matchesCount?: number;
        teamsUsed?: number;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(
          payload.error || `Schedule auto-fill failed (HTTP ${res.status})`
        );
      }

      setFeedback({
        type: "success",
        message: `Auto-filled Schedule with ${payload.matchesCount ?? 0} match cards from ${payload.teamsUsed ?? roster.teams.length} imported teams.`,
        actionLabel: "Open Schedule",
        actionPhase: "schedule",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to auto-fill schedule.",
      });
    } finally {
      setPopulatingSchedule(false);
    }
  };

  const renderSideColumn = (side: "blue" | "red") => {
    const isBlue = side === "blue";
    const selectedTeam = isBlue ? blueTeam : redTeam;
    const selectedTeamId = isBlue ? blueTeamId : redTeamId;
    const selectedIds = isBlue ? bluePlayerIds : redPlayerIds;
    const setSelectedIds = isBlue ? setBluePlayerIds : setRedPlayerIds;
    const startersReady = selectedTeam
      ? Math.min(5, selectedTeam.players.length)
      : 0;
    const flexPlayers = selectedTeam ? getTeamFlexPlayers(selectedTeam) : [];
    const slotLanes = getTeamSlotLanes(selectedTeam);

    const displayPlayerName = (p: ImportedPlayer) =>
      nameDisplay === "fullName" ? p.fullName || p.ign : p.ign || p.fullName;

    return (
      <div className="flex flex-col">
        {/* Colored Side Header Strip */}
        <div
          className={`flex items-center justify-between gap-2 border-b px-5 py-3 ${
            isBlue
              ? "border-blue-500/30 bg-blue-500/10"
              : "border-red-500/30 bg-red-500/10"
          }`}
        >
          <h3
            className={`font-display text-lg font-semibold tracking-tight ${
              isBlue ? "text-blue-300" : "text-red-300"
            }`}
          >
            {isBlue ? "Blue side team" : "Red side team"}
          </h3>
          {selectedTeam && (
            <span className="text-[13px] font-medium tabular-nums text-emerald-400">
              {startersReady} starters ready
            </span>
          )}
        </div>

        <div className="flex-1 space-y-4 p-5">
          {/* Team Selector */}
          <div>
            <label
              htmlFor={`select-${side}-team`}
              className="mb-1.5 block text-[13px] font-medium text-[#94A3B8]"
            >
              Select {isBlue ? "Blue" : "Red"} team
            </label>
            <select
              id={`select-${side}-team`}
              value={selectedTeamId ?? ""}
              onChange={(e) => {
                const nextId = e.target.value || null;
                if (isBlue) {
                  setBlueTeamId(nextId);
                } else {
                  setRedTeamId(nextId);
                }
              }}
              className={`${INPUT_CLASS} cursor-pointer font-semibold`}
            >
              <option value="">Choose team</option>
              {roster.teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name} ({team.tag}) - {team.players.length} players
                </option>
              ))}
            </select>
          </div>

          {/* Selected Team Summary + 5-Player Lineup */}
          {selectedTeam ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-t border-slate-400/15 pt-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-400/20 bg-[#191F2B]">
                  {selectedTeam.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedTeam.logoUrl}
                      alt={selectedTeam.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Shield className="h-5 w-5 text-[#94A3B8]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate font-display text-lg font-semibold text-[#F1F5F9]">
                      {selectedTeam.name}
                    </span>
                    <span className="text-[13px] font-medium text-[#94A3B8]">
                      {selectedTeam.tag}
                    </span>
                  </div>
                  <p className="text-[13px] tabular-nums text-[#94A3B8]">
                    {startersReady} starters ready
                    {flexPlayers.length > 0
                      ? `, ${flexPlayers.length} Flex/Sub available`
                      : ", roster auto-loaded"}
                  </p>
                </div>
              </div>

              {/* 5 Starting Lineup Slots */}
              <div className="border-t border-slate-400/15 pt-3">
                <div className="mb-2 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#CBD5E1]">
                    Starting 5 lineup
                  </span>
                  {flexPlayers.length > 0 && (
                    <span className="font-medium text-amber-300">
                      Swap Flex keeps lane role
                    </span>
                  )}
                </div>

                <div className="divide-y divide-slate-400/15">
                  {selectedTeam.players
                    .slice(0, 5)
                    .map((defaultStarter, idx) => {
                      const slotLane = slotLanes[idx] ?? "none";
                      const currentId = selectedIds[idx] ?? defaultStarter.id;
                      const isSwappedToFlex = currentId !== defaultStarter.id;

                      const dropdownOptions: ImportedPlayer[] = [
                        defaultStarter,
                      ];
                      for (const fp of flexPlayers) {
                        if (fp.id !== defaultStarter.id) {
                          dropdownOptions.push(fp);
                        }
                      }

                      const usedInOtherSlot = new Set(
                        selectedIds.filter((_, i) => i !== idx)
                      );

                      return (
                        <div
                          key={defaultStarter.id}
                          className="flex items-center gap-3 py-2 first:pt-1 last:pb-0"
                        >
                          <span
                            className={`w-12 shrink-0 text-[13px] font-semibold tabular-nums ${
                              isBlue ? "text-blue-300" : "text-red-300"
                            }`}
                          >
                            {LANE_SHORT_LABELS[slotLane]}
                          </span>

                          {dropdownOptions.length > 1 ? (
                            <select
                              aria-label={`${isBlue ? "Blue" : "Red"} ${LANE_SHORT_LABELS[slotLane]} player`}
                              value={currentId}
                              onChange={(e) => {
                                const nextPlayerId = e.target.value;
                                setSelectedIds((prev) => {
                                  const base =
                                    prev.length === startersReady
                                      ? [...prev]
                                      : selectedTeam.players
                                          .slice(0, 5)
                                          .map((p) => p.id);
                                  const prevSlot = base.findIndex(
                                    (id, i) => i !== idx && id === nextPlayerId
                                  );
                                  if (prevSlot >= 0) {
                                    base[prevSlot] =
                                      selectedTeam.players[prevSlot]?.id ??
                                      base[prevSlot];
                                  }
                                  base[idx] = nextPlayerId;
                                  return base;
                                });
                              }}
                              className={`min-h-[36px] min-w-0 flex-1 cursor-pointer rounded-lg border bg-[#191F2B] px-2.5 py-1 text-sm font-medium transition-colors duration-150 ease-out hover:bg-[#222A3A] ${FOCUS_RING} ${
                                isSwappedToFlex
                                  ? "border-amber-400/50 text-amber-200"
                                  : "border-slate-400/25 text-[#F1F5F9]"
                              }`}
                            >
                              {dropdownOptions.map((opt) => {
                                const isDefault = opt.id === defaultStarter.id;
                                const label = isDefault
                                  ? displayPlayerName(opt)
                                  : `${displayPlayerName(opt)} (Flex)`;
                                const inUse =
                                  !isDefault && usedInOtherSlot.has(opt.id);
                                return (
                                  <option key={opt.id} value={opt.id}>
                                    {inUse ? `${label} (swap here)` : label}
                                  </option>
                                );
                              })}
                            </select>
                          ) : (
                            <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#F1F5F9]">
                              {displayPlayerName(defaultStarter)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-400/25 bg-[#191F2B]/50 p-5 text-center text-sm text-[#94A3B8]">
              Select a team above or click{" "}
              <strong className="font-semibold text-[#F1F5F9]">
                {isBlue ? "Set Blue" : "Set Red"}
              </strong>{" "}
              in the team list below.
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderPhotoBanner = (
    banner: PhotoImportResultBanner,
    onDismiss: () => void
  ) => (
    <div
      role="status"
      className={`flex flex-wrap items-start justify-between gap-3 rounded-lg border px-4 py-3 ${
        banner.type === "success"
          ? "border-emerald-500/35 bg-emerald-500/10 text-[#F1F5F9]"
          : "border-red-500/35 bg-red-500/10 text-red-200"
      }`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2 text-sm font-medium">
          {banner.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          )}
          <span>{banner.message}</span>
        </div>
        {banner.unmatchedFiles && banner.unmatchedFiles.length > 0 && (
          <p className="pl-6 text-[13px] text-[#CBD5E1]">
            Not auto-matched (available in Photo Gallery):{" "}
            <span className="font-medium text-[#F1F5F9]">
              {banner.unmatchedFiles.join(", ")}
            </span>
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss photo import result"
        className={`inline-flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center rounded-lg border border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* 1. Tournament Data Import Panel */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-400/15 px-5 py-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
              Import tournament data
            </h2>
            <p className="text-sm text-[#94A3B8]">
              Load teams, logos, and player photos from ZIP archives, CSV files,
              or local folders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleStartNewGame()}
              disabled={
                startingNewGame || clearingAll || uploading || uploadingPhotos
              }
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 py-2 text-sm font-semibold text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] disabled:opacity-40 ${FOCUS_RING}`}
            >
              {startingNewGame ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Start new game
            </button>

            <button
              type="button"
              onClick={() => void handleClearAllData()}
              disabled={
                clearingAll || startingNewGame || uploading || uploadingPhotos
              }
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors duration-150 ease-out disabled:opacity-40 ${FOCUS_RING} ${
                confirmClearAll
                  ? "border-red-500 bg-red-600 text-white hover:bg-red-500"
                  : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
              }`}
            >
              {clearingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              {confirmClearAll ? "Confirm clear all" : "Clear all data"}
            </button>

            {confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" />
                Cancel
              </button>
            )}
          </div>
        </div>

        <div className="space-y-4 p-5">
          {/* System Action Confirmation Banner */}
          {systemBanner && (
            <div
              role="status"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
                systemBanner.type === "success"
                  ? "border-emerald-500/35 bg-emerald-500/10 text-[#F1F5F9]"
                  : "border-red-500/35 bg-red-500/10 text-red-200"
              }`}
            >
              <div className="flex items-center gap-2.5 text-sm font-medium">
                {systemBanner.type === "success" ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                )}
                <span>{systemBanner.message}</span>
              </div>

              <div className="flex items-center gap-2">
                {systemBanner.actionPhase && systemBanner.actionLabel && (
                  <button
                    type="button"
                    onClick={() => onGoToPhase(systemBanner.actionPhase!)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3.5 py-1.5 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-sky-300 ${FOCUS_RING}`}
                  >
                    {systemBanner.actionLabel}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSystemBanner(null)}
                  aria-label="Dismiss notification"
                  className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Hidden file/folder inputs placed OUTSIDE clickable dropzones so programmatic .click() never bubbles */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={(el) => {
              folderInputRef.current = el;
              if (el) {
                el.webkitdirectory = true;
                el.setAttribute("webkitdirectory", "");
                el.setAttribute("directory", "");
                el.setAttribute("mozdirectory", "");
              }
            }}
            type="file"
            multiple
            onChange={handleFolderChange}
            className="hidden"
          />
          <input
            ref={photoFileInputRef}
            type="file"
            accept=".zip,image/*"
            multiple
            onChange={handlePhotoFileChange}
            className="hidden"
          />
          <input
            ref={(el) => {
              photoFolderInputRef.current = el;
              if (el) {
                el.webkitdirectory = true;
                el.setAttribute("webkitdirectory", "");
                el.setAttribute("directory", "");
                el.setAttribute("mozdirectory", "");
              }
            }}
            type="file"
            multiple
            onChange={handlePhotoFileChange}
            className="hidden"
          />

          {/* 2-Column Drag-and-Drop Zones */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Left Dropzone: Teams Roster */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                if (!uploading) fileInputRef.current?.click();
              }}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !uploading) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isDragging) setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => void handleDrop(e)}
              className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-5 py-6 text-center transition-colors duration-150 ease-out ${FOCUS_RING} ${
                isDragging
                  ? "border-sky-400 bg-sky-500/10"
                  : "border-slate-400/25 bg-[#191F2B]/60 hover:border-slate-400/45 hover:bg-[#191F2B]"
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#191F2B] text-[#38BDF8]">
                {uploading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Upload className="h-5 w-5" />
                )}
              </div>

              <div className="space-y-1">
                <p className="font-display text-lg font-semibold text-[#F1F5F9]">
                  {uploading
                    ? "Importing teams, players, and logos..."
                    : "Import teams roster"}
                </p>
                <p className="text-[13px] text-[#94A3B8]">
                  Drop a folder, .zip, or .csv file to load teams, roles, and
                  logos.
                </p>
              </div>

              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#38BDF8] px-3.5 py-1.5 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-sky-300 disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <Upload className="h-4 w-4" />
                  {uploading ? "Uploading..." : "Choose ZIP or CSV"}
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    folderInputRef.current?.click();
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <FolderOpen className="h-4 w-4" />
                  Choose folder
                </button>
              </div>
            </div>

            {/* Right Dropzone: Player Photos */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                if (!uploadingPhotos) photoFileInputRef.current?.click();
              }}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !uploadingPhotos) {
                  e.preventDefault();
                  photoFileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isDraggingPhotos) setIsDraggingPhotos(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDraggingPhotos(false);
              }}
              onDrop={(e) => void handlePhotoDrop(e)}
              className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-5 py-6 text-center transition-colors duration-150 ease-out ${FOCUS_RING} ${
                isDraggingPhotos
                  ? "border-sky-400 bg-sky-500/10"
                  : "border-slate-400/25 bg-[#191F2B]/60 hover:border-slate-400/45 hover:bg-[#191F2B]"
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#191F2B] text-[#38BDF8]">
                {uploadingPhotos ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Camera className="h-5 w-5" />
                )}
              </div>

              <div className="space-y-1">
                <p className="font-display text-lg font-semibold text-[#F1F5F9]">
                  {uploadingPhotos
                    ? "Matching and importing player photos..."
                    : "Import player photos"}
                </p>
                <p className="text-[13px] text-[#94A3B8]">
                  Drop a folder, .zip (Team/IGN.jpg), or multiple .jpg, .png, or
                  .webp files.
                </p>
              </div>

              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={uploadingPhotos}
                  onClick={(e) => {
                    e.stopPropagation();
                    photoFileInputRef.current?.click();
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 py-1.5 text-sm font-semibold text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <Camera className="h-4 w-4" />
                  {uploadingPhotos ? "Importing..." : "Choose ZIP or photos"}
                </button>
                <button
                  type="button"
                  disabled={uploadingPhotos}
                  onClick={(e) => {
                    e.stopPropagation();
                    photoFolderInputRef.current?.click();
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <FolderOpen className="h-4 w-4" />
                  Choose folder
                </button>
              </div>
            </div>
          </div>

          {/* Upload Error */}
          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Photo Import Result Banner */}
          {photoImportBanner &&
            renderPhotoBanner(photoImportBanner, () =>
              setPhotoImportBanner(null)
            )}

          {/* Import Summary Strip */}
          {roster.teams.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm font-medium text-[#F1F5F9] tabular-nums">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {roster.teams.length} teams, {totalPlayers} players,{" "}
                  {logosCount} logos ready
                  {roster.sourceFilename ? (
                    <span className="text-[#CBD5E1]">
                      {" "}
                      from{" "}
                      <strong className="font-semibold text-[#F1F5F9]">
                        {roster.sourceFilename}
                      </strong>
                    </span>
                  ) : null}
                </span>
              </div>
              {roster.importedAt && (
                <span className="text-[13px] tabular-nums text-[#CBD5E1]">
                  Synced {new Date(roster.importedAt).toLocaleTimeString()}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 2. Select Teams to Start Game */}
      {roster.teams.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-slate-400/15 bg-[#12161F]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-400/15 px-5 py-4">
            <div className="space-y-0.5">
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
                Select teams to start game
              </h2>
              <p className="text-sm text-[#94A3B8]">
                Assign Blue and Red teams to auto-fill Draft, Post-Draft,
                Scoreboard, and Postgame. Upcoming Match stays independent.
              </p>
            </div>

            {/* Player Label Format Segmented Control */}
            <div className="flex items-center gap-2.5">
              <span className="text-[13px] font-medium text-[#94A3B8]">
                Player labels
              </span>
              <div
                role="group"
                aria-label="Player label display mode"
                className="inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setNameDisplay("ign")}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                    nameDisplay === "ign"
                      ? "bg-[#38BDF8] text-[#0B0D11]"
                      : "text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                  }`}
                >
                  IGN
                </button>
                <button
                  type="button"
                  onClick={() => setNameDisplay("fullName")}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                    nameDisplay === "fullName"
                      ? "bg-[#38BDF8] text-[#0B0D11]"
                      : "text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                  }`}
                >
                  Full name
                </button>
              </div>
            </div>
          </div>

          {/* Two Side Columns separated by 1px hairline divider */}
          <div className="grid grid-cols-1 divide-y divide-slate-400/15 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {renderSideColumn("blue")}
            {renderSideColumn("red")}
          </div>

          {/* Action Footer Bar */}
          <div className="space-y-4 border-t border-slate-400/15 px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleApplyMatch()}
                disabled={applyingMatch || (!blueTeamId && !redTeamId)}
                className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#38BDF8] px-5 py-2 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-sky-300 disabled:opacity-40 ${FOCUS_RING}`}
              >
                {applyingMatch ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
                Start game and auto-fill tools
              </button>

              <button
                type="button"
                onClick={() => void handlePopulateSchedule()}
                disabled={populatingSchedule || roster.teams.length < 2}
                className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-4 py-2 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] disabled:opacity-40 ${FOCUS_RING}`}
              >
                {populatingSchedule ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Calendar className="h-4 w-4" />
                )}
                Auto-fill schedule
              </button>
            </div>

            {/* Confirmation / Error Feedback Banner */}
            {feedback && (
              <div
                role="status"
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
                  feedback.type === "success"
                    ? "border-emerald-500/35 bg-emerald-500/10 text-[#F1F5F9]"
                    : "border-red-500/35 bg-red-500/10 text-red-200"
                }`}
              >
                <div className="flex items-center gap-2.5 text-sm font-medium">
                  {feedback.type === "success" ? (
                    <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                  )}
                  <span>{feedback.message}</span>
                </div>

                {feedback.actionPhase && feedback.actionLabel && (
                  <button
                    type="button"
                    onClick={() => onGoToPhase(feedback.actionPhase!)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3.5 py-1.5 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-sky-300 ${FOCUS_RING}`}
                  >
                    {feedback.actionLabel}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 3. Imported Teams (Quick Select) */}
      {roster.teams.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <Users className="h-4 w-4 self-center text-[#38BDF8]" />
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
                Imported teams
              </h2>
              <span className="text-[13px] font-medium tabular-nums text-[#94A3B8]">
                {filteredTeams.length} of {roster.teams.length}
              </span>
            </div>

            {/* Search Filter Input */}
            <div className="relative w-full sm:w-80">
              <label htmlFor="roster-team-search" className="sr-only">
                Filter teams by name, tag, or status
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="roster-team-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by team or tag..."
                className="min-h-[40px] w-full rounded-lg border border-slate-400/25 bg-[#191F2B] py-2 pl-9 pr-9 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#94A3B8] transition-colors duration-150 ease-out hover:text-[#F1F5F9] ${FOCUS_RING}`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Per-Team Photo Import Result Banner */}
          {teamPhotoBanner &&
            renderPhotoBanner(teamPhotoBanner, () => setTeamPhotoBanner(null))}

          {filteredTeams.length === 0 ? (
            <div className="rounded-xl border border-slate-400/15 bg-[#12161F] p-8 text-center text-sm text-[#94A3B8]">
              No teams match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredTeams.map((team) => {
                const isSelectedBlue = blueTeamId === team.id;
                const isSelectedRed = redTeamId === team.id;
                const isApproved =
                  team.status.trim().toLowerCase() === "approved";
                const photosCount = team.players.filter((p) =>
                  Boolean(p.photo && p.photo.trim())
                ).length;
                const isUploadingTeamPhotos = uploadingTeamPhotoId === team.id;

                return (
                  <article
                    key={team.id}
                    className={`flex flex-col justify-between gap-4 rounded-xl border bg-[#12161F] p-4 transition-colors duration-150 ease-out ${
                      isSelectedBlue
                        ? "border-blue-500/50"
                        : isSelectedRed
                        ? "border-red-500/50"
                        : "border-slate-400/15 hover:border-slate-400/30"
                    }`}
                  >
                    {/* Hidden Per-Team Photo Upload Input */}
                    <input
                      ref={(el) => {
                        teamPhotoInputRefs.current[team.id] = el;
                      }}
                      type="file"
                      accept=".zip,image/*"
                      multiple
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          void handleUploadPhotos(e.target.files, {
                            teamId: team.id,
                            teamName: team.name,
                          });
                        }
                      }}
                      className="hidden"
                    />

                    {/* Team Identity */}
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-400/20 bg-[#191F2B]">
                        {team.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={team.logoUrl}
                            alt={team.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Shield className="h-5 w-5 text-[#94A3B8]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-baseline gap-2">
                          <h3 className="truncate font-display text-lg font-semibold text-[#F1F5F9]">
                            {team.name}
                          </h3>
                          <span className="shrink-0 text-[13px] font-medium text-[#94A3B8]">
                            {team.tag}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] tabular-nums">
                          <span
                            className={
                              isApproved
                                ? "font-medium text-emerald-400"
                                : "font-medium text-[#94A3B8]"
                            }
                          >
                            {team.status
                              ? team.status.charAt(0).toUpperCase() +
                                team.status.slice(1).toLowerCase()
                              : "Pending"}
                          </span>
                          <span className="text-[#CBD5E1]">
                            {team.players.length} players
                          </span>
                          <span className="text-[#94A3B8]">
                            {photosCount}/{team.players.length} photos
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Side Assignment + Photo Upload */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-400/15 pt-3">
                      <div
                        role="group"
                        aria-label={`Assign side for ${team.name}`}
                        className="grid flex-1 grid-cols-2 rounded-lg border border-slate-400/25 bg-[#191F2B] p-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => setBlueTeamId(team.id)}
                          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                            isSelectedBlue
                              ? "bg-[#3B82F6] text-white"
                              : "text-blue-300 hover:bg-blue-500/10"
                          }`}
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {isSelectedBlue ? "Blue" : "Set Blue"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRedTeamId(team.id)}
                          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                            isSelectedRed
                              ? "bg-[#EF4444] text-white"
                              : "text-red-300 hover:bg-red-500/10"
                          }`}
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {isSelectedRed ? "Red" : "Set Red"}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          teamPhotoInputRefs.current[team.id]?.click()
                        }
                        disabled={isUploadingTeamPhotos || uploadingPhotos}
                        className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:opacity-40 ${FOCUS_RING}`}
                      >
                        {isUploadingTeamPhotos ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Camera className="h-4 w-4" />
                        )}
                        {isUploadingTeamPhotos ? "Uploading..." : "Photos"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
