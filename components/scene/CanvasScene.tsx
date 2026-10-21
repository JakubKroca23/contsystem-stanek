"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { EffectComposer, Outline } from "@react-three/postprocessing";
import { KernelSize } from "postprocessing";
import * as THREE from "three";
import {
  BOOTH_GROUP_ID,
  DEFAULT_BOOTH_SHIFT,
  DEFAULT_LAYOUT,
  DEFAULT_MACHINE,
  exhibitFootprint,
  type BoothShift,
  type DimensionsMode,
  type Exhibit,
  type InteractionMode,
  type MachinePose,
} from "@/lib/layout";
import { Foton, Goupil } from "./vehicles";
import { TransformArrows } from "./TransformArrows";
import { EnvelopeDims, OverflowDims } from "./EnvelopeDims";
import { RemotePoseLerp, type RemotePoseTarget } from "./RemotePoseLerp";
import {
  CadBarStool,
  CadCounter,
  CadFigure,
  CadFlagComet,
  CadFlagContsystem,
  CadMetalChair,
  CadPalletForks,
  CadRoundTable,
} from "./CadExhibit";
import { BoothPad, Hall } from "./Hall";
import { beginSceneDrag, endSceneDrag, isSceneDragging } from "./scene-drag";
import { DistanceAwareZoom } from "./DistanceAwareZoom";

export type GizmoMode = "translate" | "rotate";

const MIN_DISTANCE = 0.28;
const MAX_DISTANCE = 48;

/** Při orbitě/drag vypnout Outline — 3× blur pass seká celou scénu. */
function useInteractionBusy() {
  const { controls } = useThree();
  const [orbitBusy, setOrbitBusy] = useState(false);
  const [dragBusy, setDragBusy] = useState(false);

  useEffect(() => {
    const orbit = controls as { addEventListener?: Function; removeEventListener?: Function } | null;
    if (!orbit?.addEventListener) return;
    const onStart = () => setOrbitBusy(true);
    const onEnd = () => setOrbitBusy(false);
    orbit.addEventListener("start", onStart);
    orbit.addEventListener("end", onEnd);
    return () => {
      orbit.removeEventListener?.("start", onStart);
      orbit.removeEventListener?.("end", onEnd);
    };
  }, [controls]);

  useFrame(() => {
    const next = isSceneDragging();
    setDragBusy((prev) => (prev === next ? prev : next));
  });

  return orbitBusy || dragBusy;
}

/** Outline potřebuje meshe — Group samotný nic nevykreslí. */
function collectMeshes(root: THREE.Object3D | undefined): THREE.Object3D[] {
  if (!root) return [];
  const meshes: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    if (!obj.visible) return;
    let p: THREE.Object3D | null = obj;
    while (p) {
      if (p.name === "dimensions") return;
      p = p.parent;
    }
    meshes.push(obj);
  });
  return meshes;
}

function defaultEnvelope(item: Exhibit) {
  return DEFAULT_LAYOUT.find((entry) => entry.id === item.id) ?? item;
}

const SELECT_CLICK_PX = 12;
const LONG_PRESS_MS = 480;

/** Viditelný hover/select rámeček (nezávislý na postprocessing Outline). */
function ModelAccent({
  w,
  d,
  h,
  mode,
}: {
  w: number;
  d: number;
  h: number;
  mode: "hover" | "selected" | "selectedHover" | "locked";
}) {
  const color =
    mode === "locked"
      ? "#f97316"
      : mode === "hover"
        ? "#f4f6f8"
        : mode === "selectedHover"
          ? "#6ec8ff"
          : "#2f8fff";
  const fillOpacity =
    mode === "locked" ? 0.2 : mode === "hover" ? 0.14 : mode === "selectedHover" ? 0.28 : 0.16;
  const edgeOpacity = mode === "locked" ? 1 : mode === "hover" ? 0.85 : 1;
  const scale = mode === "selectedHover" ? 1.12 : 1.08;
  const edges = useMemo(
    () => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * scale, h * 1.04, d * scale)),
    [w, d, h, scale],
  );
  useEffect(() => () => edges.dispose(), [edges]);

  return (
    <group position={[0, h / 2, 0]} raycast={() => null}>
      <mesh raycast={() => null}>
        <boxGeometry args={[w * scale, h * 1.04, d * scale]} />
        <meshBasicMaterial color={color} transparent opacity={fillOpacity} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges} raycast={() => null}>
        <lineBasicMaterial color={color} transparent opacity={edgeOpacity} linewidth={2} />
      </lineSegments>
    </group>
  );
}

function Model({
  item,
  pose,
  selected,
}: {
  item: Exhibit;
  pose: MachinePose;
  selected?: boolean;
}) {
  switch (item.kind) {
    case "goupil":
      return <Goupil pose={pose} selected={selected} />;
    case "foton":
      return <Foton pose={pose} selected={selected} />;
    case "table":
      return <CadRoundTable selected={selected} />;
    case "chair":
      return <CadMetalChair selected={selected} />;
    case "counter":
      return <CadCounter pose={pose} selected={selected} />;
    case "stool":
      return <CadBarStool selected={selected} />;
    case "flag-cs":
      return <CadFlagContsystem selected={selected} />;
    case "flag-comet":
      return <CadFlagComet selected={selected} />;
    case "figure":
      return (
        <CadFigure
          selected={selected}
          figurePose={item.figurePose}
          figureOutfit={item.figureOutfit}
        />
      );
    case "pallet-forks":
      return <CadPalletForks selected={selected} />;
    default:
      return null;
  }
}

function ExhibitNode({
  item,
  pose,
  selected,
  hovered,
  lockedByOther,
  readOnly,
  interactionMode,
  dimensionsMode,
  boothShift,
  remoteTargets,
  onSelectObject,
  onSelectLocked,
  onContextMenu,
  onHover,
  onBind,
  onNudge,
}: {
  item: Exhibit;
  pose: MachinePose;
  selected: boolean;
  hovered: boolean;
  lockedByOther: boolean;
  readOnly?: boolean;
  interactionMode: InteractionMode;
  remoteTargets: MutableRefObject<Record<string, RemotePoseTarget>>;
  onSelectObject: (id: string) => boolean | Promise<boolean>;
  onSelectLocked: (id: string) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onHover: (id: string | null) => void;
  onBind: (id: string, object: THREE.Object3D | null) => void;
  onNudge: (dx: number, dz: number, dRot: number) => void;
  dimensionsMode: DimensionsMode;
  boothShift: BoothShift;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const onBindRef = useRef(onBind);
  const onNudgeRef = useRef(onNudge);
  const leftClickRef = useRef<{ x: number; y: number; pointerId: number; moved: boolean } | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean; pointerId: number } | null>(null);
  const stopDragRef = useRef<(() => void) | null>(null);
  const selectedRef = useRef(selected);
  const right = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const { camera, controls } = useThree();
  const base = defaultEnvelope(item);
  const fp = exhibitFootprint(item, pose);
  const sx = item.w / Math.max(1e-6, base.w);
  const sy = item.h / Math.max(1e-6, base.h);
  const sz = item.d / Math.max(1e-6, base.d);
  const canDragMove =
    selected && !readOnly && !lockedByOther && interactionMode === "move";

  useEffect(() => {
    onBindRef.current = onBind;
    onNudgeRef.current = onNudge;
    selectedRef.current = selected;
  });
  useEffect(() => {
    onBindRef.current(item.id, groupRef.current);
    return () => onBindRef.current(item.id, null);
  }, [item.id]);
  useEffect(() => () => stopDragRef.current?.(), []);

  const setOrbit = (enabled: boolean) => {
    const orbit = controls as { enabled?: boolean } | null;
    if (orbit && typeof orbit.enabled === "boolean") orbit.enabled = enabled;
  };

  const applyDrag = (dx: number, dy: number) => {
    if (dx === 0 && dy === 0) return;
    right.current.setFromMatrixColumn(camera.matrixWorld, 0);
    right.current.y = 0;
    if (right.current.lengthSq() < 1e-8) right.current.set(1, 0, 0);
    right.current.normalize();
    camera.getWorldDirection(look.current);
    look.current.y = 0;
    if (look.current.lengthSq() < 1e-8) look.current.set(0, 0, -1);
    look.current.normalize();
    const scale = 0.014;
    onNudgeRef.current(
      right.current.x * dx * scale + look.current.x * -dy * scale,
      right.current.z * dx * scale + look.current.z * -dy * scale,
      0,
    );
  };

  const startTranslateDrag = (event: ThreeEvent<PointerEvent>) => {
    if (dragRef.current) return;
    const pointerId = event.pointerId;
    dragRef.current = { x: event.clientX, y: event.clientY, moved: false, pointerId };
    leftClickRef.current = { x: event.clientX, y: event.clientY, pointerId, moved: false };
    beginSceneDrag();
    setOrbit(false);
    document.body.style.cursor = "grabbing";

    const onMove = (ev: PointerEvent) => {
      const state = dragRef.current;
      if (!state || ev.pointerId !== pointerId) return;
      const dx = ev.clientX - state.x;
      const dy = ev.clientY - state.y;
      if (!state.moved && Math.hypot(dx, dy) < SELECT_CLICK_PX) return;
      state.moved = true;
      if (leftClickRef.current) leftClickRef.current.moved = true;
      state.x = ev.clientX;
      state.y = ev.clientY;
      applyDrag(dx, dy);
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      stopDragRef.current = null;
      dragRef.current = null;
      leftClickRef.current = null;
      endSceneDrag();
      setOrbit(true);
      document.body.style.cursor = selectedRef.current ? "grab" : "";
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      end();
    };
    stopDragRef.current = end;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const openMenu = (clientX: number, clientY: number) => {
    if (readOnly) return;
    if (lockedByOther) {
      onSelectLocked(item.id);
      return;
    }
    onContextMenu(item.id, clientX, clientY);
  };

  // Označený + hover = výraznější modrá (ne stejný světlý hover jako u neoznačeného).
  const accentMode: "hover" | "selected" | "selectedHover" | "locked" | null = lockedByOther
    ? "locked"
    : selected && hovered
      ? "selectedHover"
      : hovered
        ? "hover"
        : selected
          ? "selected"
          : null;

  return (
    <>
    <RemotePoseLerp
      itemId={item.id}
      x={item.x}
      z={item.z}
      rot={item.rot}
      localSelected={selected && !readOnly}
      remoteTargets={remoteTargets}
    >
      <group
        ref={groupRef}
        scale={[sx, sy, sz]}
        onContextMenu={(event) => {
          event.stopPropagation();
          event.nativeEvent.preventDefault();
          openMenu(event.clientX, event.clientY);
        }}
        onPointerDown={(event) => {
          if (event.button === 2) {
            event.stopPropagation();
            event.nativeEvent.preventDefault();
            openMenu(event.clientX, event.clientY);
            return;
          }
          if (event.button !== 0) return;

          // Vybraný objekt: levé táhnutí = posun (ne pan kamery).
          if (canDragMove) {
            event.stopPropagation();
            event.nativeEvent.preventDefault();
            startTranslateDrag(event);
            return;
          }

          // Jinak: krátký klik/tap = výběr; tah = kamera; dlouhý stisk (touch) = menu.
          const pointerId = event.pointerId;
          const isTouch = event.pointerType === "touch";
          const gesture = { x: event.clientX, y: event.clientY, pointerId, moved: false };
          leftClickRef.current = gesture;
          let longPressTimer: number | null = null;
          const clearLongPress = () => {
            if (longPressTimer != null) {
              window.clearTimeout(longPressTimer);
              longPressTimer = null;
            }
          };
          if (isTouch && !readOnly) {
            longPressTimer = window.setTimeout(() => {
              longPressTimer = null;
              if (!leftClickRef.current || leftClickRef.current.moved) return;
              leftClickRef.current.moved = true; // zruší tap-select
              openMenu(gesture.x, gesture.y);
            }, LONG_PRESS_MS);
          }
          const onMove = (ev: PointerEvent) => {
            if (ev.pointerId !== pointerId || !leftClickRef.current) return;
            if (Math.hypot(ev.clientX - gesture.x, ev.clientY - gesture.y) > SELECT_CLICK_PX) {
              leftClickRef.current.moved = true;
              clearLongPress();
            }
          };
          const onUp = (ev: PointerEvent) => {
            if (ev.pointerId !== pointerId) return;
            clearLongPress();
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            const state = leftClickRef.current;
            leftClickRef.current = null;
            if (!state || state.moved) return;
            if (lockedByOther) {
              onSelectLocked(item.id);
              return;
            }
            onSelectObject(item.id);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onUp);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          if (isSceneDragging()) return;
          // Během tahu kamery hover nepřepínat.
          if (leftClickRef.current?.moved) return;
          onHover(item.id);
          document.body.style.cursor = lockedByOther ? "not-allowed" : !readOnly && selected ? "grab" : "pointer";
        }}
        onPointerOut={(event) => {
          event.stopPropagation();
          if (isSceneDragging()) return;
          if (leftClickRef.current?.moved || dragRef.current) return;
          onHover(null);
          document.body.style.cursor = "";
        }}
      >
        <Model item={item} pose={pose} selected={false} />
      </group>
      <EnvelopeDims objectRef={groupRef} selected={selected} mode={dimensionsMode} />
      {accentMode && <ModelAccent w={fp.w} d={fp.d} h={fp.h} mode={accentMode} />}
      {lockedByOther && hovered && (
        <Html center position={[0, fp.h + 0.32, 0]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded-full border border-orange-300/45 bg-orange-950/85 px-2 py-1 text-[11px] font-semibold text-orange-100 shadow-lg">
            Upravuje někdo jiný
          </div>
        </Html>
      )}
      {selected && !readOnly && interactionMode === "move" && (
        <TransformArrows w={fp.w} d={fp.d} onNudge={onNudge} />
      )}
    </RemotePoseLerp>
    <OverflowDims
      objectRef={groupRef}
      boothShift={boothShift}
      selected={selected}
      mode={dimensionsMode}
    />
    </>
  );
}

function SceneBody({
  items,
  boothShift,
  machines,
  hidden,
  selected,
  hovered,
  readOnly,
  interactionMode,
  dimensionsMode,
  onSelect,
  onSelectObject,
  onSelectLocked,
  onHover,
  onContextMenu,
  onNudge,
  foreignLocks = {},
  remoteTargets,
}: {
  items: Exhibit[];
  boothShift: BoothShift;
  machines: Record<string, MachinePose>;
  hidden: Record<string, boolean>;
  selected: string | null;
  hovered: string | null;
  readOnly?: boolean;
  interactionMode: InteractionMode;
  dimensionsMode: DimensionsMode;
  onSelect: (id: string | null) => void;
  onSelectObject: (id: string) => boolean | Promise<boolean>;
  onSelectLocked: (id: string) => void;
  onHover: (id: string | null) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onNudge: (dx: number, dz: number, dRot: number) => void;
  foreignLocks?: Record<string, true>;
  remoteTargets: MutableRefObject<Record<string, RemotePoseTarget>>;
}) {
  const [nodes, setNodes] = useState<Record<string, THREE.Object3D>>({});
  const boothSelected = selected === BOOTH_GROUP_ID;
  const boothLocked = !!foreignLocks[BOOTH_GROUP_ID];
  const bind = (id: string, object: THREE.Object3D | null) => {
    setNodes((prev) => {
      if (object && prev[id] === object) return prev;
      if (!object && !(id in prev)) return prev;
      const next = { ...prev };
      if (object) next[id] = object;
      else delete next[id];
      return next;
    });
  };
  const selectedObj = selected && selected !== BOOTH_GROUP_ID ? nodes[selected] : undefined;
  const hoverObj = hovered && !foreignLocks[hovered] ? nodes[hovered] : undefined;
  const foreignObjs = useMemo(
    () => Object.keys(foreignLocks).flatMap((id) => (nodes[id] ? [nodes[id]] : [])),
    [foreignLocks, nodes],
  );

  const hoverMeshes = useMemo(() => {
    // U označeného objektu nepoužívat světlý hover outline.
    if (!hoverObj || hovered === selected) return [];
    return collectMeshes(hoverObj);
  }, [hoverObj, hovered, selected]);

  const selectedMeshes = useMemo(() => {
    if (!selectedObj) return [];
    return collectMeshes(selectedObj);
  }, [selectedObj]);

  const selectedHover = !!selected && hovered === selected;
  const foreignMeshes = useMemo(() => foreignObjs.flatMap((object) => collectMeshes(object)), [foreignObjs]);
  const interactionBusy = useInteractionBusy();
  const showOutlines = !interactionBusy;

  return (
    <>
      <color attach="background" args={["#d5dbe2"]} />
      <hemisphereLight args={["#f2f6fb", "#c9beb0", 0.72]} />
      <ambientLight intensity={0.28} />
      <directionalLight
        position={[8, 16, 12]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-bias={-0.00012}
        shadow-normalBias={0.035}
      />
      <spotLight position={[-2, 9.6, 3]} angle={0.7} penumbra={0.7} intensity={30} color="#f7f4ee" />
      <spotLight position={[6, 9.6, 2]} angle={0.75} penumbra={0.65} intensity={36} color="#f7f4ee" />
      <spotLight position={[14, 9.6, 4]} angle={0.7} penumbra={0.7} intensity={24} color="#f7f4ee" />

      <Hall boothShift={boothShift} />
      <group position={[boothShift.x, 0, boothShift.z]}>
        <BoothPad
          selected={boothSelected}
          interactionMode={interactionMode}
          onNudge={readOnly || boothLocked || !boothSelected ? undefined : (dx, dz) => onNudge(dx, dz, 0)}
        />

        {items
          .filter((item) => !hidden[item.id])
          .map((item) => (
            <ExhibitNode
              key={item.id}
              item={item}
              pose={machines[item.id] ?? DEFAULT_MACHINE}
              selected={selected === item.id}
              hovered={hovered === item.id}
              lockedByOther={!!foreignLocks[item.id]}
              readOnly={readOnly}
              interactionMode={interactionMode}
              dimensionsMode={dimensionsMode}
              boothShift={boothShift}
              remoteTargets={remoteTargets}
              onSelectObject={onSelectObject}
              onSelectLocked={onSelectLocked}
              onContextMenu={onContextMenu}
              onHover={onHover}
              onBind={bind}
              onNudge={onNudge}
            />
          ))}
      </group>

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[5, 0, 8]}
        onPointerDown={(event) => {
          // Odznčení jen krátkým klikem — pan/rotace kamery výběr neruší.
          if (event.button !== 0) return;
          const pointerId = event.pointerId;
          const startX = event.clientX;
          const startY = event.clientY;
          let moved = false;
          const onMove = (ev: PointerEvent) => {
            if (ev.pointerId !== pointerId) return;
            if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > SELECT_CLICK_PX) moved = true;
          };
          const onUp = (ev: PointerEvent) => {
            if (ev.pointerId !== pointerId) return;
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            if (!moved) onSelect(null);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onUp);
        }}
      >
        <planeGeometry args={[60, 40]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <OrbitControls
        makeDefault
        enableDamping
        enableZoom={false}
        enablePan
        enableRotate
        dampingFactor={0.062}
        rotateSpeed={0.55}
        panSpeed={0.55}
        touches={{
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.PAN,
        }}
        maxPolarAngle={Math.PI / 2 - 0.04}
        minDistance={MIN_DISTANCE}
        maxDistance={MAX_DISTANCE}
        zoomToCursor
        screenSpacePanning
        mouseButtons={{
          LEFT: THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.ROTATE,
          RIGHT: -1 as unknown as THREE.MOUSE,
        }}
        target={[5.4 + boothShift.x, 1.25, 2.2 + boothShift.z]}
      />
      <DistanceAwareZoom minDistance={MIN_DISTANCE} maxDistance={MAX_DISTANCE} />

      {showOutlines && (
        <EffectComposer multisampling={0} autoClear={false} enabled={showOutlines}>
          <Outline
            selection={foreignMeshes}
            selectionLayer={12}
            edgeStrength={foreignMeshes.length ? 10 : 0}
            pulseSpeed={0}
            visibleEdgeColor="#f97316"
            hiddenEdgeColor="#fb923c"
            kernelSize={KernelSize.SMALL}
            xRay
          />
          <Outline
            selection={hoverMeshes}
            selectionLayer={10}
            edgeStrength={hoverMeshes.length ? 9 : 0}
            pulseSpeed={0}
            visibleEdgeColor="#f4f6f8"
            hiddenEdgeColor="#d8dee6"
            kernelSize={KernelSize.SMALL}
            xRay
          />
          <Outline
            selection={selectedMeshes}
            selectionLayer={11}
            edgeStrength={selectedMeshes.length ? (selectedHover ? 14 : 10) : 0}
            pulseSpeed={0}
            visibleEdgeColor={selectedHover ? "#6ec8ff" : "#2f8fff"}
            hiddenEdgeColor={selectedHover ? "#3aa0ef" : "#1a6fd4"}
            kernelSize={KernelSize.SMALL}
            xRay
          />
        </EffectComposer>
      )}
    </>
  );
}

export function CanvasScene(props: {
  items: Exhibit[];
  boothShift?: BoothShift;
  machines: Record<string, MachinePose>;
  hidden: Record<string, boolean>;
  selected: string | null;
  hovered: string | null;
  mode?: GizmoMode;
  readOnly?: boolean;
  interactionMode: InteractionMode;
  dimensionsMode: DimensionsMode;
  onSelect: (id: string | null) => void;
  onSelectObject: (id: string) => boolean | Promise<boolean>;
  onSelectLocked?: (id: string) => void;
  onHover: (id: string | null) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onMode?: (mode: GizmoMode) => void;
  onNudge: (dx: number, dz: number, dRot: number) => void;
  foreignLocks?: Record<string, true>;
  remoteTargets: MutableRefObject<Record<string, RemotePoseTarget>>;
}) {
  const boothShift = props.boothShift ?? DEFAULT_BOOTH_SHIFT;
  const onSelectLocked = props.onSelectLocked ?? (() => undefined);
  return (
    <Canvas
      className="touch-none"
      style={{ touchAction: "none" }}
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [7.6 + boothShift.x, 4.6, 15.8 + boothShift.z], fov: 38, near: 0.1, far: 120 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onCreated={({ gl }) => {
        gl.shadowMap.enabled = true;
        gl.shadowMap.type = THREE.PCFShadowMap;
        const el = gl.domElement;
        el.style.touchAction = "none";
        el.addEventListener("contextmenu", (event) => event.preventDefault());
        el.addEventListener("auxclick", (event) => {
          if (event.button === 1) event.preventDefault();
        });
        el.addEventListener("pointerdown", (event) => {
          if (event.button === 1) event.preventDefault();
        });
      }}
    >
      <Suspense fallback={null}>
        <SceneBody {...props} boothShift={boothShift} onSelectLocked={onSelectLocked} />
      </Suspense>
    </Canvas>
  );
}
