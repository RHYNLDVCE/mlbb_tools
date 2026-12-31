"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  AssetsManifest,
  FullState,
  PhaseType,
  SSEEventPayload,
  StateSection,
} from "@/types/tournament";

const LEADER_KEY = "mlbb:sse-leader:v1";
const CHANNEL_NAME = "mlbb:sse-channel:v1";
const LEASE_MS = 5000;
const HEARTBEAT_MS = 1800;
const WATCHDOG_MS = 2200;

interface LeaderLease {
  id: string;
  expiresAt: number;
}

type ChannelMessage =
  | { type: "sse_event"; payload: SSEEventPayload; serverClockOffsetMs: number }
  | {
      type: "state_snapshot";
      state: FullState;
      lastUpdated: number | null;
      serverClockOffsetMs: number;
    }
  | { type: "request_state"; from: string }
  | { type: "leader_ping"; id: string; serverClockOffsetMs: number }
  | { type: "leader_bye"; id: string };

let serverClockOffsetMs = 0;

/**
 * Returns the current timestamp adjusted to the server's clock so countdown and
 * match timers stay synchronized even when laptops have clock skew.
 */
export function getServerNow(): number {
  return Date.now() + serverClockOffsetMs;
}

function updateServerClockOffset(serverTimestamp?: number | null) {
  if (typeof serverTimestamp === "number" && Number.isFinite(serverTimestamp)) {
    serverClockOffsetMs = serverTimestamp - Date.now();
  }
}

function readLease(): LeaderLease | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LEADER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LeaderLease>;
    if (
      typeof parsed.id === "string" &&
      typeof parsed.expiresAt === "number"
    ) {
      return { id: parsed.id, expiresAt: parsed.expiresAt };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeLease(lease: LeaderLease): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(LEADER_KEY, JSON.stringify(lease));
    return true;
  } catch {
    return false;
  }
}

function clearLeaseIfOwned(tabId: string) {
  if (typeof window === "undefined") return;
  try {
    const current = readLease();
    if (current?.id === tabId) {
      window.localStorage.removeItem(LEADER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

class RealtimeStore {
  state: FullState | null = null;
  connected = false;
  error: string | null = null;
  lastUpdated: number | null = null;

  private listeners = new Set<() => void>();
  private started = false;
  private tabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  private isLeader = false;
  private es: EventSource | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private electionTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private watchdogInterval: ReturnType<typeof setInterval> | null = null;
  private retryDelay = 1000;
  private unloadBound = false;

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
  }

  applyPayload(payload: SSEEventPayload) {
    if (typeof payload.timestamp === "number") {
      updateServerClockOffset(payload.timestamp);
    }

    if (payload.type === "init" || payload.type === "full_sync") {
      this.state = payload.data as FullState;
      this.lastUpdated = payload.timestamp || Date.now();
      this.error = null;
      this.emit();
    } else if (
      (payload.type === "section_update" ||
        payload.type === "sequence_change") &&
      payload.section
    ) {
      const section = payload.section;
      if (this.state) {
        this.state = { ...this.state, [section]: payload.data };
        this.lastUpdated = payload.timestamp || Date.now();
        this.error = null;
        this.emit();
      } else {
        void this.refresh();
      }
    }
  }

  async refresh(): Promise<void> {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const dateHeader = res.headers.get("date");
      if (dateHeader) {
        const parsed = Date.parse(dateHeader);
        if (Number.isFinite(parsed)) {
          updateServerClockOffset(parsed);
        }
      }
      const data = (await res.json()) as FullState;
      this.state = data;
      this.lastUpdated = Date.now();
      this.error = null;
      this.emit();
    } catch (err) {
      this.error = err instanceof Error ? err.message : "Failed to fetch state";
      this.emit();
    }
  }

  private handleUnload = () => {
    this.stepDown(true);
  };

  private start() {
    if (this.started || typeof window === "undefined") return;
    this.started = true;

    if (!this.unloadBound) {
      window.addEventListener("beforeunload", this.handleUnload);
      window.addEventListener("pagehide", this.handleUnload);
      this.unloadBound = true;
    }

    // Fast initial HTTP fetch so UI hydrates immediately
    void this.refresh();

    // If BroadcastChannel is unavailable, connect SSE directly
    if (typeof BroadcastChannel === "undefined") {
      this.becomeLeader();
      return;
    }

    try {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
        this.handleChannelMessage(event.data);
      };
    } catch {
      this.becomeLeader();
      return;
    }

    this.tryElectOrFollow();

    this.watchdogInterval = setInterval(() => {
      if (!this.started || this.isLeader) return;
      const lease = readLease();
      if (!lease || lease.expiresAt <= Date.now()) {
        this.tryElectOrFollow();
      }
    }, WATCHDOG_MS);
  }

  private stop() {
    if (!this.started) return;
    this.started = false;

    this.stepDown(true);

    if (this.electionTimer) {
      clearTimeout(this.electionTimer);
      this.electionTimer = null;
    }
    if (this.watchdogInterval) {
      clearInterval(this.watchdogInterval);
      this.watchdogInterval = null;
    }
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore close errors
      }
      this.channel = null;
    }
    if (this.unloadBound && typeof window !== "undefined") {
      window.removeEventListener("beforeunload", this.handleUnload);
      window.removeEventListener("pagehide", this.handleUnload);
      this.unloadBound = false;
    }
  }

  private handleChannelMessage(msg: ChannelMessage) {
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "sse_event") {
      if (typeof msg.serverClockOffsetMs === "number") {
        serverClockOffsetMs = msg.serverClockOffsetMs;
      }
      this.connected = true;
      this.applyPayload(msg.payload);
      return;
    }

    if (msg.type === "state_snapshot") {
      if (!this.isLeader) {
        if (typeof msg.serverClockOffsetMs === "number") {
          serverClockOffsetMs = msg.serverClockOffsetMs;
        }
        this.state = msg.state;
        this.lastUpdated = msg.lastUpdated ?? Date.now();
        this.connected = true;
        this.error = null;
        this.emit();
      }
      return;
    }

    if (msg.type === "leader_ping") {
      if (msg.id !== this.tabId) {
        if (typeof msg.serverClockOffsetMs === "number") {
          serverClockOffsetMs = msg.serverClockOffsetMs;
        }
        if (!this.connected) {
          this.connected = true;
          this.emit();
        }
      }
      return;
    }

    if (msg.type === "request_state") {
      if (this.isLeader && this.state) {
        this.postChannel({
          type: "state_snapshot",
          state: this.state,
          lastUpdated: this.lastUpdated,
          serverClockOffsetMs,
        });
      }
      return;
    }

    if (msg.type === "leader_bye") {
      if (!this.isLeader && this.started) {
        if (this.electionTimer) clearTimeout(this.electionTimer);
        const jitter = 40 + Math.floor(Math.random() * 140);
        this.electionTimer = setTimeout(() => {
          this.tryElectOrFollow();
        }, jitter);
      }
    }
  }

  private postChannel(msg: ChannelMessage) {
    try {
      this.channel?.postMessage(msg);
    } catch {
      // Ignore closed channel errors
    }
  }

  private tryElectOrFollow() {
    if (!this.started || this.isLeader) return;

    const existing = readLease();
    if (existing && existing.id !== this.tabId && existing.expiresAt > Date.now()) {
      // Another tab is actively holding the single SSE connection
      this.connected = true;
      this.emit();
      this.postChannel({ type: "request_state", from: this.tabId });
      return;
    }

    // Attempt to claim leadership
    const claimed = writeLease({
      id: this.tabId,
      expiresAt: Date.now() + LEASE_MS,
    });
    if (!claimed) {
      this.becomeLeader();
      return;
    }

    if (this.electionTimer) clearTimeout(this.electionTimer);
    this.electionTimer = setTimeout(() => {
      if (!this.started || this.isLeader) return;
      const confirmed = readLease();
      if (confirmed?.id === this.tabId) {
        this.becomeLeader();
      } else {
        this.connected = true;
        this.emit();
        this.postChannel({ type: "request_state", from: this.tabId });
      }
    }, 120);
  }

  private becomeLeader() {
    if (!this.started || this.isLeader) return;
    this.isLeader = true;
    writeLease({ id: this.tabId, expiresAt: Date.now() + LEASE_MS });

    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    this.heartbeatInterval = setInterval(() => {
      if (!this.isLeader || !this.started) return;
      const current = readLease();
      if (current && current.id !== this.tabId && current.expiresAt > Date.now()) {
        // Another tab took over; step down cleanly
        this.stepDown(false);
        return;
      }
      writeLease({ id: this.tabId, expiresAt: Date.now() + LEASE_MS });
      this.postChannel({
        type: "leader_ping",
        id: this.tabId,
        serverClockOffsetMs,
      });
    }, HEARTBEAT_MS);

    this.connectSSE();
  }

  private stepDown(notifyFollowers: boolean) {
    const wasLeader = this.isLeader;
    this.isLeader = false;

    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.es) {
      this.es.close();
      this.es = null;
    }

    if (wasLeader) {
      clearLeaseIfOwned(this.tabId);
      if (notifyFollowers) {
        this.postChannel({ type: "leader_bye", id: this.tabId });
      }
    }
  }

  private connectSSE() {
    if (!this.started || !this.isLeader) return;
    if (this.es) {
      this.es.close();
      this.es = null;
    }

    try {
      const es = new EventSource("/api/events");
      this.es = es;

      es.onopen = () => {
        if (!this.started || !this.isLeader) return;
        this.connected = true;
        this.error = null;
        this.retryDelay = 1000;
        this.emit();
      };

      es.onmessage = (event) => {
        if (!this.started || !this.isLeader) return;
        try {
          const payload = JSON.parse(event.data) as SSEEventPayload;
          this.applyPayload(payload);
          this.postChannel({
            type: "sse_event",
            payload,
            serverClockOffsetMs,
          });
        } catch {
          // Ignore malformed SSE frames
        }
      };

      es.onerror = () => {
        if (!this.started || !this.isLeader) return;
        this.connected = false;
        this.emit();
        es.close();
        if (this.es === es) {
          this.es = null;
        }
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => {
          this.retryDelay = Math.min(this.retryDelay * 1.5, 10000);
          this.connectSSE();
        }, this.retryDelay);
      };
    } catch (err) {
      this.error = err instanceof Error ? err.message : "SSE connection failed";
      this.emit();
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

  const refresh = useCallback(() => realtimeStore.refresh(), []);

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
        return saved;
      } catch (err) {
        realtimeStore.error =
          err instanceof Error ? err.message : "Failed to save state";
        void realtimeStore.refresh();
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
        return saved;
      } catch (err) {
        realtimeStore.error =
          err instanceof Error ? err.message : "Failed to patch state";
        void realtimeStore.refresh();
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
