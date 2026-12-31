"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Layers,
  Sliders,
} from "lucide-react";
import { PHASE_META_LIST } from "@/components/controller/types";

export default function BroadcastHubPage() {
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const handleCopy = async (path: string) => {
    const url =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPath(path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-6xl px-6 py-12 space-y-10">
        {/* Hero Header */}
        <section className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#0A0A0A] p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3.5 max-w-2xl">
              <p className="font-display text-sm font-semibold uppercase tracking-[0.22em] text-[#949BA6]">
                MLBB Esports Broadcast Suite
              </p>
              <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-white sm:text-4xl">
                Broadcast Control Hub
              </h1>
              <p className="text-lg leading-relaxed text-[#949BA6]">
                Real-time SQLite &amp; SSE broadcast production suite for Mobile
                Legends: Bang Bang. Run your entire tournament seamlessly using
                the <strong className="text-white">Sequential Controller</strong>{" "}
                and a single OBS Browser Source at{" "}
                <code className="rounded border border-white/15 bg-[#111111] px-2 py-0.5 text-base text-white">
                  /overlay/live
                </code>
                , or bind any of the 8 phase overlays individually.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col shrink-0">
              <Link
                href="/controller"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-[17px] font-black uppercase tracking-wider text-black hover:bg-neutral-200 transition"
              >
                <Sliders className="h-5 w-5" />
                Open Broadcast Controller
              </Link>
              <div className="flex items-center gap-2.5">
                <Link
                  href="/overlay/live"
                  target="_blank"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/25 bg-[#111111] px-4 py-2.5 text-base font-bold uppercase tracking-wider text-white hover:border-white/50 hover:bg-white/10 transition"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open /overlay/live
                </Link>
                <button
                  type="button"
                  onClick={() => void handleCopy("/overlay/live")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#111111] px-4 py-2.5 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
                >
                  {copiedPath === "/overlay/live" ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy URL
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Individual 8 OBS Browser Source Overlays */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Layers className="h-5 w-5 text-white" />
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.1em] text-white">
                Individual OBS Browser Sources (8 Phases)
              </h2>
            </div>
            <span className="text-sm sm:text-base text-[#949BA6]">
              Recommended OBS Canvas: 1920×1080 • Transparent Background
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PHASE_META_LIST.map((meta, index) => {
              const isCopied = copiedPath === meta.overlayPath;
              return (
                <div
                  key={meta.phase}
                  className="flex flex-col justify-between rounded-xl border border-white/15 bg-[#0A0A0A] p-5 transition hover:border-white/35"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded border px-2.5 py-0.5 text-sm font-bold uppercase tracking-wider ${meta.accentClass}`}
                      >
                        {index + 1}. {meta.shortLabel}
                      </span>
                      <span className="font-mono text-sm text-[#A1A1AA]">
                        {meta.resolution}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold tracking-wide text-white">
                      {meta.label}
                    </h3>
                    <p className="text-base leading-relaxed text-[#949BA6]">
                      {meta.description}
                    </p>
                  </div>

                  <div className="mt-5 space-y-2.5 border-t border-white/15 pt-3.5">
                    <div className="truncate rounded-md border border-white/10 bg-black px-2.5 py-1.5 font-mono text-sm text-[#E4E4E7]">
                      {meta.overlayPath}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(meta.overlayPath)}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-semibold text-white hover:border-white/40 hover:bg-white/10 transition"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-4 w-4 text-emerald-400" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            Copy OBS URL
                          </>
                        )}
                      </button>
                      <Link
                        href={meta.overlayPath}
                        target="_blank"
                        title={`Open ${meta.overlayPath}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/15 bg-black p-2 text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
