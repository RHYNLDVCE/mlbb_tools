import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getSectionState, setSectionState } from "@/lib/db";
import { broadcastStateUpdate } from "@/lib/eventBus";
import {
  applyScoreSightFields,
  extractScoreSightFields,
  type ScoreSightFieldMap,
  type ScoreSightStabilityTracker,
} from "@/lib/scoresight";
import { syncAfterSectionUpdate } from "@/lib/syncMatchData";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface ScoreSightWebhookStatus {
  lastReceivedAt: number | null;
  rawFields: Record<string, string>;
  appliedFields: Record<string, string | number>;
}

declare global {
  var __scoreSightStatus: ScoreSightWebhookStatus | undefined;
  var __scoreSightStability: ScoreSightStabilityTracker | undefined;
}

function getStabilityTracker(): ScoreSightStabilityTracker {
  if (!globalThis.__scoreSightStability) {
    globalThis.__scoreSightStability = {};
  }
  return globalThis.__scoreSightStability;
}

function getWebhookStatus(): ScoreSightWebhookStatus {
  if (!globalThis.__scoreSightStatus) {
    globalThis.__scoreSightStatus = {
      lastReceivedAt: null,
      rawFields: {},
      appliedFields: {},
    };
  }
  return globalThis.__scoreSightStatus;
}

function parseMappingFromQuery(
  searchParams: URLSearchParams
): Partial<ScoreSightFieldMap> | undefined {
  const raw = searchParams.get("mapping");
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<ScoreSightFieldMap>;
    return parsed && typeof parsed === "object" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function commitScoreboardIfChanged(
  fields: Record<string, string>,
  mapping?: Partial<ScoreSightFieldMap>
) {
  const current = getSectionState("scoreboard");
  const { nextScoreboard, changed, appliedFields } = applyScoreSightFields(
    current,
    fields,
    mapping,
    getStabilityTracker()
  );

  if (changed) {
    const saved = setSectionState("scoreboard", nextScoreboard);
    broadcastStateUpdate("scoreboard", saved, "section_update");
    syncAfterSectionUpdate("scoreboard", saved);
  }

  return { changed, appliedFields };
}

/**
 * GET /api/ocr/scoresight
 * - With ?url=http://... : fetches ScoreSight's local HTTP JSON/CSV endpoint server-side
 *   (avoids browser CORS issues) and optionally applies it to scoreboard when ?apply=1.
 * - With ?file=/path/to/scoresight.csv : reads ScoreSight's exported CSV/JSON file
 *   and optionally applies it to scoreboard when ?apply=1.
 * - With no params: returns the last webhook receive status.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const targetUrl = searchParams.get("url")?.trim();
  const targetFile = searchParams.get("file")?.trim();
  const shouldApply = searchParams.get("apply") === "1";
  const mapping = parseMappingFromQuery(searchParams);

  if (!targetUrl && !targetFile) {
    return NextResponse.json({
      ok: true,
      status: getWebhookStatus(),
    });
  }

  try {
    let rawText = "";

    if (targetUrl) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(targetUrl);
      } catch {
        return NextResponse.json(
          { ok: false, error: "Invalid ScoreSight URL." },
          { status: 400 }
        );
      }
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        return NextResponse.json(
          { ok: false, error: "Only http:// or https:// URLs are supported." },
          { status: 400 }
        );
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(parsedUrl.toString(), {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          return NextResponse.json(
            {
              ok: false,
              error: `ScoreSight HTTP ${res.status} from ${parsedUrl.toString()}`,
            },
            { status: 502 }
          );
        }
        rawText = await res.text();
      } finally {
        clearTimeout(timeout);
      }
    } else if (targetFile) {
      const resolved = path.resolve(targetFile);
      const ext = path.extname(resolved).toLowerCase();
      if (ext !== ".json" && ext !== ".csv" && ext !== ".txt") {
        return NextResponse.json(
          {
            ok: false,
            error: "ScoreSight file must be a .json, .csv, or .txt file.",
          },
          { status: 400 }
        );
      }
      rawText = await fs.readFile(resolved, "utf8");
    }

    const fields = extractScoreSightFields(rawText);
    const { changed, appliedFields } = shouldApply
      ? commitScoreboardIfChanged(fields, mapping)
      : {
          changed: false,
          appliedFields: applyScoreSightFields(
            getSectionState("scoreboard"),
            fields,
            mapping
          ).appliedFields,
        };

    return NextResponse.json({
      ok: true,
      fields,
      appliedFields,
      updated: changed,
      timestamp: Date.now(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to read ScoreSight data";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

/**
 * POST /api/ocr/scoresight
 * Webhook receiver for ScoreSight outbound HTTP POST (JSON or CSV).
 * Updates scoreboard state in SQLite and broadcasts live over SSE.
 */
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    const queryMapping = parseMappingFromQuery(request.nextUrl.searchParams);

    let payload: unknown;
    let bodyMapping: Partial<ScoreSightFieldMap> | undefined;

    if (contentType.includes("application/json")) {
      payload = await request.json();
      if (
        payload &&
        typeof payload === "object" &&
        !Array.isArray(payload) &&
        "mapping" in payload
      ) {
        bodyMapping = (payload as { mapping?: Partial<ScoreSightFieldMap> })
          .mapping;
      }
    } else {
      payload = await request.text();
    }

    const fields = extractScoreSightFields(payload);
    const mapping = bodyMapping ?? queryMapping;
    const { changed, appliedFields } = commitScoreboardIfChanged(
      fields,
      mapping
    );

    const status = getWebhookStatus();
    status.lastReceivedAt = Date.now();
    status.rawFields = fields;
    status.appliedFields = appliedFields;

    return NextResponse.json({
      ok: true,
      updated: changed,
      fields,
      appliedFields,
      timestamp: status.lastReceivedAt,
    });
  } catch (error) {
    console.error("[POST /api/ocr/scoresight] Error:", error);
    return NextResponse.json(
      { ok: false, error: "Invalid ScoreSight webhook payload" },
      { status: 400 }
    );
  }
}
