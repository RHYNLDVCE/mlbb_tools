"use client";

import React, { useEffect, useRef, useState } from "react";
import { OverlayViewport } from "@/components/overlays/OverlayViewport";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import {
  DEFAULT_HIGHLIGHT_STATE,
  resolvePlayerPhotoOrTeamLogo,
  sanitizeOverlayAssetUrl,
} from "@/lib/defaults";
import type { HighlightState } from "@/types/tournament";

export interface HighlightOverlayProps {
  data?: HighlightState;
}

function SafeImg({
  src,
  alt,
  className,
  fallbackSrc,
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackSrc?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  const cleanSrc = sanitizeOverlayAssetUrl(src);
  const cleanFallback = sanitizeOverlayAssetUrl(fallbackSrc);

  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
  }, [cleanSrc, cleanFallback]);

  const activeSrc =
    !failed && cleanSrc
      ? cleanSrc
      : !fallbackFailed && cleanFallback
        ? cleanFallback
        : null;

  if (!activeSrc) return null;

  return (
    <img
      src={activeSrc}
      alt={alt}
      className={className}
      onError={() => {
        if (!failed && cleanSrc) {
          setFailed(true);
        } else {
          setFallbackFailed(true);
        }
      }}
    />
  );
}

function resolveRuntimeMediaUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("/assets/highlights/")) {
    return `/api/media/highlights/${url.slice("/assets/highlights/".length)}`;
  }
  if (url.startsWith("/uploads/")) {
    return `/api/media/uploads/${url.slice("/uploads/".length)}`;
  }
  return url;
}

export function HighlightOverlay({ data }: HighlightOverlayProps) {
  const { state, patchSection } = useRealtimeState({ enabled: !data });
  const highlight = data ?? state?.highlight ?? DEFAULT_HIGHLIGHT_STATE;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [progress, setProgress] = useState(0);

  const videoUrl = resolveRuntimeMediaUrl(highlight.currentClip?.url);
  const hasVideoClip = Boolean(videoUrl);
  const isVideoMode = highlight.mode === "video" || hasVideoClip;

  // Sync video playback properties whenever highlight state changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !hasVideoClip) return;

    video.playbackRate = Number.isFinite(highlight.speed) && highlight.speed > 0 ? highlight.speed : 1;
    video.volume = 1;
    video.muted = Boolean(highlight.muted);

    if (highlight.active && highlight.playing) {
      const playPromise = video.play();
      if (playPromise) {
        playPromise.catch(() => {
          // Browser autoplay policy (e.g. regular Chrome tab without user gesture)
          // may block unmuted playback; start muted and unmute on first click/key
          if (!video.muted) {
            video.muted = true;
            video.play().catch(() => {});
            const unlockAudio = () => {
              if (!highlight.muted && videoRef.current) {
                videoRef.current.muted = false;
                videoRef.current.volume = 1;
              }
              window.removeEventListener("pointerdown", unlockAudio);
              window.removeEventListener("keydown", unlockAudio);
            };
            window.addEventListener("pointerdown", unlockAudio, { once: true });
            window.addEventListener("keydown", unlockAudio, { once: true });
          }
        });
      }
    } else {
      video.pause();
    }
  }, [
    hasVideoClip,
    highlight.active,
    highlight.playing,
    highlight.speed,
    highlight.muted,
    highlight.currentClip?.url,
    highlight.timestamp,
  ]);

  // Reset progress on clip change
  useEffect(() => {
    setProgress(0);
  }, [highlight.currentClip?.url, highlight.timestamp]);

  const handleVideoEnded = () => {
    setProgress(100);
    if (highlight.queue && highlight.queue.length > 0) {
      const [nextClip, ...restQueue] = highlight.queue;
      void patchSection("highlight", {
        currentClip: nextClip,
        queue: restQueue,
        playing: true,
        timestamp: Date.now(),
      });
    } else {
      void patchSection("highlight", {
        playing: false,
      });
    }
  };

  const nextClip = highlight.queue?.[0] ?? null;
  const isSlowMo = highlight.speed > 0 && highlight.speed !== 1;
  const spotlight = highlight.spotlight;
  const spotlightAccent =
    spotlight.side === "blue" ? "#3B82F6" : "#EF4444";
  const spotlightTeamLogo =
    spotlight.side === "blue"
      ? state?.draft?.blueTeam.logo
      : state?.draft?.redTeam.logo;
  const resolvedSpotlightPhoto = resolvePlayerPhotoOrTeamLogo(
    spotlight.playerPhoto,
    spotlightTeamLogo
  );

  return (
    <OverlayViewport>
      <div
        className={`relative h-[1080px] w-[1920px] overflow-hidden bg-transparent select-none transition-opacity duration-500 ${
          highlight.active
            ? "opacity-100"
            : "opacity-0 pointer-events-none"
        }`}
      >
        {/* STAGE: VIDEO OR SPOTLIGHT */}
        {isVideoMode && hasVideoClip ? (
          <video
            key={`${videoUrl}-${highlight.timestamp}`}
            ref={videoRef}
            src={videoUrl}
            className="h-full w-full bg-black object-cover"
            playsInline
            autoPlay={highlight.active && highlight.playing}
            muted={highlight.muted}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              if (el.duration && Number.isFinite(el.duration) && el.duration > 0) {
                setProgress(Math.min(100, (el.currentTime / el.duration) * 100));
              }
            }}
            onEnded={handleVideoEnded}
          />
        ) : (
          /* Broadcast Spotlight Stage over transparent canvas */
          <div className="relative flex h-full w-full items-center justify-between overflow-hidden bg-transparent px-20 text-white">
            <div className="relative z-10 mt-20 flex max-w-[980px] flex-col gap-6 border border-white/25 bg-[#0A0A0A]/95 p-10 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
              <div
                className="pointer-events-none absolute inset-y-0 left-0 w-[4px]"
                style={{ backgroundColor: spotlightAccent }}
              />
              <span className="inline-flex w-fit items-center gap-2 bg-white px-4 py-1.5 text-sm font-black uppercase tracking-[0.26em] text-black">
                {spotlight.statLabel || "HIGHLIGHT PLAY"}
              </span>
              <h2
                className="text-[104px] leading-[0.9] font-bold uppercase tracking-wide text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {spotlight.playerName || "PLAYER"}
              </h2>
              <div className="flex items-center gap-4 text-xl font-bold uppercase tracking-[0.24em] text-white/70">
                <span className="inline-flex items-center gap-2.5 text-white">
                  <span
                    className="h-4 w-[3px]"
                    style={{ backgroundColor: spotlightAccent }}
                  />
                  {spotlight.teamName || "TEAM"}
                </span>
                <span className="text-white/30">•</span>
                <span>{spotlight.hero || "HERO"}</span>
              </div>
              <div className="relative mt-2 inline-flex w-fit items-center overflow-hidden border border-white/25 bg-[#000000] px-8 py-4 text-[56px] leading-none font-bold tracking-wider text-white">
                <div
                  className="absolute inset-y-0 left-0 w-[3px]"
                  style={{ backgroundColor: spotlightAccent }}
                />
                <span style={{ fontFamily: "var(--font-display)" }}>
                  {spotlight.statValue || "CLUTCH MOMENT"}
                </span>
              </div>
              {spotlight.caption && (
                <p className="max-w-[780px] text-2xl font-medium leading-relaxed text-white/70">
                  {spotlight.caption}
                </p>
              )}
            </div>

            <div
              className={`relative z-10 flex h-full w-[680px] justify-center ${
                resolvedSpotlightPhoto.isTeamLogo ? "items-center p-12" : "items-end"
              }`}
            >
              <SafeImg
                src={resolvedSpotlightPhoto.src || spotlight.playerPhoto}
                fallbackSrc={spotlight.heroImg || "/assets/player/noplayer.png"}
                alt={spotlight.playerName}
                className={
                  resolvedSpotlightPhoto.isTeamLogo
                    ? "relative z-10 h-[440px] w-[440px] object-contain object-center drop-shadow-[0_12px_36px_rgba(0,0,0,0.9)]"
                    : "relative z-10 max-h-[900px] w-full object-contain object-bottom drop-shadow-[0_12px_36px_rgba(0,0,0,0.9)]"
                }
              />
            </div>
          </div>
        )}

        {/* Subtle top & bottom broadcast vignette (video mode only) */}
        {isVideoMode && hasVideoClip && (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-black/75 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 to-transparent" />
          </>
        )}

        {/* TOP-LEFT SKEWED BROADCAST BANNER */}
        <div className="absolute left-12 top-10 z-20 flex flex-col items-start gap-2">
          <div
            className="flex items-center gap-4 border border-white/25 border-l-[3px] border-l-[#EF4444] bg-[#0A0A0A]/95 px-7 py-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.75)]"
            style={{ transform: "skewX(-12deg)" }}
          >
            <div
              className="flex items-center gap-4"
              style={{ transform: "skewX(12deg)" }}
            >
              {/* Solid Broadcast REC Tag (10% Accent) */}
              <div className="bg-[#EF4444] px-3 py-1">
                <span className="text-xs font-black uppercase tracking-[0.24em] text-white">
                  REC
                </span>
              </div>

              <span
                className="text-[42px] leading-none font-bold uppercase tracking-[0.12em] text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {highlight.bannerText || "MATCH HIGHLIGHT"}
              </span>

              {isSlowMo && (
                <span className="bg-white px-3 py-1 text-xs font-black uppercase tracking-[0.2em] text-black">
                  {highlight.speed}X {highlight.speed < 1 ? "SLOW-MO" : "SPEED"}
                </span>
              )}

              {isVideoMode && hasVideoClip && !highlight.playing && (
                <span className="bg-white px-3 py-1 text-xs font-black uppercase tracking-[0.2em] text-black">
                  PAUSED
                </span>
              )}
            </div>
          </div>

          {/* Team Matchup Subbar */}
          {highlight.subText && (
            <div
              className="ml-3 border border-white/20 border-l-[3px] border-l-white bg-[#121212]/95 px-5 py-1.5"
              style={{ transform: "skewX(-12deg)" }}
            >
              <div
                className="text-sm font-bold uppercase tracking-[0.26em] text-white/85"
                style={{ transform: "skewX(12deg)" }}
              >
                {highlight.subText}
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM-RIGHT NEXT UP PLATE */}
        {nextClip && (
          <div className="absolute bottom-8 right-12 z-20 flex items-center gap-3 border border-white/25 border-l-[3px] border-l-white bg-[#0A0A0A]/95 px-6 py-3 shadow-2xl">
            <span className="bg-white px-2.5 py-0.5 text-[11px] font-black uppercase tracking-[0.22em] text-black">
              NEXT UP
            </span>
            <span
              className="max-w-[380px] truncate text-[28px] leading-none font-bold uppercase tracking-wider text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {nextClip.name || nextClip.filename}
            </span>
          </div>
        )}

        {/* BOTTOM CRISP PROGRESS BAR */}
        <div className="absolute inset-x-0 bottom-0 z-20 h-[5px] bg-white/15">
          <div
            className="h-full bg-white transition-[width] duration-200"
            style={{
              width: isVideoMode && hasVideoClip ? `${progress}%` : "100%",
            }}
          />
        </div>
      </div>
    </OverlayViewport>
  );
}
