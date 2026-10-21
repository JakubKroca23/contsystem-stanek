"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/base-path";
import { shareViewUrl } from "@/lib/share";

export function ShareButton() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(apiUrl("/api/live/share"), { method: "POST" });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) throw new Error(data.error || "Sdílení selhalo");
      const url = shareViewUrl(data.token);
      try {
        await navigator.clipboard.writeText(url);
        setStatus("Odkaz zkopírován");
      } catch {
        setStatus(url);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Sdílení selhalo");
    } finally {
      setBusy(false);
      window.setTimeout(() => setStatus(null), 4000);
    }
  };

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        className="min-h-11 rounded-full px-3.5 py-2.5 hover:bg-white/10 disabled:opacity-50 md:min-h-0 md:px-3 md:py-1.5"
        disabled={busy}
        onClick={() => void share()}
        title="Sdílet scénu jen pro prohlížení"
      >
        Sdílet
      </button>
      {status && (
        <span className="absolute left-1/2 top-full z-40 mt-1 max-w-[240px] -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0c121c] px-2 py-1 text-[10px] text-white/85 shadow-lg">
          {status}
        </span>
      )}
    </span>
  );
}
