import { getLiveState, isValidViewToken, publicLiveState, putLiveState, subscribeLive } from "@/lib/live";
import type { LiveScenePayload } from "@/lib/live-types";
import { isExhibit, type Exhibit, type MachinePose } from "@/lib/layout";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const view = url.searchParams.get("view");
  if (view && !isValidViewToken(view)) {
    return new Response(JSON.stringify({ error: "Neplatný odkaz ke sdílení" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      try {
        send("state", publicLiveState(getLiveState()));
      } catch (error) {
        console.error(error);
        controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: "live" })}\n\n`));
      }

      const unsub = subscribeLive((state) => {
        try {
          send("state", publicLiveState(state));
        } catch {
          /* closed */
        }
      });

      const ping = setInterval(() => {
        try {
          send("ping", { t: Date.now() });
        } catch {
          clearInterval(ping);
        }
      }, 20000);

      cleanup = () => {
        clearInterval(ping);
        unsub();
      };
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Partial<LiveScenePayload> & {
      items?: Exhibit[];
      machines?: Record<string, MachinePose>;
    };

    if (!Array.isArray(body.items) || !body.items.every(isExhibit)) {
      return Response.json({ error: "Neplatná data rozmístění" }, { status: 400 });
    }
    if (!body.machines || typeof body.machines !== "object") {
      return Response.json({ error: "Neplatná data strojů" }, { status: 400 });
    }
    if (
      !body.boothShift ||
      typeof body.boothShift.x !== "number" ||
      typeof body.boothShift.z !== "number"
    ) {
      return Response.json({ error: "Neplatný posun stánku" }, { status: 400 });
    }

    const state = putLiveState({
      items: body.items,
      machines: body.machines,
      boothShift: body.boothShift,
      clientId: typeof body.clientId === "string" ? body.clientId : undefined,
    });

    return Response.json({ state: publicLiveState(state) });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Uložení live scény selhalo";
    return Response.json({ error: message }, { status: 400 });
  }
}
