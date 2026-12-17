import { createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type AuthResult = "ok" | "denied" | "unconfigured";

export function authorizeIngest(
  secret: string | undefined,
  authorization: string | null,
  headerSecret: string | null,
): AuthResult {
  const expected = secret?.trim() ?? "";
  if (!expected) return "unconfigured";
  const bearer = authorization && /^bearer\s+/i.test(authorization) ? authorization.replace(/^bearer\s+/i, "").trim() : "";
  const provided = bearer || (headerSecret ?? "").trim();
  if (!provided) return "denied";
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right) ? "ok" : "denied";
}

export interface PushedReading {
  candleClose: string;
  percent: number;
  price?: number;
  total?: number;
  note?: string;
  receivedAt: string;
}

export function parsePushedReading(
  body: unknown,
  now = Date.now(),
): { ok: true; value: PushedReading } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Body must be a JSON object." };
  const row = body as Record<string, unknown>;
  if (typeof row.candleClose !== "string" || Number.isNaN(Date.parse(row.candleClose))) {
    return { ok: false, error: "candleClose must be an ISO timestamp." };
  }
  if (typeof row.percent !== "number" || !Number.isFinite(row.percent) || row.percent < -500 || row.percent > 500) {
    return { ok: false, error: "percent must be a finite number between -500 and 500." };
  }
  const value: PushedReading = {
    candleClose: new Date(row.candleClose).toISOString(),
    percent: row.percent,
    receivedAt: new Date(now).toISOString(),
  };
  if (row.price != null) {
    if (typeof row.price !== "number" || !Number.isFinite(row.price) || row.price <= 0) {
      return { ok: false, error: "price must be a positive number." };
    }
    value.price = row.price;
  }
  if (row.total != null) {
    if (typeof row.total !== "number" || !Number.isFinite(row.total)) {
      return { ok: false, error: "total must be a finite number." };
    }
    value.total = row.total;
  }
  if (row.note != null) {
    if (typeof row.note !== "string" || row.note.length > 200) {
      return { ok: false, error: "note must be a string of at most 200 characters." };
    }
    value.note = row.note;
  }
  return { ok: true, value };
}

/** Keeps the newest 24 readings, replacing a row that repeats the same candle close. */
export function upsertReading(list: PushedReading[], next: PushedReading, max = 24): PushedReading[] {
  const without = list.filter((row) => row.candleClose !== next.candleClose);
  return [...without, next].sort((a, b) => Date.parse(a.candleClose) - Date.parse(b.candleClose)).slice(-max);
}

export interface ReadingStore {
  list(): PushedReading[];
  add(reading: PushedReading): PushedReading[];
}

export function createStore(filePath: string): ReadingStore {
  const read = (): PushedReading[] => {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
      return Array.isArray(parsed) ? (parsed as PushedReading[]) : [];
    } catch {
      return [];
    }
  };
  return {
    list() {
      return read();
    },
    add(reading) {
      const next = upsertReading(read(), reading);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(next, null, 2));
      return next;
    },
  };
}

function defaultFile(): string {
  const preferred = path.join(process.cwd(), "data");
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return path.join(preferred, "pushed-readings.json");
  } catch {
    return path.join(os.tmpdir(), "dtrader-trend-meter-readings.json");
  }
}

let singleton: ReadingStore | null = null;

export function getReadingsStore(): ReadingStore {
  if (!singleton) singleton = createStore(defaultFile());
  return singleton;
}
