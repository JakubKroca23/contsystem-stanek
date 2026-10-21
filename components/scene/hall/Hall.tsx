"use client";

import { Html } from "@react-three/drei";
import { BOOTH_D, BOOTH_W, DEFAULT_BOOTH_SHIFT, type BoothShift } from "@/lib/layout";
import { Doors } from "./Doors";
import { Walls } from "./Walls";

export function Hall({ boothShift = DEFAULT_BOOTH_SHIFT }: { boothShift?: BoothShift }) {
  return (
    <group>
      <Walls />
      <Doors />

      <Html
        position={[boothShift.x + BOOTH_W / 2, 0.15, boothShift.z + BOOTH_D + 0.55]}
        center
        transform
        sprite
        distanceFactor={8}
        zIndexRange={[0, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div className="whitespace-nowrap text-[13px] font-medium text-[#3c4450]">10,00 m · ulička</div>
      </Html>
      <Html
        position={[boothShift.x - 0.7, 0.15, boothShift.z + BOOTH_D / 2]}
        center
        transform
        sprite
        distanceFactor={8}
        zIndexRange={[0, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div className="whitespace-nowrap text-[13px] font-medium text-[#3c4450]">5,00 m</div>
      </Html>
    </group>
  );
}

export { BoothPad } from "./BoothPad";
