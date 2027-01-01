import { NextRequest, NextResponse } from "next/server";
import { getFullState } from "@/lib/db";
import { getServerBootId, getStateVersion } from "@/lib/eventBus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const currentVersion = String(getStateVersion());
    const bootId = getServerBootId();
    const clientVersion = request.nextUrl.searchParams.get("v");
    const serverTime = String(Date.now());

    if (clientVersion && clientVersion === currentVersion) {
      return new Response(null, {
        status: 304,
        headers: {
          "Cache-Control": "no-store",
          "X-State-Version": currentVersion,
          "X-Server-Boot-Id": bootId,
          "X-Server-Time": serverTime,
        },
      });
    }

    const state = getFullState();
    return NextResponse.json(state, {
      headers: {
        "Cache-Control": "no-store",
        "X-State-Version": currentVersion,
        "X-Server-Boot-Id": bootId,
        "X-Server-Time": serverTime,
      },
    });
  } catch (error) {
    console.error("[GET /api/state] Error:", error);
    return NextResponse.json(
      { error: "Failed to load state" },
      { status: 500 }
    );
  }
}
