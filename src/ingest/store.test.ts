import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { authorizeIngest, createStore, parsePushedReading, upsertReading, type PushedReading } from "./store";

function row(candleClose: string, percent: number): PushedReading {
  return { candleClose, percent, receivedAt: "2026-12-17T10:00:00.000Z" };
}

describe("ingest auth", () => {
  it("rejects a missing secret, a missing token, and a wrong token", () => {
    expect(authorizeIngest(undefined, "Bearer secret", null)).toBe("unconfigured");
    expect(authorizeIngest("   ", "Bearer secret", null)).toBe("unconfigured");
    expect(authorizeIngest("secret", null, null)).toBe("denied");
    expect(authorizeIngest("secret", "Bearer no", null)).toBe("denied");
    expect(authorizeIngest("secret", "Bearer secret", null)).toBe("ok");
    expect(authorizeIngest("secret", null, "secret")).toBe("ok");
  });
});

describe("pushed readings", () => {
  it("parses a reading and keeps the last 24, replacing the same candle", () => {
    const parsed = parsePushedReading({ candleClose: "2026-12-17T10:00:00Z", percent: 41, price: 3672.2, note: "bot" }, Date.parse("2026-12-17T10:03:00Z"));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.percent).toBe(41);
    expect(parsed.value.candleClose).toBe("2026-12-17T10:00:00.000Z");
    expect(parsePushedReading({ percent: 1 }).ok).toBe(false);

    const many = Array.from({ length: 24 }, (_, i) => row(`2026-12-17T${String(i).padStart(2, "0")}:00:00.000Z`, i));
    const replaced = upsertReading([row("2026-12-17T10:00:00.000Z", 1)], row("2026-12-17T10:00:00.000Z", 41));
    expect(replaced).toHaveLength(1);
    expect(replaced[0].percent).toBe(41);
    const capped = upsertReading(many, row("2026-12-18T00:00:00.000Z", 7));
    expect(capped).toHaveLength(24);
    expect(capped.at(-1)?.percent).toBe(7);
    expect(capped.some((item) => item.candleClose.startsWith("2026-12-17T00:"))).toBe(false);
  });

  it("persists through a file store", () => {
    const file = path.join(os.tmpdir(), `dtrader-readings-${Date.now()}.json`);
    const store = createStore(file);
    store.add(row("2026-12-17T10:00:00.000Z", 41));
    expect(store.list()[0].percent).toBe(41);
    fs.unlinkSync(file);
  });
});
