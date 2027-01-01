"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  AssetsManifest,
  FullState,
  PhaseType,
  StateSection,
} from "@/types/tournament";

const CHANNEL_NAME = "mlbb:state-sync:v2";
const POLL_INTERVAL_MS = 400;

type SyncMessage = {
  type: "state_update";
  state: FullState;
  version: string | null;
  serverClockOffsetMs: number;
};

let serverClockOffsetMs = 0;

/**
 * Returns the current timestamp adjusted to the server's clock so countdown and
 * match timers stay synchronized even when laptops have clock skew.
 */
export function getServerNow(): number {
  return Date.now() + serverClockOffsetMs;
}

function updateServerClockFromHeaders(headers: Headers) {
  const serverTimeHeader = headers.get("x-server-time");
  if (serverTimeHeader) {
    const parsed = Number.parseInt(serverTimeHeader, 10);
    if (Number.isFinite(parsed)) {
      serverClockOffsetMs = parsed - Date.now();
      return;
    }
  }
  const dateHeader = headers.get("date");
  if (dateHeader) {
    const parsed = Date.parse(dateHeader);
    if (Number.isFinite(parsed)) {
      serverClockOffsetMs = parsed - Date.now();
    }
  }
}

/**
 * Singleton realtime store using lightweight version-checked HTTP polling
 * (304 Not Modified when unchanged) + BroadcastChannel tab sharing.
 *
 * Unlike persistent HTTP/1.1 SSE streams, short-lived versioned polls never
 * occupy Chromium/OBS CEF's 6-connection-per-host limit, ensuring hero images,
 * team logos, and new tabs always load immediately without needing a refresh.
 */
class RealtimeStore {
  state: FullState | null = null;
  connected = false;
  error: string | null = null;
  lastUpdated: number | null = null;

  private version: string | null = null;
  private bootId: string | null = null;
  private listeners = new Set<() => void>();
  private started = false;
  private inFlight = false;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private channel: BroadcastChannel | null = null;

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.start();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stop();
      }
    };
  }

  private emit() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  setSectionLocal<K extends StateSection>(section: K, value: FullState[K]) {
    if (!this.state) return;
    this.state = { ...this.state, [section]: value };
    this.lastUpdated = Date.now();
    this.emit();
    this.broadcastSnapshot();
  }

  private broadcastSnapshot() {
    if (!this.state || !this.channel) return;
    try {
      const msg: SyncMessage = {
        type: "state_update",
        state: this.state,
        version: this.version,
        serverClockOffsetMs,
      };
      this.channel.postMessage(msg);
    } catch {
      // Ignore closed channel errors
    }
  }

  async refresh(forceFull = false): Promise<void> {
    if (this.inFlight && !forceFull) return;
    this.inFlight = true;
    try {
      const query =
        !forceFull && this.version && this.state
          ? `?v=${encodeURIComponent(this.version)}`
          : "";
      const res = await fetch(`/api/state${query}`, { cache: "no-store" });
      updateServerClockFromHeaders(res.headers);

      // Automatically reload OBS overlay pages when the server container restarts/rebuilds
      // so OBS never stays stuck running an outdated cached JS bundle.
      const nextBootId = res.headers.get("x-server-boot-id");
      if (nextBootId) {
        if (
          this.bootId &&
          this.bootId !== nextBootId &&
          typeof window !== "undefined" &&
          window.location.pathname.startsWith("/overlay")
        ) {
          this.bootId = nextBootId;
          window.location.reload();
          return;
        }
        this.bootId = nextBootId;
      }

      if (res.status === 304) {
        if (!this.connected || this.error) {
          this.connected = true;
          this.error = null;
          this.emit();
        }
        return;
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const nextVersion = res.headers.get("x-state-version");
      const data = (await res.json()) as FullState;
      this.state = data;
      if (nextVersion) this.version = nextVersion;
      this.connected = true;
      this.lastUpdated = Date.now();
      this.error = null;
      this.emit();
      this.broadcastSnapshot();
    } catch (err) {
      this.connected = false;
      this.error = err instanceof Error ? err.message : "Failed to fetch state";
      this.emit();
    } finally {
      this.inFlight = false;
    }
  }

  private scheduleNextPoll() {
    if (!this.started) return;
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = setTimeout(async () => {
      if (!this.started) return;
      await this.refresh(false);
      this.scheduleNextPoll();
    }, POLL_INTERVAL_MS);
  }

  private start() {
    if (this.started || typeof window === "undefined") return;
    this.started = true;

    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event: MessageEvent<SyncMessage>) => {
          const msg = event.data;
          if (!msg || msg.type !== "state_update" || !msg.state) return;
          if (typeof msg.serverClockOffsetMs === "number") {
            serverClockOffsetMs = msg.serverClockOffsetMs;
          }
          if (msg.version && msg.version === this.version && this.state) {
            return;
          }
          this.state = msg.state;
          if (msg.version) this.version = msg.version;
          this.connected = true;
          this.lastUpdated = Date.now();
          this.error = null;
          this.emit();
        };
      } catch {
        this.channel = null;
      }
    }

    void this.refresh(true).then(() => {
      this.scheduleNextPoll();
    });
  }

  private stop() {
    if (!this.started) return;
    this.started = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore close errors
      }
      this.channel = null;
    }
  }
}

const realtimeStore = new RealtimeStore();

export interface UseRealtimeStateOptions {
  /**
   * Set to false when a component already receives state via props (e.g. child
   * overlays inside /overlay/live) so it does not trigger unnecessary fetches
   * or subscriptions.
   */
  enabled?: boolean;
}

export interface UseRealtimeStateResult {
  state: FullState | null;
  connected: boolean;
  error: string | null;
  lastUpdated: number | null;
  updateSection: <K extends StateSection>(
    section: K,
    next: FullState[K] | ((prev: FullState[K]) => FullState[K])
  ) => Promise<FullState[K] | null>;
  patchSection: <K extends StateSection>(
    section: K,
    partial: Partial<FullState[K]>
  ) => Promise<FullState[K] | null>;
  resetSection: <K extends StateSection>(
    section: K
  ) => Promise<FullState[K] | null>;
  sequenceNext: () => Promise<void>;
  sequencePrev: () => Promise<void>;
  sequenceGoto: (target: { stepId?: string; phase?: PhaseType }) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useRealtimeState(
  options?: UseRealtimeStateOptions
): UseRealtimeStateResult {
  const enabled = options?.enabled ?? true;
  const [, forceRender] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    return realtimeStore.subscribe(() => {
      forceRender((n) => n + 1);
    });
  }, [enabled]);

  const refresh = useCallback(() => realtimeStore.refresh(true), []);

  const updateSection = useCallback(
    async <K extends StateSection>(
      section: K,
      next: FullState[K] | ((prev: FullState[K]) => FullState[K])
    ): Promise<FullState[K] | null> => {
      const current = realtimeStore.state;
      const resolved =
        typeof next === "function"
          ? current
            ? (next as (prev: FullState[K]) => FullState[K])(current[section])
            : null
          : next;

      if (!resolved) return null;

      // Optimistic local update
      realtimeStore.setSectionLocal(section, resolved);

      try {
        const res = await fetch(`/api/state/${section}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(resolved),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as FullState[K];
        realtimeStore.setSectionLocal(section, saved);
        void realtimeStore.refresh(false);
        return saved;
      } catch (err) {
        realtimeStore.error =
          err instanceof Error ? err.message : "Failed to save state";
        void realtimeStore.refresh(true);
        return null;
      }
    },
    []
  );

  const patchSection = useCallback(
    async <K extends StateSection>(
      section: K,
      partial: Partial<FullState[K]>
    ): Promise<FullState[K] | null> => {
      if (realtimeStore.state) {
        realtimeStore.setSectionLocal(section, {
          ...realtimeStore.state[section],
          ...partial,
        });
      }

      try {
        const res = await fetch(`/api/state/${section}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(partial),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as FullState[K];
        realtimeStore.setSectionLocal(section, saved);
        void realtimeStore.refresh(false);
        return saved;
      } catch (err) {
        realtimeStore.error =
          err instanceof Error ? err.message : "Failed to patch state";
        void realtimeStore.refresh(true);
        return null;
      }
    },
    []
  );

  const resetSection = useCallback(
    async <K extends StateSection>(section: K): Promise<FullState[K] | null> => {
      try {
        const res = await fetch(`/api/state/${section}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as FullState[K];
        realtimeStore.setSectionLocal(section, saved);
        void realtimeStore.refresh(false);
        return saved;
      } catch (err) {
        realtimeStore.error =
          err instanceof Error ? err.message : "Failed to reset state";
        return null;
      }
    },
    []
  );

  const sequenceNext = useCallback(async () => {
    try {
      const res = await fetch("/api/sequence/next", { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const saved = (await res.json()) as FullState["sequence"];
      realtimeStore.setSectionLocal("sequence", saved);
    } catch (err) {
      realtimeStore.error =
        err instanceof Error ? err.message : "Sequence next failed";
    }
  }, []);

  const sequencePrev = useCallback(async () => {
    try {
      const res = await fetch("/api/sequence/prev", { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const saved = (await res.json()) as FullState["sequence"];
      realtimeStore.setSectionLocal("sequence", saved);
    } catch (err) {
      realtimeStore.error =
        err instanceof Error ? err.message : "Sequence prev failed";
    }
  }, []);

  const sequenceGoto = useCallback(
    async (target: { stepId?: string; phase?: PhaseType }) => {
      try {
        const res = await fetch("/api/sequence/goto", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(target),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as FullState["sequence"];
        realtimeStore.setSectionLocal("sequence", saved);
      } catch (err) {
        realtimeStore.error =
          err instanceof Error ? err.message : "Sequence goto failed";
      }
    },
    []
  );

  return {
    state: enabled ? realtimeStore.state : null,
    connected: realtimeStore.connected,
    error: realtimeStore.error,
    lastUpdated: realtimeStore.lastUpdated,
    updateSection,
    patchSection,
    resetSection,
    sequenceNext,
    sequencePrev,
    sequenceGoto,
    refresh,
  };
}

export function useSectionState<K extends StateSection>(section: K) {
  const realtime = useRealtimeState();
  const data = realtime.state ? realtime.state[section] : null;

  const update = useCallback(
    (next: FullState[K] | ((prev: FullState[K]) => FullState[K])) =>
      realtime.updateSection(section, next),
    [realtime, section]
  );

  const patch = useCallback(
    (partial: Partial<FullState[K]>) => realtime.patchSection(section, partial),
    [realtime, section]
  );

  return {
    data,
    fullState: realtime.state,
    connected: realtime.connected,
    error: realtime.error,
    update,
    patch,
  };
}

export function useAssetsManifest() {
  const [assets, setAssets] = useState<AssetsManifest | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/assets", { cache: "no-store" });
      if (res.ok) {
        setAssets((await res.json()) as AssetsManifest);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { assets, loading, reload };
}
