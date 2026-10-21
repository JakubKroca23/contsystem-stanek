import type { Exhibit, MachinePose } from "@/lib/layout";

export type BoothConfigSummary = {
  id: string;
  name: string;
  note: string;
  createdAt: string;
  updatedAt: string;
};

export type BoothConfig = BoothConfigSummary & {
  items: Exhibit[];
  machines: Record<string, MachinePose>;
};
