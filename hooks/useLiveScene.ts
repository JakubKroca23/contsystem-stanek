"use client";

import { useCallback, useEffect, useRef } from "react";
import { apiUrl } from "@/lib/base-path";
import type { BoothShift, Exhibit, MachinePose } from "@/lib/layout";
import type { LiveSceneState } from "@/lib/live-types";

type ApplyState = (payload: {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
}) => void;

type Snapshot = {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
};

export function useLiveScene({
  enabled,
  readOnly,
  viewToken,
  getSnapshot,
  applyRemote,
}: {
  enabled: boolean;
  readOnly: boolean;
  viewToken: string | null;
  getSnapshot: () => Snapshot;
  applyRemote: ApplyState;
}) {
  const clientId = useRef(
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `c-${Math.random().toString(36).slice(2)}`,
  );
  const applyingRemote = useRef(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = useRef(false);

  const pushNow = useCallback(async () => {
    if (readOnly || !ready.current) return;
    const snap = getSnapshot();
    try {
      await fetch(apiUrl("/api/live"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: clientId.current,
          items: snap.items,
          machines: snap.machines,
          boothShift: snap.boothShift,
        }),
      });
    } catch (error) {
      console.error("live push", error);
    }
  }, [getSnapshot, readOnly]);

  const schedulePush = useCallback(() => {
    if (readOnly || applyingRemote.current || !ready.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
      pushTimer.current = null;
      void pushNow();
    }, 90);
  }, [pushNow, readOnly]);

  useEffect(() => {
    if (!enabled) return;

    let closed = false;
    let es: EventSource | null = null;

    const apply = (state: LiveSceneState) => {
      if (state.clientId && state.clientId === clientId.current) return;
      applyingRemote.current = true;
      applyRemote({
        items: state.items,
        machines: state.machines,
        boothShift: state.boothShift,
      });
      queueMicrotask(() => {
        applyingRemote.current = false;
      });
    };

    const boot = async () => {
      try {
        const q = viewToken ? `?view=${encodeURIComponent(viewToken)}` : "";
        const res = await fetch(apiUrl(`/api/live/state${q}`));
        if (res.status === 403) {
          console.error("Neplatný view token");
          return;
        }
        const data = (await res.json()) as { state?: LiveSceneState };
        if (data.state) apply(data.state);
      } catch (error) {
        console.error("live state", error);
      } finally {
        ready.current = true;
      }

      if (closed) return;
      const streamQ = viewToken ? `?view=${encodeURIComponent(viewToken)}` : "";
      es = new EventSource(apiUrl(`/api/live${streamQ}`));
      es.addEventListener("state", (event) => {
        try {
          const state = JSON.parse((event as MessageEvent).data) as LiveSceneState;
          apply(state);
        } catch {
          /* ignore */
        }
      });
    };

    void boot();

    return () => {
      closed = true;
      ready.current = false;
      es?.close();
      if (pushTimer.current) clearTimeout(pushTimer.current);
    };
  }, [enabled, viewToken, applyRemote]);

  return { schedulePush, pushNow, clientId: clientId.current };
}
