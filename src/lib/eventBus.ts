import { EventEmitter } from "node:events";
import type { SSEEventPayload, StateSection } from "@/types/tournament";

const EVENT_NAME = "mlbb:state";

declare global {
  var __mlbbBus: EventEmitter | undefined;
  var __mlbbStateVersion: number | undefined;
  var __mlbbBootId: string | undefined;
}

export function getServerBootId(): string {
  if (!globalThis.__mlbbBootId) {
    globalThis.__mlbbBootId = String(Date.now());
  }
  return globalThis.__mlbbBootId;
}

export function getStateVersion(): number {
  if (typeof globalThis.__mlbbStateVersion !== "number") {
    globalThis.__mlbbStateVersion = Date.now();
  }
  return globalThis.__mlbbStateVersion;
}

export function bumpStateVersion(): number {
  const next = getStateVersion() + 1;
  globalThis.__mlbbStateVersion = next;
  return next;
}

export function getEventBus(): EventEmitter {
  if (!globalThis.__mlbbBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalThis.__mlbbBus = emitter;
  }
  return globalThis.__mlbbBus;
}

export function broadcastStateUpdate(
  section: StateSection,
  data: unknown,
  type: "section_update" | "sequence_change" = "section_update"
): void {
  bumpStateVersion();
  const payload: SSEEventPayload = {
    type,
    section,
    data,
    timestamp: Date.now(),
  };
  getEventBus().emit(EVENT_NAME, payload);
}

export function subscribeToEvents(
  listener: (payload: SSEEventPayload) => void
): () => void {
  const bus = getEventBus();
  bus.on(EVENT_NAME, listener);
  return () => {
    bus.off(EVENT_NAME, listener);
  };
}
