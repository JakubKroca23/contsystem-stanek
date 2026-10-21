import type { BoothShift, Exhibit, MachinePose } from "@/lib/layout";

export type LiveSceneState = {
  revision: number;
  updatedAt: string;
  clientId: string | null;
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
  viewToken: string | null;
};

export type LiveScenePayload = {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
  boothShift: BoothShift;
  clientId?: string;
};
