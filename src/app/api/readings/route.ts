import { NextResponse } from "next/server";
import { authorizeIngest, getReadingsStore, parsePushedReading } from "@/ingest/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function denied(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

function gate(request: Request) {
  return authorizeIngest(process.env.INGEST_SECRET, request.headers.get("authorization"), request.headers.get("x-ingest-secret"));
}

export async function GET(request: Request) {
  const auth = gate(request);
  if (auth === "unconfigured") return denied(503, "INGEST_SECRET is not set.");
  if (auth === "denied") return denied(401, "Unauthorized.");
  return NextResponse.json({ ok: true, readings: getReadingsStore().list() });
}

export async function POST(request: Request) {
  const auth = gate(request);
  if (auth === "unconfigured") return denied(503, "INGEST_SECRET is not set.");
  if (auth === "denied") return denied(401, "Unauthorized.");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return denied(400, "Invalid JSON.");
  }
  const parsed = parsePushedReading(body);
  if (!parsed.ok) return denied(400, parsed.error);
  const readings = getReadingsStore().add(parsed.value);
  return NextResponse.json({ ok: true, stored: readings.length, reading: readings[readings.length - 1] });
}
