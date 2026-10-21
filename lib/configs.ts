import { desc, eq } from "drizzle-orm";
import {
  DEFAULT_LAYOUT,
  isExhibit,
  mergeMachinePose,
  type Exhibit,
  type MachinePose,
} from "@/lib/layout";
import type { BoothConfig, BoothConfigSummary } from "@/lib/config-types";
import { getDb } from "@/lib/db/client";
import { boothConfigs } from "@/lib/db/schema";

export type { BoothConfig, BoothConfigSummary } from "@/lib/config-types";

function newId() {
  return crypto.randomUUID();
}

function toIso(value: Date | number | null | undefined) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number") return new Date(value).toISOString();
  return new Date(0).toISOString();
}

function parseItems(raw: string): Exhibit[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed) || !parsed.every(isExhibit)) {
    throw new Error("Neplatná data rozmístění");
  }
  const byId = new Map(parsed.map((item) => [item.id, item]));
  return DEFAULT_LAYOUT.map((item) => {
    const saved = byId.get(item.id);
    if (!saved) return item;
    return { ...item, x: saved.x, z: saved.z, rot: saved.rot, w: saved.w, d: saved.d, h: saved.h };
  });
}

function parseMachines(raw: string): Record<string, MachinePose> {
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object") throw new Error("Neplatná data strojů");
  const out: Record<string, MachinePose> = {};
  for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    out[id] = mergeMachinePose(value as Partial<MachinePose>);
  }
  return out;
}

function rowToSummary(row: typeof boothConfigs.$inferSelect): BoothConfigSummary {
  return {
    id: row.id,
    name: row.name,
    note: row.note,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function rowToConfig(row: typeof boothConfigs.$inferSelect): BoothConfig {
  return {
    ...rowToSummary(row),
    items: parseItems(row.itemsJson),
    machines: parseMachines(row.machinesJson),
  };
}

export function listConfigs(): BoothConfigSummary[] {
  const db = getDb();
  return db
    .select()
    .from(boothConfigs)
    .orderBy(desc(boothConfigs.updatedAt))
    .all()
    .map(rowToSummary);
}

export function getConfig(id: string): BoothConfig | null {
  const db = getDb();
  const row = db.select().from(boothConfigs).where(eq(boothConfigs.id, id)).get();
  return row ? rowToConfig(row) : null;
}

export function createConfig(input: {
  name: string;
  note?: string;
  items: Exhibit[];
  machines: Record<string, MachinePose>;
}): BoothConfig {
  const name = input.name.trim();
  if (!name) throw new Error("Název je povinný");
  if (!Array.isArray(input.items) || !input.items.every(isExhibit)) {
    throw new Error("Neplatná data rozmístění");
  }

  const now = new Date();
  const row = {
    id: newId(),
    name,
    note: (input.note ?? "").trim(),
    itemsJson: JSON.stringify(input.items),
    machinesJson: JSON.stringify(input.machines),
    createdAt: now,
    updatedAt: now,
  };

  const db = getDb();
  db.insert(boothConfigs).values(row).run();
  return rowToConfig(row);
}

export function updateConfig(
  id: string,
  input: {
    name: string;
    note?: string;
    items: Exhibit[];
    machines: Record<string, MachinePose>;
  },
): BoothConfig | null {
  const existing = getConfig(id);
  if (!existing) return null;

  const name = input.name.trim();
  if (!name) throw new Error("Název je povinný");
  if (!Array.isArray(input.items) || !input.items.every(isExhibit)) {
    throw new Error("Neplatná data rozmístění");
  }

  const now = new Date();
  const db = getDb();
  db.update(boothConfigs)
    .set({
      name,
      note: (input.note ?? "").trim(),
      itemsJson: JSON.stringify(input.items),
      machinesJson: JSON.stringify(input.machines),
      updatedAt: now,
    })
    .where(eq(boothConfigs.id, id))
    .run();

  return getConfig(id);
}

export function deleteConfig(id: string): boolean {
  const db = getDb();
  const result = db.delete(boothConfigs).where(eq(boothConfigs.id, id)).run();
  return result.changes > 0;
}
