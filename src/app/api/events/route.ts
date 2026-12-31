import { NextRequest } from "next/server";
import { getFullState } from "@/lib/db";
import { subscribeToEvents } from "@/lib/eventBus";
import type { SSEEventPayload } from "@/types/tournament";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendEvent = (payload: SSEEventPayload) => {
        try {
          const line = `data: ${JSON.stringify(payload)}\n\n`;
          controller.enqueue(encoder.encode(line));
        } catch {
          // Stream already closed
        }
      };

      // Send immediate full state hydration on connect
      sendEvent({
        type: "init",
        data: getFullState(),
        timestamp: Date.now(),
      });

      const unsubscribe = subscribeToEvents((payload) => {
        sendEvent(payload);
      });

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          clearInterval(heartbeat);
        }
      }, 15000);

      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
