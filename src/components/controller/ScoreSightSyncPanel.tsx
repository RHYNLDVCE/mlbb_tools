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
  { key: "blueKills", label: "Blue kills", side: "blue" },
  { key: "redKills", label: "Red kills", side: "red" },
  { key: "blueGold", label: "Blue gold", side: "blue" },
  { key: "redGold", label: "Red gold", side: "red" },
  { key: "blueTurrets", label: "Blue turrets", side: "blue" },
  { key: "redTurrets", label: "Red turrets", side: "red" },
  { key: "blueTurtles", label: "Blue turtles", side: "blue" },
  { key: "redTurtles", label: "Red turtles", side: "red" },
  { key: "blueLords", label: "Blue lords", side: "blue" },
  { key: "redLords", label: "Red lords", side: "red" },
  { key: "timer", label: "Match timer" },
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
          setError(
            "Enter the path to ScoreSight's exported CSV or JSON file."
          );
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
          err instanceof Error
            ? err.message
            : "Failed to connect to ScoreSight"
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
    <section
      aria-label="ScoreSight OCR sync"
      className="space-y-3 rounded-xl border border-slate-400/15 bg-[#12161F] p-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex cursor-pointer items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
        >
          <ScanText className="h-5 w-5 text-[#38BDF8]" />
          <h3 className="font-display text-lg font-bold tracking-tight text-[#F1F5F9]">
            ScoreSight OCR sync
          </h3>
          {syncing && config.mode !== "webhook" ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#10B981]">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>Auto-syncing</span>
            </span>
          ) : config.mode === "webhook" && lastSyncAt ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#10B981]">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>Webhook active</span>
            </span>
          ) : (
            <span className="text-[13px] font-medium text-[#94A3B8]">Idle</span>
          )}
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void pollOnce(true, true)}
            disabled={busy}
            title="Force-accept the latest values from ScoreSight (bypasses jump and decrease guards)"
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            <span>Sync now</span>
          </button>
          {config.mode !== "webhook" && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setSyncing((prev) => !prev);
              }}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                syncing
                  ? "border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FCA5A5] hover:bg-[#EF4444]/25"
                  : "bg-[#38BDF8] text-[#0B0D11] hover:bg-[#38BDF8]/90"
              }`}
            >
              <Radio className="h-4 w-4" />
              <span>{syncing ? "Stop OCR sync" : "Start OCR sync"}</span>
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-slate-400/15 pt-3.5">
          {/* Segmented Mode Control + Poll Interval */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="ScoreSight input mode"
              className="inline-flex flex-wrap items-center rounded-lg border border-slate-400/25 bg-[#0B0D11] p-0.5"
            >
              {(
                [
                  { id: "url", label: "HTTP JSON poll" },
                  { id: "file", label: "Local CSV / JSON file" },
                  { id: "webhook", label: "Webhook push" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={config.mode === tab.id}
                  onClick={() => {
                    setSyncing(false);
                    setError(null);
                    setConfig((prev) => ({ ...prev, mode: tab.id }));
                  }}
                  className={`h-8 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                    config.mode === tab.id
                      ? "bg-[#222A3A] text-[#F1F5F9]"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {config.mode !== "webhook" && (
              <div
                className="flex cursor-pointer items-center gap-2"
                onClick={focusFieldControl}
              >
                <label
                  htmlFor="scoresight-poll-interval"
                  className="text-[13px] font-medium text-[#CBD5E1]"
                >
                  Poll interval
                </label>
                <select
                  id="scoresight-poll-interval"
                  value={config.intervalMs}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      intervalMs: Number(e.target.value) || 1000,
                    }))
                  }
                  className="h-9 cursor-pointer rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 text-sm font-medium tabular-nums text-[#F1F5F9] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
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
              <label
                htmlFor="scoresight-url"
                className="block text-[13px] font-medium text-[#CBD5E1]"
              >
                ScoreSight local HTTP JSON or CSV URL
              </label>
              <input
                id="scoresight-url"
                type="text"
                value={config.url}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, url: e.target.value }))
                }
                placeholder="http://localhost:18099/json"
                className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm tabular-nums text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
              />
              <p className="text-[13px] text-[#94A3B8]">
                Enable ScoreSight HTTP server output, paste its URL here, and
                select Start OCR sync.
              </p>
            </div>
          )}

          {config.mode === "file" && (
            <div className="space-y-1.5" onClick={focusFieldControl}>
              <label
                htmlFor="scoresight-file"
                className="block text-[13px] font-medium text-[#CBD5E1]"
              >
                ScoreSight exported CSV or JSON file path
              </label>
              <input
                id="scoresight-file"
                type="text"
                value={config.filePath}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, filePath: e.target.value }))
                }
                placeholder="/home/user/scoresight/output.csv"
                className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
              />
              <p className="text-[13px] text-[#94A3B8]">
                Point to the local .csv or .json file written by ScoreSight on
                this machine.
              </p>
            </div>
          )}

          {config.mode === "webhook" && (
            <div className="space-y-1.5">
              <label
                htmlFor="scoresight-webhook"
                className="block text-[13px] font-medium text-[#CBD5E1]"
              >
                ScoreSight outbound webhook URL (HTTP POST)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="scoresight-webhook"
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                />
                <button
                  type="button"
                  onClick={() => void copyWebhookUrl()}
                  className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[#10B981]" />
                  ) : (
                    <Copy className="h-4 w-4 text-[#94A3B8]" />
                  )}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <p className="text-[13px] text-[#94A3B8]">
                In ScoreSight, set the HTTP POST destination to this URL using
                the box names below (for example blue_kills, red_kills,
                blue_gold, timer). Updates push automatically to all overlays.
              </p>
            </div>
          )}

          {/* Error Feedback */}
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3.5 py-2.5 text-sm text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          {/* Live Readout (Divider-separated, no nested card) */}
          {lastSyncAt && (
            <div className="space-y-2 border-t border-slate-400/15 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#94A3B8]">
                <span className="font-medium tabular-nums text-[#CBD5E1]">
                  Last read: {new Date(lastSyncAt).toLocaleTimeString()}
                </span>
                {lastRawKeys.length > 0 && (
                  <span className="truncate">
                    Detected keys: {lastRawKeys.join(", ")}
                  </span>
                )}
              </div>
              {appliedEntries.length > 0 ? (
                <dl className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] tabular-nums">
                  {appliedEntries.map(([k, v]) => (
                    <div key={k} className="inline-flex items-baseline gap-1.5">
                      <dt className="text-[#94A3B8]">{k}:</dt>
                      <dd className="font-semibold text-[#F1F5F9]">
                        {String(v)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-[13px] text-[#94A3B8]">
                  Connected, but no fields matched your box names yet. Check
                  field mapping below.
                </p>
              )}
            </div>
          )}

          {/* Collapsible Field Mapping */}
          <div className="border-t border-slate-400/15 pt-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={showMapping}
                onClick={() => setShowMapping((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
              >
                <SlidersHorizontal className="h-4 w-4 text-[#94A3B8]" />
                <span>ScoreSight box name mapping</span>
                {showMapping ? (
                  <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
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
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 text-[13px] font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset names</span>
                </button>
              )}
            </div>

            {showMapping && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {FIELD_MAPPING_ROWS.map((row) => (
                  <div
                    key={row.key}
                    className="cursor-pointer space-y-1"
                    onClick={focusFieldControl}
                  >
                    <label
                      htmlFor={`scoresight-map-${row.key}`}
                      className={`block cursor-pointer text-[13px] font-medium ${
                        row.side === "blue"
                          ? "text-[#60A5FA]"
                          : row.side === "red"
                            ? "text-[#F87171]"
                            : "text-[#CBD5E1]"
                      }`}
                    >
                      {row.label}
                    </label>
                    <input
                      id={`scoresight-map-${row.key}`}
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
                      className="h-9 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
