"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Exhibit, MachinePose } from "@/lib/layout";
import type { BoothConfigSummary } from "@/lib/config-types";
import { apiUrl } from "@/lib/base-path";

type Props = {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  onLoad: (payload: { items: Exhibit[]; machines: Record<string, MachinePose> }) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSaved?: () => void;
  /** Zvýrazní název + Uložit (krok nápovědy). */
  tourHighlight?: boolean;
};

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString("cs-CZ", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function ConfigPanel({
  items,
  machines,
  onLoad,
  open: openProp,
  onOpenChange,
  onSaved,
  tourHighlight = false,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const value = typeof next === "function" ? next(open) : next;
    onOpenChange?.(value);
    if (openProp === undefined) setInternalOpen(value);
  };
  const [configs, setConfigs] = useState<BoothConfigSummary[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(apiUrl("/api/configs"));
      const data = (await res.json()) as { configs?: BoothConfigSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Načtení selhalo");
      setConfigs(data.configs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Načtení selhalo");
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void refresh();
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && root.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const saveNew = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(apiUrl("/api/configs"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, note, items, machines }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Uložení selhalo");
      setName("");
      setNote("");
      setStatus("Konfigurace uložena");
      await refresh();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Uložení selhalo");
    } finally {
      setBusy(false);
    }
  };

  const overwrite = async (id: string, currentName: string, currentNote: string) => {
    if (busy) return;
    if (!window.confirm(`Přepsat „${currentName}“ aktuálním stavem stánku?`)) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(apiUrl(`/api/configs/${id}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: currentName, note: currentNote, items, machines }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Přepis selhal");
      setStatus(`Přepsáno: ${currentName}`);
      await refresh();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Přepis selhal");
    } finally {
      setBusy(false);
    }
  };

  const load = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(apiUrl(`/api/configs/${id}`));
      const data = (await res.json()) as {
        config?: { name: string; items: Exhibit[]; machines: Record<string, MachinePose> };
        error?: string;
      };
      if (!res.ok || !data.config) throw new Error(data.error || "Načtení selhalo");
      onLoad({ items: data.config.items, machines: data.config.machines });
      setStatus(`Načteno: ${data.config.name}`);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Načtení selhalo");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string, currentName: string) => {
    if (busy) return;
    if (!window.confirm(`Smazat „${currentName}“?`)) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(apiUrl(`/api/configs/${id}`), { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Smazání selhalo");
      setStatus(`Smazáno: ${currentName}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Smazání selhalo");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className="min-h-11 rounded-full px-3.5 py-2.5 hover:bg-white/10 data-[on=true]:bg-white/15 data-[tour=true]:ring-2 data-[tour=true]:ring-[#1574d4]/80 md:min-h-0 md:px-3 md:py-1.5"
        data-on={open}
        data-tour={tourHighlight && !open}
        data-help-target="config-button"
        onClick={() => setOpen((v) => !v)}
      >
        Konfigurace
      </button>

      {open && (
        <div
          className="absolute left-1/2 top-full z-40 mt-2 w-[min(92vw,320px)] -translate-x-1/2 rounded-xl border border-white/20 bg-[#0c121c]/96 p-3 text-left text-[#e8eaed] shadow-2xl backdrop-blur-md data-[tour=true]:ring-2 data-[tour=true]:ring-[#1574d4]/70"
          data-tour={tourHighlight}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300/90">Uložené stánky</div>
          <p className="mt-1 text-[11px] text-white/55">Veřejné — kdokoli může uložit, přepsat i smazat.</p>

          <label className="mt-3 block text-[12px]" data-help-target="config-name">
            Název
            <input
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-2 py-1.5 text-[13px] outline-none focus:border-sky-400/50 data-[tour=true]:border-[#1574d4] data-[tour=true]:ring-2 data-[tour=true]:ring-[#1574d4]/50"
              data-tour={tourHighlight}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="např. Domácí návrh A"
              maxLength={80}
            />
          </label>
          <label className="mt-2 block text-[12px]">
            Poznámka
            <input
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-2 py-1.5 text-[13px] outline-none focus:border-sky-400/50"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="volitelné"
              maxLength={200}
            />
          </label>
          <button
            type="button"
            disabled={busy || !name.trim()}
            data-help-target="config-save"
            data-tour={tourHighlight}
            onClick={() => void saveNew()}
            className="mt-2 w-full rounded-lg bg-[#1574d4]/80 px-2 py-2 text-[13px] font-semibold hover:bg-[#1574d4] disabled:opacity-40 data-[tour=true]:ring-2 data-[tour=true]:ring-sky-300/80"
          >
            Uložit novou
          </button>

          <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto">
            {configs.length === 0 ? (
              <li className="text-[12px] text-white/45">Zatím žádné konfigurace.</li>
            ) : (
              configs.map((config) => (
                <li key={config.id} className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <div className="truncate text-[13px] font-medium">{config.name}</div>
                  {config.note ? <div className="mt-0.5 truncate text-[11px] text-white/50">{config.note}</div> : null}
                  <div className="mt-0.5 text-[10px] text-white/40">{formatWhen(config.updatedAt)}</div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[11px]">
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded bg-emerald-500/25 px-2 py-1 hover:bg-emerald-500/40 disabled:opacity-40"
                      onClick={() => void load(config.id)}
                    >
                      Načíst
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded bg-amber-500/20 px-2 py-1 hover:bg-amber-500/35 disabled:opacity-40"
                      onClick={() => void overwrite(config.id, config.name, config.note)}
                    >
                      Přepsat
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded bg-red-500/20 px-2 py-1 hover:bg-red-500/35 disabled:opacity-40"
                      onClick={() => void remove(config.id, config.name)}
                    >
                      Smazat
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>

          {error && <p className="mt-2 text-[12px] text-red-300">{error}</p>}
          {status && !error && <p className="mt-2 text-[12px] text-emerald-300">{status}</p>}
        </div>
      )}
    </div>
  );
}
