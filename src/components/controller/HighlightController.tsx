"use client";

import React, { useRef, useState } from "react";
import {
  Eye,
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
    <div className="space-y-5">
      {/* Mode & Banner Settings */}
      <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                void onUpdate({
                  ...highlight,
                  mode: "video",
                  timestamp: Date.now(),
                })
              }
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-4 py-2 text-base font-semibold transition ${
                highlight.mode === "video"
                  ? "border-white bg-white text-black"
                  : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
              }`}
            >
              <Film className="h-4 w-4" />
              Video Replay Mode
            </button>
            <button
              type="button"
              onClick={() =>
                void onUpdate({
                  ...highlight,
                  mode: "spotlight",
                  active: true,
                  timestamp: Date.now(),
                })
              }
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-4 py-2 text-base font-semibold transition ${
                highlight.mode === "spotlight"
                  ? "border-white bg-white text-black"
                  : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
              }`}
            >
              <Sparkles className="h-4 w-4" />
              Spotlight Card Mode
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                void onUpdate({
                  ...highlight,
                  active: !highlight.active,
                  timestamp: Date.now(),
                })
              }
              className={`inline-flex min-h-[44px] items-center rounded-lg border px-4 py-2.5 text-[17px] font-semibold uppercase transition ${
                highlight.active
                  ? "border-white bg-white text-black"
                  : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
              }`}
            >
              Overlay: {highlight.active ? "ACTIVE" : "HIDDEN"}
            </button>
            <button
              type="button"
              onClick={() => void onReset()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Banner Text
            </label>
            <input
              type="text"
              value={highlight.bannerText}
              onChange={(e) =>
                void onUpdate({ ...highlight, bannerText: e.target.value })
              }
              className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base font-bold text-white"
            />
          </div>
          <div className="cursor-pointer" onClick={focusFieldControl}>
            <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Subtext (Match Info)
            </label>
            <input
              type="text"
              value={highlight.subText}
              onChange={(e) =>
                void onUpdate({ ...highlight, subText: e.target.value })
              }
              className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-[#E4E4E7]"
            />
          </div>
        </div>
      </div>

      {/* Video Replay Controls */}
      {highlight.mode === "video" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Transport & Playback */}
          <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 lg:col-span-5 space-y-4">
            <h3 className="text-lg font-semibold uppercase tracking-wider text-white">
              Playback Transport
            </h3>

            <div className="rounded-lg border border-white/15 bg-black p-4">
              <div className="text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Now Playing
              </div>
              <div className="mt-1 truncate text-xl font-bold text-white">
                {highlight.currentClip?.name || "No clip active"}
              </div>
              <div className="mt-1 text-sm text-[#A1A1AA]">
                Status:{" "}
                <span
                  className={
                    highlight.active && highlight.playing
                      ? "text-emerald-400 font-semibold"
                      : "text-[#A1A1AA]"
                  }
                >
                  {highlight.active
                    ? highlight.playing
                      ? `Playing (${highlight.speed}x)`
                      : "Paused"
                    : "Stopped"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handlePauseResume}
                disabled={!highlight.currentClip}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-[17px] font-semibold text-black hover:bg-neutral-200 disabled:opacity-40 transition"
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
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/25 bg-[#111111] px-3.5 py-2 text-base font-semibold text-white hover:border-white/50 disabled:opacity-40 transition"
              >
                <Play className="h-4 w-4" /> Play Queue
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
              >
                <SkipForward className="h-4 w-4" /> Next
              </button>
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444] transition"
              >
                <Square className="h-4 w-4" /> Stop
              </button>
            </div>

            {/* Speed & Mute */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Playback Speed
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdate({ ...highlight, muted: !highlight.muted })
                  }
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-base font-semibold transition ${
                    highlight.muted
                      ? "border-[#EF4444]/50 bg-[#111111] text-[#EF4444]"
                      : "border-white/15 bg-black text-white hover:border-white/40"
                  }`}
                >
                  {highlight.muted ? (
                    <>
                      <VolumeX className="h-4 w-4" /> Muted
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4" /> Audio ON
                    </>
                  )}
                </button>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => void onUpdate({ ...highlight, speed: spd })}
                    className={`min-h-[42px] rounded-lg border px-2 py-1.5 text-base font-bold transition ${
                      highlight.speed === spd
                        ? "border-white bg-white text-black"
                        : "border-white/15 bg-black text-[#A1A1AA] hover:border-white/40 hover:text-white"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            {/* Local Clip Preview Player */}
            <div className="space-y-2 border-t border-white/15 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Clip Preview (Controller Only)
                </span>
                {activePreviewClip && (
                  <span className="truncate max-w-[220px] text-xs font-mono text-white/75">
                    {activePreviewClip.name}
                  </span>
                )}
              </div>
              {activePreviewUrl ? (
                <div className="overflow-hidden rounded-lg border border-white/15 bg-black">
                  <video
                    key={activePreviewUrl}
                    src={activePreviewUrl}
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    className="aspect-video w-full bg-black object-contain"
                  />
                </div>
              ) : (
                <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed border-white/15 bg-black text-sm text-[#A1A1AA]">
                  Select a clip to preview before playing live
                </div>
              )}
            </div>

            {/* Queue */}
            <div className="space-y-2.5 border-t border-white/15 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Playback Queue ({highlight.queue.length})
                </span>
                {highlight.queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void onUpdate({ ...highlight, queue: [] })}
                    className="min-h-[42px] px-2 text-sm font-semibold text-[#EF4444] hover:underline"
                  >
                    Clear Queue
                  </button>
                )}
              </div>
              {highlight.queue.length === 0 ? (
                <p className="text-base text-[#A1A1AA]">
                  Queue is empty. Add clips from the library.
                </p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {highlight.queue.map((clip, idx) => (
                    <div
                      key={`${clip.id}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base"
                    >
                      <span className="truncate text-white">
                        {idx + 1}. {clip.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(idx)}
                        className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-md text-[#A1A1AA] hover:bg-white/5 hover:text-[#EF4444] transition"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Clip Library & Upload */}
          <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-semibold uppercase tracking-wider text-white">
                Highlight Clips Library ({clips.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onReloadAssets}
                  title="Scan highlights folder for newly saved OBS clips"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 bg-[#111111] px-3.5 py-2 text-base font-semibold text-white hover:border-white/50 hover:bg-white/10 transition"
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh Clips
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
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-[17px] font-semibold text-black hover:bg-neutral-200 disabled:opacity-50 transition"
                >
                  <Upload className="h-4 w-4" />
                  {uploading ? "Uploading..." : "Upload MP4 / WebM Clip"}
                </button>
              </div>
            </div>

            {uploadErr && <p className="text-base text-[#EF4444]">{uploadErr}</p>}

            {clips.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/15 bg-black py-12 text-center">
                <Film className="h-9 w-9 text-[#A1A1AA]" />
                <p className="mt-3 text-base font-medium text-[#E4E4E7]">
                  No replay clips found in public/assets/highlights/
                </p>
                <p className="mt-1 text-sm text-[#A1A1AA]">
                  Upload an MP4 or WebM clip above to start playing highlights.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[440px] overflow-y-auto">
                {clips.map((clip) => (
                  <div
                    key={clip.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/15 bg-black px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-base font-bold text-white">
                        {clip.name}
                      </div>
                      <div className="text-sm text-[#A1A1AA]">
                        {clip.filename}
                        {clip.size
                          ? ` • ${(clip.size / (1024 * 1024)).toFixed(1)} MB`
                          : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewClip(clip)}
                        title="Preview this clip in the controller before playing live"
                        className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 py-2 text-base font-semibold transition ${
                          activePreviewClip?.id === clip.id
                            ? "border-white bg-white/15 text-white"
                            : "border-white/15 bg-[#111111] text-[#E4E4E7] hover:border-white/40 hover:text-white"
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
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-base font-semibold text-black hover:bg-neutral-200 transition"
                      >
                        <Play className="h-4 w-4" /> Play
                      </button>
                      <button
                        type="button"
                        onClick={() => addToQueue(clip)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-white hover:border-white/40 transition"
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
                        title={
                          confirmDeleteId === clip.id
                            ? "Click again to permanently delete this clip"
                            : "Delete clip from server"
                        }
                        className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 py-2 text-base font-semibold disabled:opacity-50 transition ${
                          confirmDeleteId === clip.id
                            ? "border-[#EF4444] bg-[#EF4444] text-white hover:bg-[#DC2626]"
                            : "border-white/15 bg-[#111111] text-[#A1A1AA] hover:border-[#EF4444]/60 hover:text-[#EF4444]"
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
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Spotlight Mode Editor */
        <div className="rounded-xl border border-white/15 bg-[#0A0A0A] p-5 space-y-4">
          <h3 className="text-lg font-semibold uppercase tracking-wider text-white">
            Spotlight Highlight Card
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Player Name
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
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Team Name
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
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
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
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Stat Label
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
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Stat Value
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
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base font-bold text-white"
              />
            </div>
            <div className="cursor-pointer" onClick={focusFieldControl}>
              <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Player Photo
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

          <ImageUploadInput
            label="Custom Media / Screenshot URL (Optional)"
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
            <label className="mb-1.5 block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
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
              className="w-full rounded-lg border border-white/15 bg-black px-3.5 py-2.5 text-base text-[#E4E4E7]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
