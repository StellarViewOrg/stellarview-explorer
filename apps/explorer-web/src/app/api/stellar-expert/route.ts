import { NextRequest, NextResponse } from "next/server";

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW = 60_000;
const RATE_LIMIT_MAX = 60;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return false;
  }

  entry.count++;
  return entry.count > RATE_LIMIT_MAX;
}

const VALID_PATH = /^explorer\/(public|testnet|futurenet)\/[a-zA-Z0-9/_\-.:]+$/;

function isValidPath(path: string): boolean {
  if (!VALID_PATH.test(path)) return false;
  // Block path traversal
  if (path.includes("..")) return false;
  return true;
}

/**
 * Says that Stellar Expert has no answer, as a 200 that the CDN keeps for ten minutes. The CDN stores
 * no 402 or 502, so with those every visitor ran this function again to hear the same refusal. The
 * client reads `fallback` and hides the section.
 */
function unavailable(error: string) {
  return NextResponse.json(
    { error, fallback: true },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=600" } }
  );
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path");

  if (!path) {
    return NextResponse.json({ error: "Missing 'path' parameter" }, { status: 400 });
  }

  if (!isValidPath(path)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const url = `https://api.stellar.expert/${path}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      return unavailable(`Stellar Expert returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data, {
      // The CDN answers repeated questions for an hour, so they do not run this function again.
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return unavailable("Failed to fetch data");
  }
}
