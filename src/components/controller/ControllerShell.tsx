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
      <div className="flex min-h-screen items-center justify-center bg-black text-[#E4E4E7]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent" />
          <p className="text-base font-semibold uppercase tracking-widest text-[#A1A1AA]">
            Connecting to MLBB Broadcast Engine...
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
    <div className="flex min-h-screen flex-col bg-black text-white lg:h-screen lg:overflow-hidden">
      {/* Top Broadcast Control Header */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-white/15 bg-black/95 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
            >
              <Home className="h-4 w-4" />
              Hub
            </Link>
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-display text-xl font-bold uppercase tracking-[0.08em] text-white">
                MLBB Broadcast Controller
              </h1>
              <span className="hidden text-sm text-[#949BA6] xl:inline">
                Real-Time SQLite + SSE
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* SSE Status Tag */}
            <div
              className={`inline-flex h-10 items-center rounded-md border border-l-2 bg-[#111111] px-3 text-sm font-bold uppercase tracking-wider ${
                connected
                  ? "border-white/15 border-l-emerald-500 text-white"
                  : "border-[#EF4444]/40 border-l-[#EF4444] text-[#EF4444]"
              }`}
            >
              {connected ? "SSE: Connected" : "SSE: Reconnecting"}
            </div>

            {/* Copy /overlay/live */}
            <button
              type="button"
              onClick={() => void copyUrl("live", "/overlay/live")}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/25 bg-[#111111] px-3 text-base font-semibold text-white hover:border-white/50 hover:bg-white/10 transition"
            >
              {copiedKey === "live" ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedKey === "live" ? "Copied!" : "Copy /overlay/live"}
            </button>

            {/* Copy current phase overlay */}
            {activeMeta && (
              <button
                type="button"
                onClick={() => void copyUrl("phase", activeMeta.overlayPath)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
              >
                {copiedKey === "phase" ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4 text-[#A1A1AA]" />
                )}
                {copiedKey === "phase"
                  ? "Copied!"
                  : `Copy ${activeMeta.overlayPath}`}
              </button>
            )}

            {/* Open Live Overlay */}
            <Link
              href="/overlay/live"
              target="_blank"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
            >
              <ExternalLink className="h-4 w-4" />
              Open Live
            </Link>

            {/* Collapsible Live Preview Toggle */}
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-base font-bold transition ${
                showPreview
                  ? "border-white bg-white text-black hover:bg-neutral-200"
                  : "border-white/15 bg-[#111111] text-[#E4E4E7] hover:border-white/40 hover:text-white"
              }`}
            >
              <Monitor className="h-4 w-4" />
              {showPreview ? "Hide Preview" : "Live Preview"}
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
        <div className="shrink-0 border-b border-[#EF4444]/40 bg-[#111111] px-5 py-2.5 text-base text-[#EF4444]">
          Sync Warning: {error}
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row lg:overflow-hidden">
        {/* Left Sidebar: Setup + 8 Broadcast Phases */}
        <aside className="flex w-full shrink-0 flex-col border-b border-white/15 bg-[#0A0A0A] p-2.5 lg:w-64 lg:overflow-hidden lg:border-b-0 lg:border-r">
          <div className="mb-1 px-2 text-sm font-bold uppercase tracking-widest text-[#A1A1AA]">
            SETUP
          </div>
          <nav className="mb-2.5">
            <button
              type="button"
              onClick={() => setActiveTab("roster")}
              className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-base font-semibold transition ${
                activeTab === "roster"
                  ? "border-white bg-white text-black"
                  : "border-transparent bg-[#111111] text-[#A1A1AA] hover:border-white/20 hover:text-white"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Users className="h-4 w-4 shrink-0" />
                <span className="truncate">Team Import</span>
              </span>
              {importedTeamsCount > 0 && (
                <span
                  className={`inline-flex shrink-0 items-center justify-center rounded-sm px-1.5 py-0.5 text-sm font-black ${
                    activeTab === "roster"
                      ? "bg-black text-white"
                      : "border border-white/15 bg-black text-white"
                  }`}
                >
                  {importedTeamsCount}
                </span>
              )}
            </button>
          </nav>

          <div className="mb-1 px-2 text-sm font-bold uppercase tracking-widest text-[#A1A1AA]">
            BROADCAST PHASES
          </div>
          <nav className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-1">
            {PHASE_META_LIST.map((meta) => {
              const isSelected = activeTab === meta.phase;
              const isLive = livePhase === meta.phase;
              return (
                <button
                  key={meta.phase}
                  type="button"
                  onClick={() => setActiveTab(meta.phase)}
                  className={`flex min-h-[38px] items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-base font-semibold transition ${
                    isSelected
                      ? "border-white bg-white text-black"
                      : "border-transparent bg-[#111111] text-[#A1A1AA] hover:border-white/20 hover:text-white"
                  }`}
                >
                  <span className="truncate">{meta.label}</span>
                  {isLive && (
                    <span
                      className={`inline-flex shrink-0 items-center rounded-sm px-1.5 py-0.5 text-sm font-black uppercase tracking-wider leading-none ${
                        isSelected
                          ? "bg-black text-white"
                          : "border border-white/25 bg-black text-white"
                      }`}
                    >
                      LIVE
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Push viewed phase live shortcut if viewing a non-live phase */}
          {activeTab !== "roster" && activeTab !== livePhase && activeMeta && (
            <div className="mt-2.5 rounded-lg border border-white/20 bg-[#111111] p-2.5 space-y-2">
              <p className="text-sm leading-snug text-[#E4E4E7]">
                Editing <strong className="text-white">{activeMeta.shortLabel}</strong> while{" "}
                <strong className="text-white">{PHASE_META_MAP[livePhase].shortLabel}</strong> is LIVE.
              </p>
              <button
                type="button"
                onClick={() => void sequenceGoto({ phase: activeTab })}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-white px-2.5 text-base font-bold text-black hover:bg-neutral-200 transition"
              >
                <Radio className="h-4 w-4" />
                Push {activeMeta.shortLabel} Live
              </button>
            </div>
          )}
        </aside>

        {/* Active Phase Controller Content */}
        <main className="min-w-0 flex-1 bg-black px-4 py-2.5 space-y-2.5 lg:min-h-0 lg:overflow-y-auto">
          {/* Collapsible 16:9 Live Preview */}
          {showPreview && (
            <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-display text-lg font-bold uppercase tracking-wider text-white">
                    Broadcast Monitor ({previewSrc})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewTarget("live")}
                    className={`min-h-[38px] rounded-md px-3 py-1.5 text-sm font-bold transition ${
                      previewTarget === "live"
                        ? "bg-white text-black"
                        : "border border-white/15 bg-[#111111] text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    /overlay/live
                  </button>
                  {activeMeta && (
                    <button
                      type="button"
                      onClick={() => setPreviewTarget("tab")}
                      className={`min-h-[38px] rounded-md px-3 py-1.5 text-sm font-bold transition ${
                        previewTarget === "tab"
                          ? "bg-white text-black"
                          : "border border-white/15 bg-[#111111] text-[#A1A1AA] hover:text-white"
                      }`}
                    >
                      {activeMeta.overlayPath}
                    </button>
                  )}
                </div>
              </div>
              <div className="relative w-full overflow-hidden rounded-lg border border-white/15 bg-black aspect-video max-h-[380px]">
                <iframe
                  key={previewSrc}
                  src={previewSrc}
                  title="Broadcast Overlay Preview"
                  className="pointer-events-none h-[1080px] w-[1920px] origin-top-left border-0"
                  style={{
                    transform: "scale(0.35)",
                  }}
                />
              </div>
            </div>
          )}

          {/* Active Phase Title Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2">
            <div className="flex min-w-0 items-baseline gap-3">
              <h2 className="font-display shrink-0 text-xl font-bold uppercase tracking-[0.08em] text-white">
                {activeMeta ? activeMeta.label : "Team & Roster Import"}
              </h2>
              <p className="hidden truncate text-base text-[#949BA6] xl:block">
                {activeMeta
                  ? activeMeta.description
                  : "Import tournament teams, players, and logos from ZIP or CSV, then auto-fill all MLBB broadcast tools."}
              </p>
            </div>
            {activeMeta && (
              <Link
                href={activeMeta.overlayPath}
                target="_blank"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 text-base font-semibold text-white hover:border-white/40 transition"
              >
                <ExternalLink className="h-4 w-4 text-[#A1A1AA]" />
                Open {activeMeta.overlayPath}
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
