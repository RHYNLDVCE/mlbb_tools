"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AssetsManifest,
  FullState,
  PhaseType,
  SSEEventPayload,
  StateSection,
} from "@/types/tournament";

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

export function useRealtimeState(): UseRealtimeStateResult {
  const [state, setState] = useState<FullState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  const stateRef = useRef<FullState | null>(null);
  stateRef.current = state;

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as FullState;
      setState(data);
      setLastUpdated(Date.now());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch state");
    }
  }, []);

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 1000;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      try {
        es = new EventSource("/api/events");

        es.onopen = () => {
          if (unmounted) return;
          setConnected(true);
          setError(null);
          retryDelay = 1000;
        };

        es.onmessage = (event) => {
          if (unmounted) return;
          try {
            const payload = JSON.parse(event.data) as SSEEventPayload;
            if (payload.type === "init" || payload.type === "full_sync") {
              setState(payload.data as FullState);
              setLastUpdated(payload.timestamp || Date.now());
            } else if (
              (payload.type === "section_update" ||
                payload.type === "sequence_change") &&
              payload.section
            ) {
              const section = payload.section;
              setState((prev) =>
                prev
                  ? {
                      ...prev,
                      [section]: payload.data,
                    }
                  : prev
              );
              setLastUpdated(payload.timestamp || Date.now());
            }
          } catch {
            // Ignore malformed SSE frames
          }
        };

        es.onerror = () => {
          if (unmounted) return;
          setConnected(false);
          es?.close();
          es = null;
          reconnectTimer = setTimeout(() => {
            retryDelay = Math.min(retryDelay * 1.5, 10000);
            connect();
          }, retryDelay);
        };
      } catch (err) {
        setError(err instanceof Error ? err.message : "SSE connection failed");
      }
    };

    // Initial HTTP fetch as fast fallback alongside SSE
    void refresh();
    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      es?.close();
    };
  }, [refresh]);

  const updateSection = useCallback(
    async <K extends StateSection>(
      section: K,
      next: FullState[K] | ((prev: FullState[K]) => FullState[K])
    ): Promise<FullState[K] | null> => {
      const current = stateRef.current;
      const resolved =
        typeof next === "function"
          ? current
            ? (next as (prev: FullState[K]) => FullState[K])(current[section])
            : null
          : next;

      if (!resolved) return null;

      // Optimistic local update
      setState((prev) => (prev ? { ...prev, [section]: resolved } : prev));
      setLastUpdated(Date.now());

      try {
        const res = await fetch(`/api/state/${section}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(resolved),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as FullState[K];
        setState((prev) => (prev ? { ...prev, [section]: saved } : prev));
        setError(null);
        return saved;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save state");
        void refresh();
        return null;
      }
    },
    [refresh]
  );

  const patchSection = useCallback(
    async <K extends StateSection>(
      section: K,
      partial: Partial<FullState[K]>
    ): Promise<FullState[K] | null> => {
      setState((prev) =>
        prev
          ? {
              ...prev,
              [section]: { ...prev[section], ...partial },
            }
          : prev
      );
      setLastUpdated(Date.now());

      try {
        const res = await fetch(`/api/state/${section}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(partial),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as FullState[K];
        setState((prev) => (prev ? { ...prev, [section]: saved } : prev));
        setError(null);
        return saved;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to patch state");
        void refresh();
        return null;
      }
    },
    [refresh]
  );

  const resetSection = useCallback(
    async <K extends StateSection>(section: K): Promise<FullState[K] | null> => {
      try {
        const res = await fetch(`/api/state/${section}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as FullState[K];
        setState((prev) => (prev ? { ...prev, [section]: saved } : prev));
        setError(null);
        return saved;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to reset state");
        return null;
      }
    },
    []
  );

  const sequenceNext = useCallback(async () => {
    try {
      const res = await fetch("/api/sequence/next", { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const saved = await res.json();
      setState((prev) => (prev ? { ...prev, sequence: saved } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sequence next failed");
    }
  }, []);

  const sequencePrev = useCallback(async () => {
    try {
      const res = await fetch("/api/sequence/prev", { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const saved = await res.json();
      setState((prev) => (prev ? { ...prev, sequence: saved } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sequence prev failed");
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
        const saved = await res.json();
        setState((prev) => (prev ? { ...prev, sequence: saved } : prev));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sequence goto failed");
      }
    },
    []
  );

  return {
    state,
    connected,
    error,
    lastUpdated,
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
