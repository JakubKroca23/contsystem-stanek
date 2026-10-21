import { NextResponse } from "next/server";
import { createConfig, listConfigs } from "@/lib/configs";
import { isExhibit, type Exhibit, type MachinePose } from "@/lib/layout";

export async function GET() {
  try {
    return NextResponse.json({ configs: listConfigs() });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Nepodařilo se načíst konfigurace" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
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

    const config = createConfig({
      name: body.name,
      note: body.note,
      items: body.items,
      machines: body.machines,
    });
    return NextResponse.json({ config }, { status: 201 });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Nepodařilo se uložit konfiguraci";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
