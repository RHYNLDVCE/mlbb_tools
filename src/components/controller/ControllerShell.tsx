"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Home,
  Monitor,
  Radio,
  Users,
} from "lucide-react";
import { PHASE_TYPES, type PhaseType } from "@/types/tournament";
import { useAssetsManifest, useRealtimeState } from "@/hooks/useRealtimeState";
import { PHASE_META_LIST, PHASE_META_MAP } from "./types";
import { SequentialControllerBar } from "./SequentialControllerBar";
import { RosterImportController } from "./RosterImportController";
import { DraftController } from "./DraftController";
import { PostDraftController } from "./PostDraftController";
import { ScoreboardController } from "./ScoreboardController";
import { PostGameController } from "./PostGameController";
import { MvpController } from "./MvpController";
import { HighlightController } from "./HighlightController";
import { UpcomingController } from "./UpcomingController";
import { ScheduleController } from "./ScheduleController";

const TAB_STORAGE_KEY = "mlbb:controller-active-tab:v1";
const PREVIEW_STORAGE_KEY = "mlbb:controller-preview:v1";

function isValidTab(val: string | null): val is "roster" | PhaseType {
  if (!val) return false;
  return val === "roster" || (PHASE_TYPES as readonly string[]).includes(val);
}

interface LivePreviewFrameProps {
  src: string;
}

function LivePreviewFrame({ src }: LivePreviewFrameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>(0.35);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 0) {
        setScale(width / 1920);
      }
    };

    updateScale();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateScale);
      return () => window.removeEventListener("resize", updateScale);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      const width = entry?.contentRect.width ?? el.getBoundingClientRect().width;
      if (width > 0) {
        setScale(width / 1920);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[720px] aspect-video overflow-hidden rounded-lg border border-slate-400/15 bg-[#0B0D11]"
    >
      <iframe
        key={src}
        src={src}
        title="Broadcast overlay preview"
        className="pointer-events-none absolute left-0 top-0 h-[1080px] w-[1920px] origin-top-left border-0"
        style={{
          transform: `scale(${scale})`,
        }}
      />
    </div>
  );
}

export function ControllerShell() {
  const {
    state,
    connected,
    error,
    updateSection,
    resetSection,
    sequenceNext,
    sequencePrev,
    sequenceGoto,
    refresh,
  } = useRealtimeState();
  const { assets, reload: reloadAssets } = useAssetsManifest();

  const [activeTab, setActiveTab] = useState<"roster" | PhaseType>("upcoming");
  const [tabHydrated, setTabHydrated] = useState(false);
  const [hasSavedTab, setHasSavedTab] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<"live" | "tab">("live");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const lastLivePhaseRef = useRef<PhaseType | null>(null);

  // Restore last viewed tab & preview preference on page refresh
  useEffect(() => {
    try {
      const savedTab = window.localStorage.getItem(TAB_STORAGE_KEY);
      if (isValidTab(savedTab)) {
        setActiveTab(savedTab);
        setHasSavedTab(true);
      }
      const savedPreview = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
      if (savedPreview) {
        const parsed = JSON.parse(savedPreview) as {
          show?: boolean;
          target?: "live" | "tab";
        };
        if (typeof parsed.show === "boolean") setShowPreview(parsed.show);
        if (parsed.target === "live" || parsed.target === "tab") {
          setPreviewTarget(parsed.target);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setTabHydrated(true);
    }
  }, []);

  // Persist activeTab so refreshing stays on the current controller page
  useEffect(() => {
    if (!tabHydrated) return;
    try {
      window.localStorage.setItem(TAB_STORAGE_KEY, activeTab);
    } catch {
      // Ignore storage errors
    }
  }, [activeTab, tabHydrated]);

  // Persist preview panel toggle
  useEffect(() => {
    if (!tabHydrated) return;
    try {
      window.localStorage.setItem(
        PREVIEW_STORAGE_KEY,
        JSON.stringify({ show: showPreview, target: previewTarget })
      );
    } catch {
      // Ignore storage errors
    }
  }, [showPreview, previewTarget, tabHydrated]);

  // Auto-switch controller view ONLY when sequence.activePhase changes after initial load
  useEffect(() => {
    if (!tabHydrated) return;
    const livePhase = state?.sequence.activePhase;
    if (!livePhase) return;

    if (lastLivePhaseRef.current === null) {
      lastLivePhaseRef.current = livePhase;
      if (!hasSavedTab) {
        setActiveTab(livePhase);
      }
      return;
    }

    if (lastLivePhaseRef.current !== livePhase) {
      lastLivePhaseRef.current = livePhase;
      setActiveTab(livePhase);
    }
  }, [state?.sequence.activePhase, tabHydrated, hasSavedTab]);

  const copyUrl = async (key: string, path: string) => {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0D11] text-[#CBD5E1]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#38BDF8] border-t-transparent" />
          <p className="text-sm font-medium text-[#94A3B8]">
            Connecting to MLBB broadcast engine...
          </p>
        </div>
      </div>
    );
  }

  const activeMeta = activeTab === "roster" ? null : PHASE_META_MAP[activeTab];
  const livePhase = state.sequence.activePhase;
  const importedTeamsCount = state.roster?.teams?.length ?? 0;
  const previewSrc =
    previewTarget === "live" || !activeMeta
      ? "/overlay/live"
      : activeMeta.overlayPath;

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D11] text-[#F1F5F9] lg:h-screen lg:overflow-hidden">
      {/* Top Broadcast Control Header */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-400/15 bg-[#12161F]/95 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 lg:flex-nowrap">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
            >
              <Home className="h-4 w-4 text-[#94A3B8]" />
              <span>Hub</span>
            </Link>
            <h1 className="font-display truncate text-lg font-bold tracking-tight text-[#F1F5F9]">
              MLBB Broadcast Controller
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
            {/* Calm SSE Status Indicator */}
            <div
              role="status"
              aria-live="polite"
              title="Real-time SSE connection status"
              className="inline-flex items-center gap-2 text-[13px] font-medium"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  connected ? "bg-[#10B981]" : "bg-[#EF4444]"
                }`}
              />
              <span className={connected ? "text-[#CBD5E1]" : "text-[#EF4444]"}>
                {connected ? "SSE connected" : "SSE reconnecting"}
              </span>
            </div>

            {/* Consolidated Overlay URL Actions */}
            <div className="inline-flex items-center divide-x divide-slate-400/15 overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B]">
              <button
                type="button"
                onClick={() => void copyUrl("live", "/overlay/live")}
                title="Copy /overlay/live URL"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400/80"
              >
                {copiedKey === "live" ? (
                  <Check className="h-4 w-4 text-[#10B981]" />
                ) : (
                  <Copy className="h-4 w-4 text-[#94A3B8]" />
                )}
                <span>{copiedKey === "live" ? "Copied live" : "Copy live URL"}</span>
              </button>

              {activeMeta && (
                <button
                  type="button"
                  onClick={() => void copyUrl("phase", activeMeta.overlayPath)}
                  title={`Copy ${activeMeta.overlayPath} URL`}
                  className="hidden h-9 cursor-pointer items-center gap-1.5 px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400/80 sm:inline-flex"
                >
                  {copiedKey === "phase" ? (
                    <Check className="h-4 w-4 text-[#10B981]" />
                  ) : (
                    <Copy className="h-4 w-4 text-[#94A3B8]" />
                  )}
                  <span>
                    {copiedKey === "phase"
                      ? "Copied"
                      : `${activeMeta.shortLabel} URL`}
                  </span>
                </button>
              )}

              <Link
                href="/overlay/live"
                target="_blank"
                title="Open /overlay/live in a new tab"
                className="inline-flex h-9 items-center gap-1.5 px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400/80"
              >
                <ExternalLink className="h-4 w-4 text-[#94A3B8]" />
                <span>Open live</span>
              </Link>
            </div>

            {/* Live Preview Toggle */}
            <button
              type="button"
              aria-pressed={showPreview}
              onClick={() => setShowPreview((p) => !p)}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                showPreview
                  ? "border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25"
                  : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:border-slate-400/40 hover:bg-[#222A3A] hover:text-[#F1F5F9]"
              }`}
            >
              <Monitor className="h-4 w-4" />
              <span>{showPreview ? "Hide preview" : "Preview"}</span>
            </button>
          </div>
        </div>

        {/* Always-accessible Sequential Controller Bar */}
        <SequentialControllerBar
          sequence={state.sequence}
          onPrev={sequencePrev}
          onNext={sequenceNext}
          onGoto={sequenceGoto}
          onUpdateSequence={(next) => updateSection("sequence", next)}
        />
      </header>

      {error && (
        <div
          role="alert"
          className="shrink-0 border-b border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-2 text-sm text-[#FCA5A5]"
        >
          Sync warning: {error}
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row lg:overflow-hidden">
        {/* Left Sidebar: Setup + 8 Broadcast Phases */}
        <aside className="flex w-full shrink-0 flex-col border-b border-slate-400/15 bg-[#12161F] p-3 lg:w-60 lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="mb-1.5 px-2 text-[13px] font-medium text-[#94A3B8]">
            Setup
          </div>
          <nav aria-label="Setup navigation" className="mb-4">
            <button
              type="button"
              onClick={() => setActiveTab("roster")}
              aria-current={activeTab === "roster" ? "page" : undefined}
              className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-l-2 px-2.5 py-1.5 text-left text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                activeTab === "roster"
                  ? "border-l-[#38BDF8] bg-[#222A3A] text-[#F1F5F9]"
                  : "border-l-transparent text-[#CBD5E1] hover:bg-[#191F2B] hover:text-[#F1F5F9]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Users
                  className={`h-4 w-4 shrink-0 ${
                    activeTab === "roster" ? "text-[#38BDF8]" : "text-[#94A3B8]"
                  }`}
                />
                <span className="truncate">Team import</span>
              </span>
              {importedTeamsCount > 0 && (
                <span className="shrink-0 text-[13px] font-medium tabular-nums text-[#94A3B8]">
                  {importedTeamsCount}
                </span>
              )}
            </button>
          </nav>

          <div className="mb-1.5 flex items-center justify-between px-2 text-[13px] font-medium text-[#94A3B8]">
            <span>Broadcast phases</span>
          </div>
          <nav
            aria-label="Broadcast phases"
            className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-1"
          >
            {PHASE_META_LIST.map((meta) => {
              const isSelected = activeTab === meta.phase;
              const isLive = livePhase === meta.phase;
              return (
                <button
                  key={meta.phase}
                  type="button"
                  onClick={() => setActiveTab(meta.phase)}
                  aria-current={isSelected ? "page" : undefined}
                  className={`flex min-h-[38px] cursor-pointer items-center justify-between gap-2 rounded-lg border-l-2 px-2.5 py-1.5 text-left text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                    isSelected
                      ? "border-l-[#38BDF8] bg-[#222A3A] text-[#F1F5F9]"
                      : "border-l-transparent text-[#CBD5E1] hover:bg-[#191F2B] hover:text-[#F1F5F9]"
                  }`}
                >
                  <span className="truncate">{meta.label}</span>
                  {isLive && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-[#10B981]">
                      <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                      <span>On air</span>
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Push viewed phase live shortcut if viewing a non-live phase */}
          {activeTab !== "roster" && activeTab !== livePhase && activeMeta && (
            <div className="mt-4 space-y-2.5 border-t border-slate-400/15 pt-3.5">
              <p className="text-[13px] leading-snug text-[#94A3B8]">
                Viewing{" "}
                <span className="font-semibold text-[#F1F5F9]">
                  {activeMeta.shortLabel}
                </span>{" "}
                while{" "}
                <span className="font-semibold text-[#10B981]">
                  {PHASE_META_MAP[livePhase].shortLabel}
                </span>{" "}
                is on air.
              </p>
              <button
                type="button"
                onClick={() => void sequenceGoto({ phase: activeTab })}
                className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-[#10B981]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
              >
                <Radio className="h-4 w-4" />
                <span>Switch {activeMeta.shortLabel} on air</span>
              </button>
            </div>
          )}
        </aside>

        {/* Active Phase Controller Content */}
        <main className="min-w-0 flex-1 space-y-4 bg-[#0B0D11] px-5 py-4 lg:min-h-0 lg:overflow-y-auto">
          {/* Collapsible 16:9 Live Preview */}
          {showPreview && (
            <section
              aria-label="Broadcast monitor preview"
              className="space-y-3 border-b border-slate-400/15 pb-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#F1F5F9]">
                    Broadcast monitor
                  </h2>
                  <span className="text-[13px] text-[#94A3B8]">
                    {previewSrc}
                  </span>
                </div>

                {/* Segmented Preview Source Toggle */}
                <div
                  role="tablist"
                  aria-label="Preview source"
                  className="inline-flex items-center rounded-lg border border-slate-400/25 bg-[#12161F] p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTarget === "live"}
                    onClick={() => setPreviewTarget("live")}
                    className={`h-8 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                      previewTarget === "live"
                        ? "bg-[#222A3A] text-[#F1F5F9]"
                        : "text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    On air (/overlay/live)
                  </button>
                  {activeMeta && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={previewTarget === "tab"}
                      onClick={() => setPreviewTarget("tab")}
                      className={`h-8 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                        previewTarget === "tab"
                          ? "bg-[#222A3A] text-[#F1F5F9]"
                          : "text-[#94A3B8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      Viewing ({activeMeta.overlayPath})
                    </button>
                  )}
                </div>
              </div>

              <LivePreviewFrame src={previewSrc} />
            </section>
          )}

          {/* Active Phase Title Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 pb-3">
            <div className="flex min-w-0 items-baseline gap-3">
              <h2 className="font-display shrink-0 text-lg font-bold tracking-tight text-[#F1F5F9]">
                {activeMeta ? activeMeta.label : "Team & roster import"}
              </h2>
              <p className="hidden truncate text-sm text-[#94A3B8] xl:block">
                {activeMeta
                  ? activeMeta.description
                  : "Import tournament teams, players, and logos from ZIP or CSV to fill broadcast tools."}
              </p>
            </div>
            {activeMeta && (
              <Link
                href={activeMeta.overlayPath}
                target="_blank"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
              >
                <ExternalLink className="h-4 w-4 text-[#94A3B8]" />
                <span>Open {activeMeta.overlayPath}</span>
              </Link>
            )}
          </div>

          {/* Render Active Controller */}
          {activeTab === "roster" && (
            <RosterImportController
              roster={state.roster}
              onRefresh={refresh}
              onGoToPhase={(phase) => setActiveTab(phase)}
              onReloadAssets={reloadAssets}
            />
          )}
          {activeTab === "draft" && (
            <DraftController
              draft={state.draft}
              fullState={state}
              assets={assets}
              onUpdate={(next) => updateSection("draft", next)}
              onReset={() => resetSection("draft")}
              onUpdateOtherSection={updateSection}
              onSequenceNext={sequenceNext}
              onReloadAssets={reloadAssets}
            />
          )}

          {activeTab === "postdraft" && (
            <PostDraftController
              postdraft={state.postdraft}
              draft={state.draft}
              assets={assets}
              onUpdate={(next) => updateSection("postdraft", next)}
              onReset={() => resetSection("postdraft")}
              onReloadAssets={reloadAssets}
            />
          )}

          {activeTab === "scoreboard" && (
            <ScoreboardController
              scoreboard={state.scoreboard}
              draft={state.draft}
              assets={assets}
              onUpdate={(next) => updateSection("scoreboard", next)}
              onReset={() => resetSection("scoreboard")}
              onReloadAssets={reloadAssets}
            />
          )}

          {activeTab === "postgame" && (
            <PostGameController
              postgame={state.postgame}
              fullState={state}
              assets={assets}
              onUpdate={(next) => updateSection("postgame", next)}
              onReset={() => resetSection("postgame")}
              onUpdateOtherSection={updateSection}
            />
          )}

          {activeTab === "mvp" && (
            <MvpController
              mvp={state.mvp}
              postgame={state.postgame}
              assets={assets}
              onUpdate={(next) => updateSection("mvp", next)}
              onReset={() => resetSection("mvp")}
              onReloadAssets={reloadAssets}
            />
          )}

          {activeTab === "highlight" && (
            <HighlightController
              highlight={state.highlight}
              assets={assets}
              onUpdate={(next) => updateSection("highlight", next)}
              onReset={() => resetSection("highlight")}
              onReloadAssets={reloadAssets}
            />
          )}

          {activeTab === "upcoming" && (
            <UpcomingController
              upcoming={state.upcoming}
              roster={state.roster}
              onUpdate={(next) => updateSection("upcoming", next)}
              onReset={() => resetSection("upcoming")}
              onReloadAssets={reloadAssets}
            />
          )}

          {activeTab === "schedule" && (
            <ScheduleController
              schedule={state.schedule}
              roster={state.roster}
              onUpdate={(next) => updateSection("schedule", next)}
              onReset={() => resetSection("schedule")}
              onReloadAssets={reloadAssets}
            />
          )}
        </main>
      </div>
    </div>
  );
}
