import { NextResponse } from "next/server";
import { deleteConfig, getConfig, updateConfig } from "@/lib/configs";
import { isExhibit, type Exhibit, type MachinePose } from "@/lib/layout";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const config = getConfig(id);
    if (!config) return NextResponse.json({ error: "Konfigurace nenalezena" }, { status: 404 });
    return NextResponse.json({ config });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Nepodařilo se načíst konfiguraci" }, { status: 500 });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      note?: string;
      items?: Exhibit[];
      machines?: Record<string, MachinePose>;
    };

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Název je povinný" }, { status: 400 });
    }
    if (!Array.isArray(body.items) || !body.items.every(isExhibit)) {
      return NextResponse.json({ error: "Neplatná data rozmístění" }, { status: 400 });
    }
    if (!body.machines || typeof body.machines !== "object") {
      return NextResponse.json({ error: "Neplatná data strojů" }, { status: 400 });
    }

    const config = updateConfig(id, {
      name: body.name,
      note: body.note,
      items: body.items,
      machines: body.machines,
    });
    if (!config) return NextResponse.json({ error: "Konfigurace nenalezena" }, { status: 404 });
    return NextResponse.json({ config });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Nepodařilo se uložit konfiguraci";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const ok = deleteConfig(id);
    if (!ok) return NextResponse.json({ error: "Konfigurace nenalezena" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Nepodařilo se smazat konfiguraci" }, { status: 500 });
  }
}
