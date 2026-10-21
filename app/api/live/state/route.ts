import { getLiveState, isValidViewToken, publicLiveState } from "@/lib/live";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const view = url.searchParams.get("view");
    if (view && !isValidViewToken(view)) {
      return Response.json({ error: "Neplatný odkaz ke sdílení" }, { status: 403 });
    }
    return Response.json({ state: publicLiveState(getLiveState()) });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Nepodařilo se načíst live scénu" }, { status: 500 });
  }
}
