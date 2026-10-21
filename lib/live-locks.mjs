export function createLockMap({ ttlMs = 10_000 } = {}) {
  /** @type {Map<string, { clientId: string, lockedAt: number, lastSeen: number }>} */
  const locks = new Map();

  function acquire(itemId, clientId, now = Date.now()) {
    const cur = locks.get(itemId);
    if (cur && cur.clientId !== clientId) return { ok: false, holder: cur.clientId };
    locks.set(itemId, {
      clientId,
      lockedAt: cur?.lockedAt ?? now,
      lastSeen: now,
    });
    return { ok: true };
  }

  function release(itemId, clientId) {
    const cur = locks.get(itemId);
    if (!cur || cur.clientId !== clientId) return false;
    locks.delete(itemId);
    return true;
  }

  function releaseAllForClient(clientId) {
    const ids = [];
    for (const [id, row] of locks) {
      if (row.clientId === clientId) {
        locks.delete(id);
        ids.push(id);
      }
    }
    return ids;
  }

  function touch(clientId, now = Date.now()) {
    for (const row of locks.values()) {
      if (row.clientId === clientId) row.lastSeen = now;
    }
  }

  function touchItem(itemId, clientId, now = Date.now()) {
    const cur = locks.get(itemId);
    if (cur && cur.clientId === clientId) cur.lastSeen = now;
  }

  function sweep(now = Date.now()) {
    const expired = [];
    for (const [id, row] of locks) {
      if (now - row.lastSeen > ttlMs) {
        locks.delete(id);
        expired.push(id);
      }
    }
    return expired;
  }

  function snapshot() {
    /** @type {Record<string, { clientId: string, lockedAt: number }>} */
    const out = {};
    for (const [id, row] of locks) {
      out[id] = { clientId: row.clientId, lockedAt: row.lockedAt };
    }
    return out;
  }

  function get(itemId) {
    return locks.get(itemId) ?? null;
  }

  return { acquire, release, releaseAllForClient, touch, touchItem, sweep, snapshot, get };
}
