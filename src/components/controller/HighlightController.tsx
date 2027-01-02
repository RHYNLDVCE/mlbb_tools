"use client";

import React, { useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  Film,
  ListPlus,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  AssetsManifest,
  HighlightClip,
  HighlightState,
} from "@/types/tournament";
import {
  focusFieldControl,
  HeroPickerButton,
  ImageUploadInput,
  PlayerPhotoPicker,
} from "./AssetPicker";
import { uploadAssetFile } from "./types";

interface HighlightControllerProps {
  highlight: HighlightState;
  assets: AssetsManifest | null;
  onUpdate: (next: HighlightState) => Promise<unknown>;
  onReset: () => Promise<unknown>;
  onReloadAssets: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const INPUT_CLASS =
  "min-h-[38px] w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70";

export function HighlightController({
  highlight,
  assets,
  onUpdate,
  onReset,
  onReloadAssets,
}: HighlightControllerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [previewClip, setPreviewClip] = useState<HighlightClip | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const clips = assets?.highlights ?? [];
  const heroes = assets?.heroes ?? [];

  const activePreviewClip = previewClip ?? highlight.currentClip ?? clips[0] ?? null;
  const activePreviewUrl = activePreviewClip?.url
    ? activePreviewClip.url.startsWith("/assets/highlights/")
      ? `/api/media/highlights/${activePreviewClip.url.slice("/assets/highlights/".length)}`
      : activePreviewClip.url.startsWith("/uploads/")
        ? `/api/media/uploads/${activePreviewClip.url.slice("/uploads/".length)}`
        : activePreviewClip.url
    : "";

  const handleUploadClip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadErr(null);
    try {
      await uploadAssetFile(file, "highlight");
      onReloadAssets();
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const playClipNow = (clip: HighlightClip) => {
    void onUpdate({
      ...highlight,
      active: true,
      mode: "video",
      playing: true,
      currentClip: clip,
      timestamp: Date.now(),
    });
  };

  const addToQueue = (clip: HighlightClip) => {
    void onUpdate({
      ...highlight,
      queue: [...highlight.queue, { ...clip, id: `${clip.id}-${Date.now()}` }],
    });
  };

  const removeFromQueue = (idx: number) => {
    const nextQ = highlight.queue.filter((_, i) => i !== idx);
    void onUpdate({ ...highlight, queue: nextQ });
  };

  const handlePlayQueue = () => {
    if (highlight.queue.length === 0) return;
    const [first, ...rest] = highlight.queue;
    void onUpdate({
      ...highlight,
      active: true,
      mode: "video",
      playing: true,
      currentClip: first,
      queue: rest,
      timestamp: Date.now(),
    });
  };

  const handleNext = () => {
    if (highlight.queue.length === 0) {
      void onUpdate({
        ...highlight,
        active: false,
        playing: false,
        currentClip: null,
        timestamp: Date.now(),
      });
      return;
    }
    const [nextClip, ...rest] = highlight.queue;
    void onUpdate({
      ...highlight,
      active: true,
      mode: "video",
      playing: true,
      currentClip: nextClip,
      queue: rest,
      timestamp: Date.now(),
    });
  };

  const handlePauseResume = () => {
    void onUpdate({
      ...highlight,
      playing: !highlight.playing,
      timestamp: Date.now(),
    });
  };

  const handleStop = () => {
    void onUpdate({
      ...highlight,
      active: false,
      playing: false,
      currentClip: null,
      timestamp: Date.now(),
    });
  };

  const handleDeleteClip = async (clip: HighlightClip) => {
    if (confirmDeleteId !== clip.id) {
      setConfirmDeleteId(clip.id);
      return;
    }

    setDeletingId(clip.id);
    setUploadErr(null);
    try {
      const bucket = clip.source === "upload" ? "uploads" : "highlights";
      const res = await fetch(
        `/api/media/${bucket}/${encodeURIComponent(clip.filename)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `Delete failed (HTTP ${res.status})`);
      }

      if (previewClip?.id === clip.id) {
        setPreviewClip(null);
      }

      const isCurrent =
        highlight.currentClip?.filename === clip.filename &&
        highlight.currentClip?.source === clip.source;
      const nextQueue = highlight.queue.filter(
        (q) => !(q.filename === clip.filename && q.source === clip.source)
      );

      if (isCurrent || nextQueue.length !== highlight.queue.length) {
        await onUpdate({
          ...highlight,
          ...(isCurrent
            ? { active: false, playing: false, currentClip: null }
            : {}),
          queue: nextQueue,
          timestamp: Date.now(),
        });
      }

      onReloadAssets();
    } catch (err) {
      setUploadErr(
        err instanceof Error ? err.message : "Failed to delete clip"
      );
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Mode & Banner Settings */}
      <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 pb-4">
          {/* Connected Mode Segmented Control */}
          <div
            role="group"
            aria-label="Highlight mode"
            className="inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B] p-1"
          >
            <button
              type="button"
              aria-pressed={highlight.mode === "video"}
              onClick={() =>
                void onUpdate({
                  ...highlight,
                  mode: "video",
                  timestamp: Date.now(),
                })
              }
              className={`inline-flex min-h-[34px] items-center gap-2 rounded-md border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                highlight.mode === "video"
                  ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                  : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              <Film className="h-4 w-4" />
              Video replay
            </button>
            <button
              type="button"
              aria-pressed={highlight.mode === "spotlight"}
              onClick={() =>
                void onUpdate({
                  ...highlight,
                  mode: "spotlight",
                  active: true,
                  timestamp: Date.now(),
                })
              }
              className={`inline-flex min-h-[34px] items-center gap-2 rounded-md border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                highlight.mode === "spotlight"
                  ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                  : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              <Sparkles className="h-4 w-4" />
              Spotlight card
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Connected Overlay Active Toggle */}
            <div
              role="group"
              aria-label="Highlight overlay visibility"
              className="inline-flex rounded-lg border border-slate-400/25 bg-[#191F2B] p-1"
            >
              <button
                type="button"
                aria-pressed={highlight.active}
                onClick={() =>
                  void onUpdate({
                    ...highlight,
                    active: true,
                    timestamp: Date.now(),
                  })
                }
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border px-3 py-1 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  highlight.active
                    ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                    : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                }`}
              >
                <Eye className="h-4 w-4" />
                Overlay active
              </button>
              <button
                type="button"
                aria-pressed={!highlight.active}
                onClick={() =>
                  void onUpdate({
                    ...highlight,
                    active: false,
                    timestamp: Date.now(),
                  })
                }
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border px-3 py-1 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                  !highlight.active
                    ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                    : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                }`}
              >
                <EyeOff className="h-4 w-4" />
                Hidden
              </button>
            </div>

            <button
              type="button"
              onClick={() => void onReset()}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
              Banner text
            </label>
            <input
              type="text"
              value={highlight.bannerText}
              onChange={(e) =>
                void onUpdate({ ...highlight, bannerText: e.target.value })
              }
              className={`${INPUT_CLASS} font-semibold`}
            />
          </div>
          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
              Subtext (match info)
            </label>
            <input
              type="text"
              value={highlight.subText}
              onChange={(e) =>
                void onUpdate({ ...highlight, subText: e.target.value })
              }
              className={`${INPUT_CLASS} text-[#CBD5E1]`}
            />
          </div>
        </div>
      </section>

      {/* Video Replay Controls */}
      {highlight.mode === "video" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Transport & Playback */}
          <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 lg:col-span-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
                Playback transport
              </h3>
              <span
                className={`text-[13px] font-medium tabular-nums ${
                  highlight.active && highlight.playing
                    ? "text-emerald-400"
                    : highlight.active
                      ? "text-amber-300"
                      : "text-[#94A3B8]"
                }`}
              >
                {highlight.active
                  ? highlight.playing
                    ? `Playing (${highlight.speed}x)`
                    : "Paused"
                  : "Stopped"}
              </span>
            </div>

            {/* Now Playing */}
            <div className="border-t border-slate-400/15 pt-4 space-y-1">
              <div className="text-[13px] font-medium text-[#94A3B8]">
                Now playing
              </div>
              <div className="truncate text-sm font-semibold text-[#F1F5F9]">
                {highlight.currentClip?.name || "No clip active"}
              </div>
            </div>

            {/* Transport Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePauseResume}
                disabled={!highlight.currentClip}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#F1F5F9] px-3.5 py-2 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-white disabled:opacity-40 ${FOCUS_RING}`}
              >
                {highlight.playing ? (
                  <>
                    <Pause className="h-4 w-4" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Resume
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handlePlayQueue}
                disabled={highlight.queue.length === 0}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:opacity-40 ${FOCUS_RING}`}
              >
                <Play className="h-4 w-4" /> Play queue
              </button>
              <button
                type="button"
                onClick={handleNext}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
              >
                <SkipForward className="h-4 w-4" /> Next
              </button>
              <button
                type="button"
                onClick={handleStop}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
              >
                <Square className="h-4 w-4" /> Stop
              </button>
            </div>

            {/* Speed & Mute */}
            <div className="space-y-2.5 border-t border-slate-400/15 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#94A3B8]">
                  Playback speed
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdate({ ...highlight, muted: !highlight.muted })
                  }
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                    highlight.muted
                      ? "border-red-500/35 bg-red-500/10 text-red-300"
                      : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                  }`}
                >
                  {highlight.muted ? (
                    <>
                      <VolumeX className="h-4 w-4" /> Muted
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4" /> Audio on
                    </>
                  )}
                </button>
              </div>
              <div
                role="group"
                aria-label="Playback speed"
                className="grid grid-cols-6 rounded-lg border border-slate-400/25 bg-[#191F2B] p-1"
              >
                {SPEEDS.map((spd) => {
                  const isSelected = highlight.speed === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => void onUpdate({ ...highlight, speed: spd })}
                      className={`min-h-[32px] rounded-md border px-1.5 py-1 text-sm font-medium tabular-nums transition-colors duration-150 ease-out ${FOCUS_RING} ${
                        isSelected
                          ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                          : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      {spd}x
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Local Clip Preview Player */}
            <div className="space-y-2 border-t border-slate-400/15 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#94A3B8]">
                  Clip preview (controller only)
                </span>
                {activePreviewClip && (
                  <span className="max-w-[200px] truncate text-[13px] text-[#CBD5E1]">
                    {activePreviewClip.name}
                  </span>
                )}
              </div>
              {activePreviewUrl ? (
                <div className="overflow-hidden rounded-lg border border-slate-400/15 bg-[#0B0D11]">
                  <video
                    key={activePreviewUrl}
                    src={activePreviewUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="aspect-video w-full bg-[#0B0D11] object-contain"
                  />
                </div>
              ) : (
                <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed border-slate-400/25 bg-[#0B0D11] px-4 text-center text-sm text-[#94A3B8]">
                  Select a clip to preview before playing live
                </div>
              )}
            </div>

            {/* Queue */}
            <div className="space-y-2.5 border-t border-slate-400/15 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium tabular-nums text-[#94A3B8]">
                  Playback queue ({highlight.queue.length})
                </span>
                {highlight.queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void onUpdate({ ...highlight, queue: [] })}
                    className={`rounded-md px-2 py-1 text-[13px] font-medium text-red-300 transition-colors duration-150 ease-out hover:bg-red-500/10 ${FOCUS_RING}`}
                  >
                    Clear queue
                  </button>
                )}
              </div>
              {highlight.queue.length === 0 ? (
                <p className="text-sm text-[#94A3B8]">
                  Queue is empty. Add clips from the library.
                </p>
              ) : (
                <div className="max-h-52 divide-y divide-slate-400/15 overflow-y-auto border-t border-slate-400/15">
                  {highlight.queue.map((clip, idx) => (
                    <div
                      key={`${clip.id}-${idx}`}
                      className="flex items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span className="truncate tabular-nums text-[#F1F5F9]">
                        <span className="mr-1.5 text-[#94A3B8]">{idx + 1}.</span>
                        {clip.name}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${clip.name} from queue`}
                        onClick={() => removeFromQueue(idx)}
                        className={`flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-red-500/10 hover:text-red-300 ${FOCUS_RING}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Clip Library & Upload */}
          <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 pb-4">
              <h3 className="font-display text-lg font-semibold tracking-tight tabular-nums text-[#F1F5F9]">
                Highlight clips library ({clips.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onReloadAssets}
                  title="Scan highlights folder for newly saved OBS clips"
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh clips
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  className="hidden"
                  onChange={handleUploadClip}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#F1F5F9] px-3.5 py-2 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-white disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <Upload className="h-4 w-4" />
                  {uploading ? "Uploading..." : "Upload MP4 / WebM clip"}
                </button>
              </div>
            </div>

            {uploadErr && (
              <p role="alert" className="text-sm font-medium text-red-400">
                {uploadErr}
              </p>
            )}

            {clips.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-400/25 bg-[#0B0D11]/60 py-12 px-4 text-center">
                <Film className="h-8 w-8 text-[#94A3B8]" />
                <p className="mt-3 text-sm font-medium text-[#CBD5E1]">
                  No replay clips found in public/assets/highlights/
                </p>
                <p className="mt-1 text-[13px] text-[#94A3B8]">
                  Upload an MP4 or WebM clip above to start playing highlights.
                </p>
              </div>
            ) : (
              <div className="max-h-[540px] divide-y divide-slate-400/15 overflow-y-auto">
                {clips.map((clip) => {
                  const isPreviewing = activePreviewClip?.id === clip.id;
                  const isPlayingNow =
                    highlight.currentClip?.filename === clip.filename &&
                    highlight.currentClip?.source === clip.source &&
                    highlight.active;
                  return (
                    <div
                      key={clip.id}
                      className={`flex flex-wrap items-center justify-between gap-3 py-3 px-2 transition-colors duration-150 ease-out ${
                        isPlayingNow
                          ? "bg-[#191F2B]/70"
                          : "hover:bg-[#191F2B]/50"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[#F1F5F9]">
                          {clip.name}
                        </div>
                        <div className="truncate text-[13px] tabular-nums text-[#94A3B8]">
                          {clip.filename}
                          {clip.size
                            ? ` · ${(clip.size / (1024 * 1024)).toFixed(1)} MB`
                            : ""}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewClip(clip)}
                          title="Preview this clip in the controller before playing live"
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${FOCUS_RING} ${
                            isPreviewing
                              ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                              : "border-slate-400/25 bg-[#191F2B] text-[#CBD5E1] hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                          }`}
                        >
                          <Eye className="h-4 w-4" /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewClip(clip);
                            playClipNow(clip);
                          }}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300/35 bg-[#222A3A] px-3 py-1.5 text-sm font-semibold text-[#F1F5F9] transition-colors duration-150 ease-out hover:bg-[#F1F5F9] hover:text-[#0B0D11] ${FOCUS_RING}`}
                        >
                          <Play className="h-4 w-4" /> Play
                        </button>
                        <button
                          type="button"
                          onClick={() => addToQueue(clip)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-2.5 py-1.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] ${FOCUS_RING}`}
                        >
                          <ListPlus className="h-4 w-4" /> Queue
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === clip.id}
                          onClick={() => void handleDeleteClip(clip)}
                          onBlur={() => {
                            if (confirmDeleteId === clip.id) {
                              setConfirmDeleteId(null);
                            }
                          }}
                          aria-label={
                            confirmDeleteId === clip.id
                              ? `Confirm delete ${clip.name}`
                              : `Delete ${clip.name}`
                          }
                          title={
                            confirmDeleteId === clip.id
                              ? "Click again to permanently delete this clip"
                              : "Delete clip from server"
                          }
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-medium disabled:opacity-50 transition-colors duration-150 ease-out ${FOCUS_RING} ${
                            confirmDeleteId === clip.id
                              ? "border-red-500 bg-red-500 text-white hover:bg-red-600"
                              : "border-slate-400/25 bg-[#191F2B] text-[#94A3B8] hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                          }`}
                        >
                          <Trash2 className="h-4 w-4" />
                          {deletingId === clip.id
                            ? "Deleting..."
                            : confirmDeleteId === clip.id
                              ? "Confirm?"
                              : ""}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Spotlight Mode Editor */
        <section className="rounded-xl border border-slate-400/15 bg-[#12161F] p-5 space-y-5">
          <h3 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
            Spotlight highlight card
          </h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Player name
              </label>
              <input
                type="text"
                value={highlight.spotlight.playerName}
                onChange={(e) =>
                  void onUpdate({
                    ...highlight,
                    spotlight: {
                      ...highlight.spotlight,
                      playerName: e.target.value,
                    },
                  })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Team name
              </label>
              <input
                type="text"
                value={highlight.spotlight.teamName}
                onChange={(e) =>
                  void onUpdate({
                    ...highlight,
                    spotlight: {
                      ...highlight.spotlight,
                      teamName: e.target.value,
                    },
                  })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Hero
              </label>
              <HeroPickerButton
                heroes={heroes}
                selectedHero={highlight.spotlight.hero}
                selectedImg={highlight.spotlight.heroImg}
                onSelect={(h) =>
                  void onUpdate({
                    ...highlight,
                    spotlight: {
                      ...highlight.spotlight,
                      hero: h.name,
                      heroImg: h.img,
                    },
                  })
                }
                size="sm"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Stat label
              </label>
              <input
                type="text"
                value={highlight.spotlight.statLabel}
                onChange={(e) =>
                  void onUpdate({
                    ...highlight,
                    spotlight: {
                      ...highlight.spotlight,
                      statLabel: e.target.value,
                    },
                  })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Stat value
              </label>
              <input
                type="text"
                value={highlight.spotlight.statValue}
                onChange={(e) =>
                  void onUpdate({
                    ...highlight,
                    spotlight: {
                      ...highlight.spotlight,
                      statValue: e.target.value,
                    },
                  })
                }
                className={`${INPUT_CLASS} tabular-nums font-semibold`}
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Player photo
              </label>
              <PlayerPhotoPicker
                assets={assets}
                value={highlight.spotlight.playerPhoto}
                onChange={(url) =>
                  void onUpdate({
                    ...highlight,
                    spotlight: { ...highlight.spotlight, playerPhoto: url },
                  })
                }
                onUploaded={onReloadAssets}
              />
            </div>
          </div>

          <div className="border-t border-slate-400/15 pt-4 space-y-4">
            <ImageUploadInput
              label="Custom media / screenshot URL (optional)"
              value={highlight.spotlight.mediaUrl}
              onChange={(url) =>
                void onUpdate({
                  ...highlight,
                  spotlight: { ...highlight.spotlight, mediaUrl: url },
                })
              }
              category="highlight"
              onUploaded={onReloadAssets}
            />

            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-[13px] font-medium text-[#94A3B8]">
                Caption
              </label>
              <textarea
                rows={3}
                value={highlight.spotlight.caption}
                onChange={(e) =>
                  void onUpdate({
                    ...highlight,
                    spotlight: {
                      ...highlight.spotlight,
                      caption: e.target.value,
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 py-2 text-sm text-[#CBD5E1] transition-colors duration-150 ease-out hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
