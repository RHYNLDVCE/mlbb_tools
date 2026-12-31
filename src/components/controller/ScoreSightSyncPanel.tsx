"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Radio,
  RefreshCw,
  RotateCcw,
  ScanText,
  SlidersHorizontal,
} from "lucide-react";
import {
  DEFAULT_SCORESIGHT_FIELD_MAP,
  type ScoreSightFieldMap,
} from "@/lib/scoresight";
import { focusFieldControl } from "./AssetPicker";

type ScoreSightMode = "url" | "file" | "webhook";

interface SavedScoreSightConfig {
  mode: ScoreSightMode;
  url: string;
  filePath: string;
  intervalMs: number;
  mapping: ScoreSightFieldMap;
}

const STORAGE_KEY = "mlbb:scoresight-config:v1";

const DEFAULT_CONFIG: SavedScoreSightConfig = {
  mode: "url",
  url: "http://localhost:18099/json",
  filePath: "",
  intervalMs: 1000,
  mapping: { ...DEFAULT_SCORESIGHT_FIELD_MAP },
};

const FIELD_MAPPING_ROWS: {
  key: keyof ScoreSightFieldMap;
  label: string;
  side?: "blue" | "red";
}[] = [
  { key: "blueKills", label: "Blue Kills", side: "blue" },
  { key: "redKills", label: "Red Kills", side: "red" },
  { key: "blueGold", label: "Blue Gold", side: "blue" },
  { key: "redGold", label: "Red Gold", side: "red" },
  { key: "blueTurrets", label: "Blue Turrets", side: "blue" },
  { key: "redTurrets", label: "Red Turrets", side: "red" },
  { key: "blueTurtles", label: "Blue Turtles", side: "blue" },
  { key: "redTurtles", label: "Red Turtles", side: "red" },
  { key: "blueLords", label: "Blue Lords", side: "blue" },
  { key: "redLords", label: "Red Lords", side: "red" },
  { key: "timer", label: "Match Timer" },
];

interface ScoreSightSyncPanelProps {
  forceSyncRef?: React.MutableRefObject<(() => Promise<void>) | null>;
}

export function ScoreSightSyncPanel({
  forceSyncRef,
}: ScoreSightSyncPanelProps = {}) {
  const [config, setConfig] = useState<SavedScoreSightConfig>(DEFAULT_CONFIG);
  const [hydrated, setHydrated] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showMapping, setShowMapping] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [lastApplied, setLastApplied] = useState<
    Record<string, string | number>
  >({});
  const [lastRawKeys, setLastRawKeys] = useState<string[]>([]);

  // Load saved config from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedScoreSightConfig>;
        setConfig({
          mode:
            parsed.mode === "url" ||
            parsed.mode === "file" ||
            parsed.mode === "webhook"
              ? parsed.mode
              : DEFAULT_CONFIG.mode,
          url: typeof parsed.url === "string" ? parsed.url : DEFAULT_CONFIG.url,
          filePath:
            typeof parsed.filePath === "string"
              ? parsed.filePath
              : DEFAULT_CONFIG.filePath,
          intervalMs:
            typeof parsed.intervalMs === "number" && parsed.intervalMs >= 300
              ? parsed.intervalMs
              : DEFAULT_CONFIG.intervalMs,
          mapping: {
            ...DEFAULT_SCORESIGHT_FIELD_MAP,
            ...(parsed.mapping ?? {}),
          },
        });
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist config to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage errors
    }
  }, [config, hydrated]);

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/ocr/scoresight`
      : "http://localhost:3000/api/ocr/scoresight";

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const pollOnce = useCallback(
    async (apply: boolean, force = false) => {
      if (config.mode === "webhook") {
        const params = new URLSearchParams();
        if (apply && force) {
          params.set("apply", "1");
          params.set("force", "1");
          params.set("mapping", JSON.stringify(config.mapping));
        }
        const query = params.toString();
        const endpoint = query
          ? `/api/ocr/scoresight?${query}`
          : "/api/ocr/scoresight";

        if (apply && force) setBusy(true);
        try {
          const res = await fetch(endpoint, { cache: "no-store" });
          if (!res.ok) return;
          const json = (await res.json()) as {
            ok: boolean;
            status?: {
              lastReceivedAt: number | null;
              rawFields: Record<string, string>;
              appliedFields: Record<string, string | number>;
            };
          };
          if (json.ok && json.status) {
            setLastSyncAt(json.status.lastReceivedAt);
            setLastApplied(json.status.appliedFields ?? {});
            setLastRawKeys(Object.keys(json.status.rawFields ?? {}));
            setError(null);
          }
        } catch {
          // Ignore transient status poll error
        } finally {
          if (apply && force) setBusy(false);
        }
        return;
      }

      const params = new URLSearchParams();
      if (config.mode === "url") {
        if (!config.url.trim()) {
          setError("Enter ScoreSight's local HTTP JSON URL first.");
          return;
        }
        params.set("url", config.url.trim());
      } else {
        if (!config.filePath.trim()) {
          setError("Enter the path to ScoreSight's exported CSV or JSON file.");
          return;
        }
        params.set("file", config.filePath.trim());
      }

      if (apply) params.set("apply", "1");
      if (force) params.set("force", "1");
      params.set("mapping", JSON.stringify(config.mapping));

      setBusy(true);
      try {
        const res = await fetch(`/api/ocr/scoresight?${params.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as {
          ok: boolean;
          error?: string;
          fields?: Record<string, string>;
          appliedFields?: Record<string, string | number>;
          timestamp?: number;
        };
        if (!res.ok || !json.ok) {
          setError(json.error || `HTTP ${res.status}`);
          return;
        }
        setError(null);
        setLastSyncAt(json.timestamp ?? Date.now());
        setLastApplied(json.appliedFields ?? {});
        setLastRawKeys(Object.keys(json.fields ?? {}));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to connect to ScoreSight"
        );
      } finally {
        setBusy(false);
      }
    },
    [config]
  );

  // Expose force-sync handler to parent (e.g. after Reset Values in ScoreboardController)
  useEffect(() => {
    if (!forceSyncRef) return;
    forceSyncRef.current = () => pollOnce(true, true);
    return () => {
      forceSyncRef.current = null;
    };
  }, [forceSyncRef, pollOnce]);

  // Automatic polling loop when Auto-Sync is enabled (or webhook status refresh when expanded)
  useEffect(() => {
    if (config.mode === "webhook") {
      if (!expanded) return;
      void pollOnce(false);
      const id = setInterval(() => void pollOnce(false), 2000);
      return () => clearInterval(id);
    }

    if (!syncing) return;
    void pollOnce(true);
    const id = setInterval(() => void pollOnce(true), config.intervalMs);
    return () => clearInterval(id);
  }, [config.mode, config.intervalMs, syncing, expanded, pollOnce]);

  const appliedEntries = Object.entries(lastApplied);

  return (
    <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-4 space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex cursor-pointer items-center gap-2.5 text-left"
        >
          <ScanText className="h-5 w-5 text-white" />
          <h3 className="text-lg font-bold uppercase tracking-wider text-white">
            ScoreSight OCR Sync
          </h3>
          {syncing && config.mode !== "webhook" ? (
            <span className="inline-flex items-center gap-1.5 rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-xs font-black uppercase tracking-wider text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              AUTO-SYNCING
            </span>
          ) : config.mode === "webhook" && lastSyncAt ? (
            <span className="inline-flex items-center gap-1.5 rounded bg-white/10 border border-white/25 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
              WEBHOOK READY
            </span>
          ) : (
            <span className="rounded border border-white/15 bg-black px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">
              IDLE
            </span>
          )}
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[#A1A1AA]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#A1A1AA]" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void pollOnce(true, true)}
            disabled={busy}
            title="Force-accept the latest values from ScoreSight (bypasses jump and decrease guards)"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 text-sm font-semibold text-white hover:border-white/40 hover:bg-white/10 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            Sync Now
          </button>
          {config.mode !== "webhook" && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setSyncing((prev) => !prev);
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-bold uppercase tracking-wider transition ${
                syncing
                  ? "border border-[#EF4444]/60 bg-[#EF4444]/20 text-[#FCA5A5] hover:bg-[#EF4444]/30"
                  : "bg-white text-black hover:bg-neutral-200"
              }`}
            >
              <Radio className="h-4 w-4" />
              {syncing ? "Stop OCR Sync" : "Start OCR Sync"}
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 border-t border-white/15 pt-3">
          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "url", label: "HTTP JSON Poll" },
                { id: "file", label: "Local CSV / JSON File" },
                { id: "webhook", label: "Webhook (Push)" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSyncing(false);
                  setError(null);
                  setConfig((prev) => ({ ...prev, mode: tab.id }));
                }}
                className={`h-9 rounded-lg border px-3 text-sm font-bold uppercase tracking-wider transition ${
                  config.mode === tab.id
                    ? "border-white bg-white text-black"
                    : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}

            {config.mode !== "webhook" && (
              <div
                className="ml-auto flex cursor-pointer items-center gap-2"
                onClick={focusFieldControl}
              >
                <span className="text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Poll Every
                </span>
                <select
                  value={config.intervalMs}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      intervalMs: Number(e.target.value) || 1000,
                    }))
                  }
                  className="h-9 cursor-pointer rounded-lg border border-white/15 bg-black px-2.5 text-sm font-semibold text-white focus:border-white/50 focus:outline-none"
                >
                  <option value={500}>0.5s</option>
                  <option value={1000}>1.0s</option>
                  <option value={2000}>2.0s</option>
                  <option value={3000}>3.0s</option>
                </select>
              </div>
            )}
          </div>

          {/* Mode-Specific Source Configuration */}
          {config.mode === "url" && (
            <div className="space-y-1.5" onClick={focusFieldControl}>
              <label className="block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                ScoreSight Local HTTP JSON / CSV URL
              </label>
              <input
                type="text"
                value={config.url}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, url: e.target.value }))
                }
                placeholder="http://localhost:18099/json"
                className="min-h-[42px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
              />
              <p className="text-xs text-[#949BA6]">
                Enable ScoreSight&apos;s HTTP Server output, paste its URL here,
                and click <strong>Start OCR Sync</strong>.
              </p>
            </div>
          )}

          {config.mode === "file" && (
            <div className="space-y-1.5" onClick={focusFieldControl}>
              <label className="block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                ScoreSight Exported CSV / JSON File Path
              </label>
              <input
                type="text"
                value={config.filePath}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, filePath: e.target.value }))
                }
                placeholder="/home/user/scoresight/output.csv"
                className="min-h-[42px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
              />
              <p className="text-xs text-[#949BA6]">
                Point to the local <code>.csv</code> or <code>.json</code> file
                written by ScoreSight on this machine.
              </p>
            </div>
          )}

          {config.mode === "webhook" && (
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                ScoreSight Outbound Webhook URL (HTTP POST)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black px-3.5 py-2 font-mono text-base text-white"
                />
                <button
                  type="button"
                  onClick={() => void copyWebhookUrl()}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-white/25 bg-[#111111] px-3.5 text-sm font-bold text-white hover:border-white/50 hover:bg-white/10 transition"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="text-xs text-[#949BA6]">
                In ScoreSight, set the HTTP / Webhook POST destination to this
                URL using the box names below (e.g. <code>blue_kills</code>,{" "}
                <code>red_kills</code>, <code>blue_gold</code>,{" "}
                <code>timer</code>). Updates push automatically to all overlays.
              </p>
            </div>
          )}

          {/* Error or Live Status Strip */}
          {error && (
            <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 py-2 text-sm text-[#FCA5A5]">
              {error}
            </div>
          )}

          {lastSyncAt && (
            <div className="rounded-lg border border-white/10 bg-black px-3.5 py-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                <span>
                  Last Read: {new Date(lastSyncAt).toLocaleTimeString()}
                </span>
                {lastRawKeys.length > 0 && (
                  <span className="truncate font-mono text-[11px] text-[#949BA6]">
                    Detected keys: {lastRawKeys.join(", ")}
                  </span>
                )}
              </div>
              {appliedEntries.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {appliedEntries.map(([k, v]) => (
                    <span
                      key={k}
                      className="rounded border border-white/15 bg-[#111111] px-2 py-0.5 font-mono text-xs text-white"
                    >
                      {k}: <strong>{String(v)}</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#A1A1AA]">
                  Connected, but no fields matched your box names yet. Check
                  Field Mapping below.
                </p>
              )}
            </div>
          )}

          {/* Collapsible Field Mapping */}
          <div className="border-t border-white/10 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowMapping((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-[#E4E4E7] hover:text-white"
              >
                <SlidersHorizontal className="h-4 w-4 text-[#A1A1AA]" />
                ScoreSight Box Name Mapping
                {showMapping ? (
                  <ChevronUp className="h-4 w-4 text-[#A1A1AA]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#A1A1AA]" />
                )}
              </button>
              {showMapping && (
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      mapping: { ...DEFAULT_SCORESIGHT_FIELD_MAP },
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#111111] px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] hover:border-white/40 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Names
                </button>
              )}
            </div>

            {showMapping && (
              <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {FIELD_MAPPING_ROWS.map((row) => (
                  <div
                    key={row.key}
                    className="cursor-pointer space-y-1"
                    onClick={focusFieldControl}
                  >
                    <label
                      className={`block cursor-pointer text-xs font-bold uppercase tracking-wider ${
                        row.side === "blue"
                          ? "text-[#93C5FD]"
                          : row.side === "red"
                            ? "text-[#FCA5A5]"
                            : "text-[#A1A1AA]"
                      }`}
                    >
                      {row.label}
                    </label>
                    <input
                      type="text"
                      value={config.mapping[row.key]}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          mapping: {
                            ...prev.mapping,
                            [row.key]: e.target.value,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-white/15 bg-black px-2.5 font-mono text-sm text-white focus:border-white/50 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
