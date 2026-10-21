"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { EffectComposer, Outline } from "@react-three/postprocessing";
import { KernelSize } from "postprocessing";
import * as THREE from "three";
import {
  BOOTH_GROUP_ID,
  DEFAULT_BOOTH_SHIFT,
  DEFAULT_LAYOUT,
  DEFAULT_MACHINE,
  footprintOutside,
  type BoothShift,
  type Exhibit,
  type InteractionMode,
  type MachinePose,
} from "@/lib/layout";
import { Foton, Goupil } from "./vehicles";
import { CounterControlsPanel } from "./CounterControls";
import { VehicleControlsPanel } from "./VehicleControls";
import { TransformArrows } from "./TransformArrows";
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

const PANEL_W = 260;
const MIN_DISTANCE = 0.28;
const MAX_DISTANCE = 48;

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
  mode: "hover" | "selected";
}) {
  const color = mode === "hover" ? "#e8c86a" : "#2f8fff";
  const fillOpacity = mode === "hover" ? 0.055 : 0.1;
  const edgeOpacity = mode === "hover" ? 0.42 : 0.95;
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * 1.06, h, d * 1.06)), [w, d, h]);
  useEffect(() => () => edges.dispose(), [edges]);

  return (
    <group position={[0, h / 2, 0]} raycast={() => null}>
      <mesh raycast={() => null}>
        <boxGeometry args={[w * 1.06, h, d * 1.06]} />
        <meshBasicMaterial color={color} transparent opacity={fillOpacity} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges} raycast={() => null}>
        <lineBasicMaterial color={color} transparent opacity={edgeOpacity} />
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

function isPrimaryPointer(event: ThreeEvent<PointerEvent>) {
  return event.button === 0;
}

function ObjectHud({
  item,
  pose,
  onPose,
}: {
  item: Exhibit;
  pose?: MachinePose;
  onPose: (id: string, patch: Partial<MachinePose>) => void;
}) {
  const vehicle = item.kind === "goupil" || item.kind === "foton";
  const counter = item.kind === "counter";

  if (counter && pose) {
    return (
      <Html
        zIndexRange={[80, 0]}
        style={{ pointerEvents: "auto" }}
        calculatePosition={() => [Math.max(16, window.innerWidth - PANEL_W - 12), 14]}
      >
        <div onPointerDown={(event) => event.stopPropagation()}>
          <CounterControlsPanel
            itemId={item.id}
            name={item.name}
            pose={pose}
            footprintWarn={footprintOutside(item)}
            onPose={onPose}
          />
        </div>
      </Html>
    );
  }

  if (!vehicle || !pose || (item.kind !== "goupil" && item.kind !== "foton")) {
    return (
      <Html
        zIndexRange={[80, 0]}
        style={{ pointerEvents: "auto" }}
        calculatePosition={() => [Math.max(16, window.innerWidth - PANEL_W - 12), 14]}
      >
        <div
          className="w-[240px] rounded-2xl border border-white/20 bg-[#0c121c]/92 p-3 text-white shadow-xl backdrop-blur-md"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="truncate text-[15px] font-semibold">{item.name}</div>
          <p className="mt-1 text-[11px] text-white/60">Táhni modelem pro posun · oblouky pro otočení</p>
          {footprintOutside(item) && (
            <p className="mt-2 text-xs font-medium text-[#f0b429]">Půdorys přesahuje plochu.</p>
          )}
        </div>
      </Html>
    );
  }

  return (
    <Html
      zIndexRange={[90, 0]}
      style={{ pointerEvents: "auto" }}
      calculatePosition={() => [Math.max(0, window.innerWidth - PANEL_W), 0]}
    >
      <div
        className="border-l border-sky-400/30 bg-[#0a1018]/96 text-white shadow-[-12px_0_40px_rgba(0,0,0,0.45)] backdrop-blur-xl"
        style={{ width: PANEL_W, height: "100vh" }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <VehicleControlsPanel
          itemId={item.id}
          name={item.name}
          pose={pose}
          kind={item.kind}
          footprintWarn={footprintOutside(item)}
          onPose={onPose}
        />
      </div>
    </Html>
  );
}

function ExhibitNode({
  item,
  pose,
  selected,
  hovered,
  readOnly,
  interactionMode,
  onContextMenu,
  onHover,
  onBind,
  onNudge,
  onPose,
}: {
  item: Exhibit;
  pose: MachinePose;
  selected: boolean;
  hovered: boolean;
  readOnly?: boolean;
  interactionMode: InteractionMode;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onHover: (id: string | null) => void;
  onBind: (id: string, object: THREE.Object3D | null) => void;
  onNudge: (dx: number, dz: number, dRot: number) => void;
  onPose: (id: string, patch: Partial<MachinePose>) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const onBindRef = useRef(onBind);
  const onNudgeRef = useRef(onNudge);
  const selectedRef = useRef(selected);
  const drag = useRef<{ x: number; y: number; moved: boolean; pointerId: number } | null>(null);
  const stopDragRef = useRef<(() => void) | null>(null);
  const { camera, controls } = useThree();
  const right = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const canMove = !readOnly && interactionMode === "move" && selected;

  const base = defaultEnvelope(item);
  const sx = item.w / Math.max(1e-6, base.w);
  const sy = item.h / Math.max(1e-6, base.h);
  const sz = item.d / Math.max(1e-6, base.d);

  useEffect(() => {
    onBindRef.current = onBind;
    onNudgeRef.current = onNudge;
    selectedRef.current = selected;
  });
  useEffect(() => {
    onBindRef.current(item.id, groupRef.current);
    return () => onBindRef.current(item.id, null);
  }, [item.id]);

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

  useEffect(() => () => stopDragRef.current?.(), []);

  const openMenu = (clientX: number, clientY: number) => {
    if (readOnly) return;
    onContextMenu(item.id, clientX, clientY);
  };

  const showHover = hovered && !selected;
  const showSelected = selected && !hovered;

  return (
    <group position={[item.x, 0, item.z]} rotation={[0, (item.rot * Math.PI) / 180, 0]}>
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
          if (!isPrimaryPointer(event)) return;
          if (!canMove) return;
          event.stopPropagation();
          if (drag.current) return;
          const pointerId = event.pointerId;
          drag.current = { x: event.clientX, y: event.clientY, moved: false, pointerId };
          beginSceneDrag();
          setOrbit(false);
          document.body.style.cursor = "grabbing";

          const onMove = (ev: PointerEvent) => {
            const state = drag.current;
            if (!state || ev.pointerId !== pointerId) return;
            const dx = ev.clientX - state.x;
            const dy = ev.clientY - state.y;
            if (!state.moved && Math.hypot(dx, dy) < 4) return;
            state.moved = true;
            state.x = ev.clientX;
            state.y = ev.clientY;
            applyDrag(dx, dy);
          };
          const end = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            stopDragRef.current = null;
            if (!drag.current) return;
            drag.current = null;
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
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          if (isSceneDragging()) return;
          onHover(item.id);
          document.body.style.cursor = canMove ? "grab" : "pointer";
        }}
        onPointerOut={(event) => {
          event.stopPropagation();
          if (isSceneDragging()) return;
          onHover(null);
          document.body.style.cursor = "";
        }}
      >
        <Model item={item} pose={pose} selected={selected && interactionMode === "move"} />
      </group>
      {showHover && <ModelAccent w={item.w} d={item.d} h={item.h} mode="hover" />}
      {showSelected && <ModelAccent w={item.w} d={item.d} h={item.h} mode="selected" />}
      {selected && !readOnly && interactionMode === "move" && (
        <>
          <TransformArrows w={item.w} d={item.d} onNudge={onNudge} />
          <ObjectHud item={item} pose={pose} onPose={onPose} />
        </>
      )}
    </group>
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
  onSelect,
  onHover,
  onContextMenu,
  onNudge,
  onPose,
}: {
  items: Exhibit[];
  boothShift: BoothShift;
  machines: Record<string, MachinePose>;
  hidden: Record<string, boolean>;
  selected: string | null;
  hovered: string | null;
  readOnly?: boolean;
  interactionMode: InteractionMode;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onNudge: (dx: number, dz: number, dRot: number) => void;
  onPose: (id: string, patch: Partial<MachinePose>) => void;
}) {
  const [nodes, setNodes] = useState<Record<string, THREE.Object3D>>({});
  const boothSelected = selected === BOOTH_GROUP_ID;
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
  const hoverObj = hovered && hovered !== selected ? nodes[hovered] : undefined;

  const hoverMeshes = useMemo(() => {
    if (!hoverObj) return [];
    return collectMeshes(hoverObj);
  }, [hoverObj, hovered]);

  const selectedMeshes = useMemo(() => {
    if (!selectedObj || hovered === selected) return [];
    return collectMeshes(selectedObj);
  }, [selectedObj, selected, hovered]);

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
          onContextMenu={readOnly ? undefined : (x, y) => onContextMenu(BOOTH_GROUP_ID, x, y)}
          onNudge={readOnly ? undefined : (dx, dz) => onNudge(dx, dz, 0)}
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
              readOnly={readOnly}
              interactionMode={interactionMode}
              onContextMenu={onContextMenu}
              onHover={onHover}
              onBind={bind}
              onNudge={onNudge}
              onPose={onPose}
            />
          ))}
      </group>

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[5, 0, 8]}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          onSelect(null);
        }}
      >
        <planeGeometry args={[60, 40]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <OrbitControls
        makeDefault
        enableDamping
        enableZoom={false}
        dampingFactor={0.048}
        rotateSpeed={0.52}
        panSpeed={0.58}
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

      <EffectComposer multisampling={4} autoClear={false}>
        <Outline
          selection={hoverMeshes}
          selectionLayer={10}
          edgeStrength={hoverMeshes.length ? 3.2 : 0}
          pulseSpeed={0.2}
          visibleEdgeColor="#d4b45a"
          hiddenEdgeColor="#c9a24a"
          kernelSize={KernelSize.SMALL}
          blur
          xRay
        />
        <Outline
          selection={selectedMeshes}
          selectionLayer={11}
          edgeStrength={selectedMeshes.length ? 8 : 0}
          pulseSpeed={0.25}
          visibleEdgeColor="#2f8fff"
          hiddenEdgeColor="#1a6fd4"
          kernelSize={KernelSize.MEDIUM}
          blur
          xRay
        />
      </EffectComposer>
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
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onMode?: (mode: GizmoMode) => void;
  onNudge: (dx: number, dz: number, dRot: number) => void;
  onPose: (id: string, patch: Partial<MachinePose>) => void;
}) {
  const boothShift = props.boothShift ?? DEFAULT_BOOTH_SHIFT;
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [7.6 + boothShift.x, 4.6, 15.8 + boothShift.z], fov: 38, near: 0.1, far: 120 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onCreated={({ gl }) => {
        gl.shadowMap.enabled = true;
        gl.shadowMap.type = THREE.PCFShadowMap;
        gl.domElement.addEventListener("contextmenu", (event) => event.preventDefault());
      }}
    >
      <Suspense fallback={null}>
        <SceneBody {...props} boothShift={boothShift} />
      </Suspense>
    </Canvas>
  );
}
