// lib/live-locks.test.mjs
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createLockMap } from "./live-locks.mjs";

describe("createLockMap", () => {
  it("acquire free lock", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    assert.equal(m.acquire("goupil", "a").ok, true);
    assert.equal(m.snapshot().goupil.clientId, "a");
  });

  it("denies second client", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    m.acquire("goupil", "a");
    const r = m.acquire("goupil", "b");
    assert.equal(r.ok, false);
    assert.equal(r.holder, "a");
  });

  it("same client re-acquire ok", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    m.acquire("goupil", "a");
    assert.equal(m.acquire("goupil", "a").ok, true);
  });

  it("sweep expires after ttl", () => {
    const m = createLockMap({ ttlMs: 50 });
    m.acquire("goupil", "a");
    const expired = m.sweep(Date.now() + 60);
    assert.deepEqual(expired, ["goupil"]);
    assert.equal(m.snapshot().goupil, undefined);
  });

  it("touch refreshes lastSeen", () => {
    const m = createLockMap({ ttlMs: 100 });
    m.acquire("goupil", "a");
    const t0 = Date.now();
    m.touch("a", t0);
    const later = m.sweep(t0 + 80);
    assert.deepEqual(later, []);
  });

  it("releaseAllForClient", () => {
    const m = createLockMap({ ttlMs: 10_000 });
    m.acquire("goupil", "a");
    m.acquire("foton", "a");
    m.acquire("table", "b");
    const ids = m.releaseAllForClient("a");
    assert.deepEqual(ids.sort(), ["foton", "goupil"]);
    assert.equal(m.snapshot().table.clientId, "b");
  });
});
