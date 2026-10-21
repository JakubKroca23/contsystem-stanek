import { ensureViewToken, isValidViewToken, publicLiveState, revokeViewToken } from "@/lib/live";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const view = url.searchParams.get("view");
    if (view) {
      return Response.json({ valid: isValidViewToken(view) });
    }
    const { token, state } = ensureViewToken();
    return Response.json({ token, state: publicLiveState(state, true) });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Sdílení selhalo" }, { status: 500 });
  }
}

export async function POST() {
  try {
    const { token, state } = ensureViewToken();
    return Response.json({ token, state: publicLiveState(state, true) });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Sdílení selhalo" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const state = revokeViewToken();
    return Response.json({ state: publicLiveState(state) });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Zrušení sdílení selhalo" }, { status: 500 });
  }
}
