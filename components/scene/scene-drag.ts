/** Počet aktivních dragů — R3F eventy při přesahu přes jiný model nesmí přepínat hover/orbit. */
let sceneDragCount = 0;

export function beginSceneDrag() {
  sceneDragCount += 1;
}

export function endSceneDrag() {
  sceneDragCount = Math.max(0, sceneDragCount - 1);
}

export function isSceneDragging() {
  return sceneDragCount > 0;
}
