"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Radio, Sliders } from "lucide-react";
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
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6 sm:py-10 space-y-8">
        {/* Workspace Header */}
        <header className="flex flex-col gap-5 border-b border-border-subtle pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2 max-w-[60ch]">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Broadcast Control Hub
            </h1>
            <p className="text-sm leading-relaxed text-foreground-secondary">
              Control Mobile Legends: Bang Bang tournament overlays in real time
              with the sequential controller, or add individual phase sources
              directly to OBS.
            </p>
          </div>

          <Link
            href="/controller"
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg bg-accent-primary px-5 py-2.5 text-sm font-semibold text-[#0B0D11] hover:bg-sky-300 transition-colors duration-150 ease-out"
          >
            <Sliders className="h-4 w-4" aria-hidden="true" />
            Open Broadcast Controller
          </Link>
        </header>

        {/* Unified Live Overlay Strip */}
        <section
          aria-label="Unified live overlay"
          className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-surface-1 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-accent-primary">
              <Radio className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                Unified live overlay
              </h2>
              <p className="text-sm text-foreground-muted">
                Single OBS Browser Source that follows the active phase from the
                controller automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
            <span className="text-sm font-medium tabular-nums text-foreground-secondary pr-1">
              /overlay/live
            </span>
            <button
              type="button"
              onClick={() => void handleCopy("/overlay/live")}
              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg border border-border-default bg-surface-2 px-3.5 py-2 text-sm font-medium text-foreground hover:border-border-strong hover:bg-surface-3 transition-colors duration-150 ease-out"
            >
              {copiedPath === "/overlay/live" ? (
                <>
                  <Check
                    className="h-4 w-4 text-accent-live"
                    aria-hidden="true"
                  />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy URL
                </>
              )}
            </button>
            <Link
              href="/overlay/live"
              target="_blank"
              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg border border-border-default bg-surface-2 px-3.5 py-2 text-sm font-medium text-foreground hover:border-border-strong hover:bg-surface-3 transition-colors duration-150 ease-out"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Open
            </Link>
          </div>
        </section>

        {/* Individual 8 Phase OBS Browser Sources */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
              OBS browser sources
            </h2>
            <p className="text-[13px] tabular-nums text-foreground-muted">
              Canvas 1920×1080, transparent background
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {PHASE_META_LIST.map((meta) => {
              const isCopied = copiedPath === meta.overlayPath;
              return (
                <article
                  key={meta.phase}
                  className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface-1 p-4 hover:border-border-default transition-colors duration-150 ease-out"
                >
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-semibold tracking-tight text-foreground">
                        {meta.label}
                      </h3>
                      <span className="shrink-0 text-[13px] tabular-nums text-foreground-muted">
                        {meta.resolution}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground-secondary">
                      {meta.description}
                    </p>
                  </div>

                  <div className="mt-4 space-y-3 border-t border-border-subtle pt-3.5">
                    <p className="truncate text-[13px] font-medium tabular-nums text-foreground-muted">
                      {meta.overlayPath}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(meta.overlayPath)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-lg border border-border-default bg-surface-2 px-3 py-2 text-sm font-medium text-foreground hover:border-border-strong hover:bg-surface-3 transition-colors duration-150 ease-out"
                      >
                        {isCopied ? (
                          <>
                            <Check
                              className="h-4 w-4 text-accent-live"
                              aria-hidden="true"
                            />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                            Copy URL
                          </>
                        )}
                      </button>
                      <Link
                        href={meta.overlayPath}
                        target="_blank"
                        aria-label={`Open ${meta.label} overlay`}
                        title={`Open ${meta.overlayPath}`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-border-default bg-surface-2 p-2 text-foreground-secondary hover:border-border-strong hover:bg-surface-3 hover:text-foreground transition-colors duration-150 ease-out"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
