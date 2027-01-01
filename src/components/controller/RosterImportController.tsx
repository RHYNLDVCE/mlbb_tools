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
        : "New Game";
      setSystemBanner({
        type: "success",
        message: `Started ${gameLabel} — cleared picks, bans, scoreboard stats, items, spells, postgame stats, and MVP across all overlays while keeping your teams.`,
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
          "Cleared all data — reset imported teams and all 8 broadcast overlays back to clean defaults.",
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
        message: `Started game for ${appliedNames} — auto-filled starters, roles, and logos across Draft (10-Ban), Post-Draft, Scoreboard, and Postgame (Upcoming Match remains independent).`,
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

  const renderSideCard = (side: "blue" | "red") => {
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
      <div
        className={`rounded-xl border border-white/15 border-t-2 bg-[#0A0A0A] p-5 space-y-4 ${
          isBlue ? "border-t-[#3B82F6]" : "border-t-[#EF4444]"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xl font-black uppercase tracking-wider ${
              isBlue ? "text-[#3B82F6]" : "text-[#EF4444]"
            }`}
          >
            {isBlue ? "Blue Side Team" : "Red Side Team"}
          </span>
          {selectedTeam && (
            <span className="rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-sm font-bold text-emerald-400">
              {startersReady} starters ready
            </span>
          )}
        </div>

        {/* Team Selector */}
        <div>
          <label
            htmlFor={`select-${side}-team`}
            className="mb-1.5 block text-sm font-semibold text-[#A1A1AA]"
          >
            Select {isBlue ? "Blue" : "Red"} Team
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
            className="min-h-[44px] w-full cursor-pointer rounded-lg border border-white/15 bg-black px-3 py-2 text-base font-bold text-white focus:border-white/50 focus:outline-none"
          >
            <option value="">-- Choose Team --</option>
            {roster.teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name} [{team.tag}] ({team.players.length} players)
              </option>
            ))}
          </select>
        </div>

        {/* Selected Team Summary + 5-Player Lineup with Flex/Sub Swap */}
        {selectedTeam ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3.5 rounded-lg border border-white/10 bg-black p-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[#0A0A0A]">
                {selectedTeam.logoUrl ? (
                  <img
                    src={selectedTeam.logoUrl}
                    alt={selectedTeam.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Shield className="h-5 w-5 text-white/35" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-lg font-black text-white">
                    {selectedTeam.name}
                  </span>
                  <span className="rounded-sm border border-white/15 bg-[#111111] px-2 py-0.5 text-sm font-bold text-[#E4E4E7]">
                    [{selectedTeam.tag}]
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#A1A1AA]">
                  {startersReady} starters ready
                  {flexPlayers.length > 0
                    ? ` • ${flexPlayers.length} Flex/Sub available`
                    : " • roster auto-loaded"}
                </p>
              </div>
            </div>

            {/* 5 Starting Lineup Slots (Role stays locked even when swapping in a Flex player) */}
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-black p-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">
                <span>Starting 5 Lineup</span>
                {flexPlayers.length > 0 && (
                  <span className="text-amber-300">
                    Swap Flex (keeps role)
                  </span>
                )}
              </div>

              {selectedTeam.players.slice(0, 5).map((defaultStarter, idx) => {
                const slotLane = slotLanes[idx] ?? "none";
                const currentId = selectedIds[idx] ?? defaultStarter.id;
                const isSwappedToFlex = currentId !== defaultStarter.id;

                // Dropdown options: default starter + Flex/Sub players only
                const dropdownOptions: ImportedPlayer[] = [defaultStarter];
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
                    className="flex items-center gap-2 rounded-md border border-white/10 bg-[#0A0A0A] px-2.5 py-1.5"
                  >
                    <span
                      className={`inline-flex w-14 shrink-0 items-center justify-center rounded px-1.5 py-0.5 font-mono text-xs font-black uppercase ${
                        isBlue
                          ? "bg-[#3B82F6]/20 text-[#93C5FD]"
                          : "bg-[#EF4444]/20 text-[#FCA5A5]"
                      }`}
                    >
                      {LANE_SHORT_LABELS[slotLane]}
                    </span>

                    {dropdownOptions.length > 1 ? (
                      <select
                        aria-label={`${isBlue ? "Blue" : "Red"} ${LANE_SHORT_LABELS[slotLane]} Player`}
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
                            // If this Flex player was already assigned to another slot, restore that other slot to its default starter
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
                        className={`min-h-[36px] min-w-0 flex-1 cursor-pointer rounded border bg-black px-2.5 py-1 text-sm font-bold focus:outline-none ${
                          isSwappedToFlex
                            ? "border-amber-400/60 text-amber-200"
                            : "border-white/15 text-white focus:border-white/45"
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
                              {inUse ? `${label} — swap here` : label}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
                        {displayPlayerName(defaultStarter)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-white/15 bg-black p-4 text-center text-base text-[#A1A1AA]">
            Select a team above or click{" "}
            <strong className="text-white">
              {isBlue ? "Set Blue" : "Set Red"}
            </strong>{" "}
            below.
          </div>
        )}
      </div>
    );
  };

  const renderPhotoBanner = (
    banner: PhotoImportResultBanner,
    onDismiss: () => void
  ) => (
    <div
      className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3 ${
        banner.type === "success"
          ? "border-emerald-500/40 bg-[#111111] text-white"
          : "border-[#EF4444]/40 bg-[#111111] text-[#EF4444]"
      }`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2.5 text-base font-semibold">
          {banner.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{banner.message}</span>
        </div>
        {banner.unmatchedFiles && banner.unmatchedFiles.length > 0 && (
          <p className="pl-6 text-sm text-[#A1A1AA]">
            Not auto-matched (available in Photo Gallery):{" "}
            <span className="font-semibold text-[#E4E4E7]">
              {banner.unmatchedFiles.join(", ")}
            </span>
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss photo import result"
        className="inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white transition"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* 1. 2-Column Top Import Row */}
      <section className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black uppercase tracking-wider text-white">
              Import Tournament Data
            </h3>
            <p className="text-base text-[#A1A1AA]">
              Import teams, logos, and player photos from ZIP archives or direct
              files.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleStartNewGame()}
              disabled={
                startingNewGame || clearingAll || uploading || uploadingPhotos
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-base font-bold text-black hover:bg-neutral-200 disabled:opacity-40 transition"
            >
              {startingNewGame ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Start New Game
            </button>

            <button
              type="button"
              onClick={() => void handleClearAllData()}
              disabled={
                clearingAll || startingNewGame || uploading || uploadingPhotos
              }
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-base font-bold disabled:opacity-40 transition ${
                confirmClearAll
                  ? "border-[#EF4444] bg-[#EF4444] text-white hover:bg-[#DC2626]"
                  : "border-[#EF4444]/40 bg-[#111111] text-[#EF4444] hover:border-[#EF4444] hover:bg-[#EF4444]/10"
              }`}
            >
              {clearingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              {confirmClearAll ? "Confirm Clear All?" : "Clear All Data"}
            </button>

            {confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-white/50 hover:text-white transition"
              >
                <X className="h-4 w-4" />
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* System Action Confirmation Banner */}
        {systemBanner && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
              systemBanner.type === "success"
                ? "border-emerald-500/40 bg-[#111111] text-white"
                : "border-[#EF4444]/40 bg-[#111111] text-[#EF4444]"
            }`}
          >
            <div className="flex items-center gap-2.5 text-base font-semibold">
              {systemBanner.type === "success" ? (
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{systemBanner.message}</span>
            </div>

            <div className="flex items-center gap-2">
              {systemBanner.actionPhase && systemBanner.actionLabel && (
                <button
                  type="button"
                  onClick={() => onGoToPhase(systemBanner.actionPhase!)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-base font-bold text-black hover:bg-neutral-200 transition"
                >
                  {systemBanner.actionLabel}
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setSystemBanner(null)}
                aria-label="Dismiss notification"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white transition"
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

        {/* 2-Column Full-Area Clickable Drag-and-Drop Cards */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Left Card: Import Teams Roster (.zip / .csv / Folder) */}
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
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-5 py-6 text-center transition ${
              isDragging
                ? "border-white bg-[#111111]"
                : "border-white/20 bg-black hover:border-white/45 hover:bg-[#111111]/70"
            }`}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#111111] text-white">
              {uploading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Upload className="h-5 w-5" />
              )}
            </div>

            <div className="space-y-1">
              <p className="text-lg font-black uppercase tracking-wider text-white">
                {uploading
                  ? "Importing teams, players & logos..."
                  : "Import Teams Roster (.zip / .csv / Folder)"}
              </p>
              <p className="text-sm text-[#A1A1AA]">
                Drop a <code className="text-[#E4E4E7]">folder</code>,{" "}
                <code className="text-[#E4E4E7]">.zip</code>, or{" "}
                <code className="text-[#E4E4E7]">.csv</code> to load all teams,
                roles, and logos.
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
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-base font-bold text-black hover:bg-neutral-200 disabled:opacity-50 transition"
              >
                <Upload className="h-4 w-4" />
                {uploading ? "Uploading..." : "Choose .ZIP / .CSV"}
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={(e) => {
                  e.stopPropagation();
                  folderInputRef.current?.click();
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/25 bg-[#111111] px-4 py-2 text-base font-bold text-white hover:border-white/60 hover:bg-white/10 disabled:opacity-50 transition"
              >
                <FolderOpen className="h-4 w-4" />
                Choose Folder
              </button>
            </div>
          </div>

          {/* Right Card: Import Player Photos (.zip / images / Folder) */}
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
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-5 py-6 text-center transition ${
              isDraggingPhotos
                ? "border-white bg-[#111111]"
                : "border-white/20 bg-black hover:border-white/45 hover:bg-[#111111]/70"
            }`}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#111111] text-white">
              {uploadingPhotos ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Camera className="h-5 w-5" />
              )}
            </div>

            <div className="space-y-1">
              <p className="text-lg font-black uppercase tracking-wider text-white">
                {uploadingPhotos
                  ? "Matching & importing player photos..."
                  : "Import Player Photos (.zip / Images / Folder)"}
              </p>
              <p className="text-sm text-[#A1A1AA]">
                Drop a <code className="text-[#E4E4E7]">folder</code>,{" "}
                <code className="text-[#E4E4E7]">.zip</code> (
                <code className="text-[#E4E4E7]">Team/IGN.jpg</code>), or
                multiple <code className="text-[#E4E4E7]">.jpg/.png/.webp</code>{" "}
                files.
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
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-base font-bold text-black hover:bg-neutral-200 disabled:opacity-50 transition"
              >
                <Camera className="h-4 w-4" />
                {uploadingPhotos ? "Importing..." : "Choose .ZIP / Photos"}
              </button>
              <button
                type="button"
                disabled={uploadingPhotos}
                onClick={(e) => {
                  e.stopPropagation();
                  photoFolderInputRef.current?.click();
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/25 bg-[#111111] px-4 py-2 text-base font-bold text-white hover:border-white/60 hover:bg-white/10 disabled:opacity-50 transition"
              >
                <FolderOpen className="h-4 w-4" />
                Choose Folder
              </button>
            </div>
          </div>
        </div>

        {/* Upload Error */}
        {uploadError && (
          <div className="flex items-start gap-3 rounded-xl border border-[#EF4444]/40 bg-[#111111] px-4 py-3 text-base text-[#EF4444]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Photo Import Result Banner */}
        {photoImportBanner &&
          renderPhotoBanner(photoImportBanner, () =>
            setPhotoImportBanner(null)
          )}

        {/* Import Summary Banner */}
        {roster.teams.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-[#111111] px-4 py-3">
            <div className="flex items-center gap-2.5 text-base font-semibold text-white">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                {roster.teams.length} Teams &bull; {totalPlayers} Players &bull;{" "}
                {logosCount} Logos imported &amp; ready
                {roster.sourceFilename ? (
                  <span className="text-[#A1A1AA]">
                    {" "}
                    from{" "}
                    <strong className="text-white">
                      {roster.sourceFilename}
                    </strong>
                  </span>
                ) : null}
              </span>
            </div>
            {roster.importedAt && (
              <span className="text-sm text-[#A1A1AA]">
                Synced {new Date(roster.importedAt).toLocaleTimeString()}
              </span>
            )}
          </div>
        )}
      </section>

      {/* 2. Select Teams to Start Game */}
      {roster.teams.length > 0 && (
        <section className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-black uppercase tracking-wider text-white">
                Select Teams to Start Game
              </h3>
              <p className="text-base text-[#A1A1AA]">
                All players and roles are already imported. Pick Blue and Red
                teams to auto-fill Draft, Post-Draft, Scoreboard, and Postgame
                (Upcoming Match remains independent).
              </p>
            </div>

            {/* Display IGN vs Display Full Name Toggle */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold uppercase tracking-wider text-[#A1A1AA]">
                Player Labels:
              </span>
              <div className="inline-flex rounded-lg border border-white/15 bg-black p-1">
                <button
                  type="button"
                  onClick={() => setNameDisplay("ign")}
                  className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-base font-bold transition ${
                    nameDisplay === "ign"
                      ? "bg-white text-black"
                      : "text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  Display IGN
                </button>
                <button
                  type="button"
                  onClick={() => setNameDisplay("fullName")}
                  className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-base font-bold transition ${
                    nameDisplay === "fullName"
                      ? "bg-white text-black"
                      : "text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  Display Full Name
                </button>
              </div>
            </div>
          </div>

          {/* Two Side Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {renderSideCard("blue")}
            {renderSideCard("red")}
          </div>

          {/* Primary & Secondary Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleApplyMatch()}
              disabled={applyingMatch || (!blueTeamId && !redTeamId)}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-white px-6 py-2.5 text-[17px] font-black text-black hover:bg-neutral-200 disabled:opacity-40 transition"
            >
              {applyingMatch ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              Start Game &amp; Auto-Fill Tools
            </button>

            <button
              type="button"
              onClick={() => void handlePopulateSchedule()}
              disabled={populatingSchedule || roster.teams.length < 2}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-white/25 bg-[#111111] px-5 py-2.5 text-base font-bold text-white hover:border-white/50 hover:bg-white/10 disabled:opacity-40 transition"
            >
              {populatingSchedule ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Calendar className="h-4 w-4" />
              )}
              Auto-Fill Schedule
            </button>
          </div>

          {/* Confirmation / Error Feedback Banner */}
          {feedback && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                feedback.type === "success"
                  ? "border-emerald-500/40 bg-[#111111] text-white"
                  : "border-[#EF4444]/40 bg-[#111111] text-[#EF4444]"
              }`}
            >
              <div className="flex items-center gap-2.5 text-base font-semibold">
                {feedback.type === "success" ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>

              {feedback.actionPhase && feedback.actionLabel && (
                <button
                  type="button"
                  onClick={() => onGoToPhase(feedback.actionPhase!)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-base font-bold text-black hover:bg-neutral-200 transition"
                >
                  {feedback.actionLabel}
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* 3. Imported Teams (Quick Select) */}
      {roster.teams.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-white" />
              <h3 className="text-lg font-black uppercase tracking-wider text-white">
                Imported Teams (Quick Select)
              </h3>
              <span className="rounded-sm border border-white/15 bg-[#111111] px-2.5 py-0.5 text-sm font-bold text-[#E4E4E7]">
                {filteredTeams.length} of {roster.teams.length}
              </span>
            </div>

            {/* Search Filter Input */}
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by team or tag..."
                className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#0A0A0A] py-2 pl-10 pr-9 text-base text-white placeholder:text-[#A1A1AA] focus:border-white/50 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#A1A1AA] hover:text-white"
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
            <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-8 text-center text-base text-[#A1A1AA]">
              No teams match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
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
                  <div
                    key={team.id}
                    className={`flex flex-col justify-between gap-4 rounded-xl border bg-[#0A0A0A] p-4 transition ${
                      isSelectedBlue
                        ? "border-[#3B82F6]/60"
                        : isSelectedRed
                        ? "border-[#EF4444]/60"
                        : "border-white/15 hover:border-white/30"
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
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-black">
                        {team.logoUrl ? (
                          <img
                            src={team.logoUrl}
                            alt={team.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Shield className="h-5 w-5 text-white/35" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="truncate text-lg font-black text-white">
                            {team.name}
                          </h4>
                          <span className="rounded-sm border border-white/15 bg-[#111111] px-2 py-0.5 text-sm font-bold text-[#E4E4E7]">
                            [{team.tag}]
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-sm px-2 py-0.5 text-sm font-bold uppercase ${
                              isApproved
                                ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                                : "border border-white/15 bg-[#111111] text-[#A1A1AA]"
                            }`}
                          >
                            {team.status || "pending"}
                          </span>
                          <span className="text-sm font-semibold text-[#A1A1AA]">
                            {team.players.length} Players
                          </span>
                          <span className="rounded-sm border border-white/15 bg-[#111111] px-2 py-0.5 text-sm font-bold text-[#E4E4E7]">
                            {photosCount}/{team.players.length} Photos
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Set Blue / Set Red / Import Photos Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBlueTeamId(team.id)}
                        className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-base font-bold transition ${
                          isSelectedBlue
                            ? "border-[#3B82F6] bg-[#3B82F6] text-white"
                            : "border-[#3B82F6]/40 bg-[#111111] text-[#E4E4E7] hover:border-[#3B82F6] hover:text-white"
                        }`}
                      >
                        <Shield className="h-4 w-4" />
                        {isSelectedBlue ? "Blue Side" : "Set Blue"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRedTeamId(team.id)}
                        className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-base font-bold transition ${
                          isSelectedRed
                            ? "border-[#EF4444] bg-[#EF4444] text-white"
                            : "border-[#EF4444]/40 bg-[#111111] text-[#E4E4E7] hover:border-[#EF4444] hover:text-white"
                        }`}
                      >
                        <Shield className="h-4 w-4" />
                        {isSelectedRed ? "Red Side" : "Set Red"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          teamPhotoInputRefs.current[team.id]?.click()
                        }
                        disabled={isUploadingTeamPhotos || uploadingPhotos}
                        className="inline-flex min-h-[40px] flex-1 sm:flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-[#111111] px-3 py-2 text-base font-bold text-[#E4E4E7] hover:border-white/50 hover:text-white disabled:opacity-40 transition"
                      >
                        {isUploadingTeamPhotos ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Camera className="h-4 w-4" />
                        )}
                        {isUploadingTeamPhotos
                          ? "Uploading..."
                          : "Import Photos"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
