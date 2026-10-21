// @ts-nocheck
/** Auto-ported CAD vehicle (ranger-cad) from HTML simulator. */
import * as THREE from "three";

export function createRangerCad() {
  const DIMENSIONS = {
      totalLength: 5.277,      // 5277 mm
      frontOverhang: 0.905,    // 905 mm
      wheelbase: 3.220,        // 3220 mm
      rearOverhang: 1.152,     // 1152 mm
      stowedHeight: 2.800,     // 2800 mm (top of basket guardrail)
      cabWidth: 1.860,         // 1860 mm body width
      outriggerMaxSpan: 2.910, // 2910 mm extended outrigger span
      frontAxleX: 1.610,       // +1610 mm from wheelbase center
      rearAxleX: -1.610,       // -1610 mm from wheelbase center
      frontBumperX: 1.610 + 0.905, // +2.515 m
      rearEndX: -1.610 - 1.152,    // -2.762 m
      frontOutriggerX: -0.350,     // Right behind Single Cab (as in photo & drawing)
      rearOutriggerX: -2.280       // Behind rear wheels under bed
  };
  const state = {
    target: {
      beamExt: 0, frontJackDown: 0, rearJackDown: 0,
      turretDeg: 0, lowerBoom: 0, upperBoom: 0, telescope: 0,
      basketRotDeg: 0, steeringDeg: 0, shutterOpen: 0, doorsOpen: 0
    },
    current: {
      beamExt: 0, frontJackDown: 0, rearJackDown: 0,
      turretDeg: 0, lowerBoom: 0, upperBoom: 0, telescope: 0,
      basketRotDeg: 0, steeringDeg: 0, shutterOpen: 0, doorsOpen: 0
    },
    showDimensions: false,
    showEnvelope: false,
    showRearBox: true,
  };
  let vehicleRoot, chassisSuspendGroup;
  let frontWheelPivotL, frontWheelPivotR;
  let doorPivotL, doorPivotR;
  let shutterSlatsGroup, rearCabinetBoxGroup, workEnvelopeGroup;
  const outriggers = { fl: {}, fr: {}, rl: {}, rr: {} };
  let turretGroup, lowerBoomGroup, lowerParallelLinkGroup;
  let knuckleRiserGroup, upperBoomGroup, teleBoom1Group, teleBoom2Group;
  let jibCarrierGroup, basketRotateGroup, basketFloorMarker;
  const hydraulicCylinders = [];
  let dimensionGroup;
  const dimLabels = [];
  let mats;
  let beaconPointLight = null;
  let elapsed = 0;

  function createCometShutterTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      // Anodized aluminum roller shutter slats
      for (let y = 0; y < 512; y += 24) {
          const grad = ctx.createLinearGradient(0, y, 0, y + 24);
          grad.addColorStop(0, '#e2e8f0');
          grad.addColorStop(0.5, '#cbd5e1');
          grad.addColorStop(0.9, '#94a3b8');
          grad.addColorStop(1, '#475569');
          ctx.fillStyle = grad;
          ctx.fillRect(0, y, 1024, 24);
      }

      // Blue CO.ME.T. crane icon & logo in the center of the shutter (exact match to photo!)
      ctx.save();
      ctx.strokeStyle = '#1e3a8a';
      ctx.fillStyle = '#1e3a8a';
      ctx.lineWidth = 8;

      // Crane boom graphic above text
      ctx.beginPath();
      ctx.moveTo(290, 265);
      ctx.lineTo(275, 195);
      ctx.lineTo(685, 212);
      ctx.stroke();

      // Little basket icon at the right end of crane graphic
      ctx.strokeRect(685, 185, 36, 42);

      // Bold "CO.ME.T." text
      ctx.font = 'italic 900 76px Inter, Arial, sans-serif';
      ctx.fillText('CO.ME.T.', 335, 275);
      ctx.restore();

      // Bottom black rubber weather seal & 4 latch handles (as seen in photo image_260179.jpg)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 488, 1024, 24);
      [140, 380, 640, 880].forEach(lx => {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(lx - 22, 445, 44, 32);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(lx - 10, 455, 20, 12);
      });

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      return tex;
  }

  function createHazardStripeTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#dc2626';
      const stripeW = 34;
      for (let x = -128; x < canvas.width + 128; x += stripeW * 2) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + stripeW, 0);
          ctx.lineTo(x + stripeW - 72, canvas.height);
          ctx.lineTo(x - 72, canvas.height);
          ctx.closePath();
          ctx.fill();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return tex;
  }

  function createControlPanelDecalTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      // Brushed aluminum control box face
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 0, 256, 256);

      // Top white instruction & safety pictograms sticker
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18, 16, 150, 75);
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 16, 150, 75);

      // Little safety circles inside sticker
      [42, 74, 106, 138].forEach((cx, i) => {
          ctx.fillStyle = i % 2 === 0 ? '#1d4ed8' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(cx, 44, 11, 0, Math.PI * 2);
          ctx.fill();
      });

      // Blue info band below sticker
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(18, 92, 150, 32);

      // Blue 230V IP44 industrial socket on the lower-left (visible in photo!)
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(54, 178, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.stroke();

      return new THREE.CanvasTexture(canvas);
  }

  function createLicensePlateTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 112;
      const ctx = canvas.getContext('2d');

      // Black plate holder border
      ctx.fillStyle = '#111318';
      ctx.fillRect(0, 0, 512, 112);

      // Crisp white EU plate face
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(10, 10, 492, 92, 6);
      ctx.fill();

      // Left EU blue strip (CZ)
      ctx.fillStyle = '#003399';
      ctx.fillRect(10, 10, 50, 92);

      // EU yellow star ring + CZ
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(35, 36, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('CZ', 35, 86);

      // Bold CONTSYSTEM lettering
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 44px Inter, Arial, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('CONTSYSTEM', 284, 58);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = -1;
      tex.offset.x = 1;
      return tex;
  }

  function createGrilleMeshTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      // Base matte charcoal-black plastic of T6 Facelift grille
      ctx.fillStyle = '#14171c';
      ctx.fillRect(0, 0, 1024, 512);

      // Subtle outer bezel highlight
      ctx.strokeStyle = '#2a303a';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 1008, 496);

      // Deep dark radiator cavity inside the grille opening
      ctx.fillStyle = '#060709';
      ctx.beginPath();
      ctx.roundRect(42, 78, 940, 396, 18);
      ctx.fill();

      // Honeycomb hex mesh inside the cavity
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(46, 82, 932, 388, 16);
      ctx.clip();

      const hexR = 13;
      const hexH = hexR * Math.sqrt(3);
      for (let row = 2; row < 26; row++) {
          for (let col = 1; col < 52; col++) {
              const cx = col * hexR * 1.5 + (row % 2 ? hexR * 0.75 : 0);
              const cy = row * hexH * 0.5;
              ctx.beginPath();
              for (let i = 0; i < 6; i++) {
                  const a = (Math.PI / 3) * i + Math.PI / 6;
                  const px = cx + hexR * 0.88 * Math.cos(a);
                  const py = cy + hexR * 0.88 * Math.sin(a);
                  if (i === 0) ctx.moveTo(px, py);
                  else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.fillStyle = '#07090c';
              ctx.fill();
              ctx.strokeStyle = '#252a33';
              ctx.lineWidth = 2.0;
              ctx.stroke();
          }
      }

      // Characteristic T6 Facelift upper & lower horizontal nostril recesses flanking center
      [
          { y: 102, h: 92 },
          { y: 344, h: 92 }
      ].forEach(slot => {
          // Left & right nostril cutouts
          [82, 572].forEach(sx => {
              ctx.fillStyle = '#030405';
              ctx.beginPath();
              ctx.roundRect(sx, slot.y, 370, slot.h, 14);
              ctx.fill();
              ctx.strokeStyle = '#2a303a';
              ctx.lineWidth = 5;
              ctx.stroke();
          });
      });

      // Prominent central horizontal bar across the grille (interrupted by Ford oval boss)
      const barGrad = ctx.createLinearGradient(0, 206, 0, 332);
      barGrad.addColorStop(0, '#2b313b');
      barGrad.addColorStop(0.25, '#1d2128');
      barGrad.addColorStop(0.85, '#14171c');
      barGrad.addColorStop(1, '#0b0d10');
      ctx.fillStyle = barGrad;
      ctx.fillRect(46, 206, 932, 126);

      // Recessed nostril slots inside the central bar on left and right of the Ford emblem
      [96, 616].forEach(nx => {
          ctx.fillStyle = '#050608';
          ctx.beginPath();
          ctx.roundRect(nx, 232, 310, 74, 12);
          ctx.fill();
          ctx.strokeStyle = '#2d333d';
          ctx.lineWidth = 4;
          ctx.stroke();
      });

      ctx.restore();

      // Top bezel bar with stamped/embossed "R A N G E R" lettering (T6 Facelift signature detail)
      const topGrad = ctx.createLinearGradient(0, 6, 0, 78);
      topGrad.addColorStop(0, '#262b34');
      topGrad.addColorStop(1, '#14171d');
      ctx.fillStyle = topGrad;
      ctx.fillRect(24, 8, 976, 68);

      ctx.font = '800 34px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const letters = ['R', 'A', 'N', 'G', 'E', 'R'];
      const startX = 262;
      const step = 100;
      letters.forEach((ch, i) => {
          const lx = startX + i * step;
          ctx.fillStyle = '#383f4b';
          ctx.fillText(ch, lx, 44);
          ctx.fillStyle = '#090b0e';
          ctx.fillText(ch, lx, 41);
      });

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 8;
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = -1;
      tex.offset.x = 1;
      return tex;
  }

  function createRangerHeadlightTexture(side) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      // Smoked dark-chrome headlight housing background
      const bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#11151c');
      bg.addColorStop(0.5, '#1e2530');
      bg.addColorStop(1, '#0f1319');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 256);

      // Outer dark weatherseal border
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 14;
      ctx.strokeRect(4, 4, 504, 248);

      // Top smoked eyebrow trim line
      ctx.fillStyle = '#262e3b';
      ctx.fillRect(14, 12, 484, 22);

      // Inner high-beam faceted chrome reflector bowl (near grille, u ~ 0.1..0.48)
      const innerBowl = ctx.createRadialGradient(145, 118, 8, 145, 118, 95);
      innerBowl.addColorStop(0, '#ffffff');
      innerBowl.addColorStop(0.35, '#e2e8f0');
      innerBowl.addColorStop(0.75, '#64748b');
      innerBowl.addColorStop(1, '#1e293b');
      ctx.fillStyle = innerBowl;
      ctx.beginPath();
      ctx.roundRect(42, 42, 195, 138, 22);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Vertical reflector facets in inner bowl
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let x = 68; x < 220; x += 22) {
          ctx.beginPath();
          ctx.moveTo(x, 48);
          ctx.lineTo(x, 174);
          ctx.stroke();
      }

      // Halogen bulb cap at center of inner bowl
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(140, 112, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(136, 108, 9, 0, Math.PI * 2);
      ctx.fill();

      // Bottom-inner Amber Turn Signal strip (characteristic orange blinker along lower inner edge)
      const amberGrad = ctx.createLinearGradient(36, 184, 245, 236);
      amberGrad.addColorStop(0, '#f59e0b');
      amberGrad.addColorStop(0.5, '#fbbf24');
      amberGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = amberGrad;
      ctx.beginPath();
      ctx.roundRect(38, 184, 205, 48, 10);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      for (let x = 52; x < 235; x += 14) {
          ctx.beginPath();
          ctx.moveTo(x, 186);
          ctx.lineTo(x, 230);
          ctx.stroke();
      }

      // Outer Main Projector Lamp (u ~ 0.52..0.90) with thick chrome shroud ring
      const shroudGrad = ctx.createRadialGradient(355, 118, 38, 355, 118, 92);
      shroudGrad.addColorStop(0, '#0f172a');
      shroudGrad.addColorStop(0.52, '#cbd5e1');
      shroudGrad.addColorStop(0.74, '#f8fafc');
      shroudGrad.addColorStop(0.90, '#475569');
      shroudGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = shroudGrad;
      ctx.beginPath();
      ctx.arc(355, 118, 88, 0, Math.PI * 2);
      ctx.fill();

      // Projector glass sphere lens
      const lensGrad = ctx.createRadialGradient(342, 104, 6, 355, 118, 54);
      lensGrad.addColorStop(0, '#ffffff');
      lensGrad.addColorStop(0.28, '#bae6fd');
      lensGrad.addColorStop(0.65, '#1e3a5f');
      lensGrad.addColorStop(1, '#090d16');
      ctx.fillStyle = lensGrad;
      ctx.beginPath();
      ctx.arc(355, 118, 52, 0, Math.PI * 2);
      ctx.fill();

      // Diagonal glass specular reflection streak across headlight cover
      const gloss = ctx.createLinearGradient(0, 0, 512, 256);
      gloss.addColorStop(0, 'rgba(255,255,255,0.18)');
      gloss.addColorStop(0.45, 'rgba(255,255,255,0.04)');
      gloss.addColorStop(0.55, 'rgba(255,255,255,0.22)');
      gloss.addColorStop(1, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 0, 512, 256);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 8;
      return tex;
  }

  function createRangerLetteringTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, 0, 96);
      grad.addColorStop(0, '#252a33');
      grad.addColorStop(1, '#14171c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 96);

      // Stamped/embossed "R A N G E R" across top grille bar
      ctx.font = '800 46px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const letters = ['R', 'A', 'N', 'G', 'E', 'R'];
      const startX = 212;
      const step = 120;
      letters.forEach((ch, i) => {
          const x = startX + i * step;
          ctx.fillStyle = '#3a414e';
          ctx.fillText(ch, x, 52);
          ctx.fillStyle = '#080a0d';
          ctx.fillText(ch, x, 48);
      });

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = -1;
      tex.offset.x = 1;
      return tex;
  }

  function createFordOvalTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');

      ctx.clearRect(0, 0, 256, 128);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(128, 64, 118, 54, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#003478';
      ctx.beginPath();
      ctx.ellipse(128, 64, 106, 44, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic bold 52px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Ford', 128, 66);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = -1;
      tex.offset.x = 1;
      return tex;
  }

  function createCometBoomLogoTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 512, 128);

      // Blue crane boom graphic + italic CO.ME.T. lettering (visible on the white diagonal boom in photo!)
      ctx.strokeStyle = '#1e3a8a';
      ctx.fillStyle = '#1e3a8a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(68, 86);
      ctx.lineTo(56, 30);
      ctx.lineTo(420, 42);
      ctx.stroke();
      ctx.strokeRect(420, 24, 28, 32);

      ctx.font = 'italic 900 58px Inter, Arial, sans-serif';
      ctx.fillText('CO.ME.T.', 98, 96);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      return tex;
  }

  // ============================================================================
  // SHARED MATERIALS PALETTE
  // ============================================================================
  mats = {};
  function initMaterials() {
      // Crisp pure utility white body paint (matches the real Contsystem Ranger photo)
      mats.rangerSilver = new THREE.MeshStandardMaterial({
          color: 0xf7f9fc,
          roughness: 0.24,
          metalness: 0.14
      });
      mats.boomWhite = new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.25,
          metalness: 0.12
      });
      mats.boomLogoSide = new THREE.MeshStandardMaterial({
          map: createCometBoomLogoTexture(),
          roughness: 0.25,
          metalness: 0.12
      });
      mats.cometGreen = new THREE.MeshStandardMaterial({
          color: 0x16a34a,
          roughness: 0.30,
          metalness: 0.20
      });
      mats.shutterDoor = new THREE.MeshStandardMaterial({
          map: createCometShutterTexture(),
          roughness: 0.35,
          metalness: 0.55
      });
      mats.controlDecal = new THREE.MeshStandardMaterial({
          map: createControlPanelDecalTexture(),
          roughness: 0.4,
          metalness: 0.3
      });
      mats.fordOval = new THREE.MeshStandardMaterial({
          map: createFordOvalTexture(),
          roughness: 0.2,
          metalness: 0.5,
          transparent: true
      });
      mats.grilleMesh = new THREE.MeshStandardMaterial({
          map: createGrilleMeshTexture(),
          color: 0xffffff,
          roughness: 0.62,
          metalness: 0.28
      });
      mats.grilleBar = new THREE.MeshStandardMaterial({
          color: 0x2b313c,
          roughness: 0.34,
          metalness: 0.38
      });
      mats.grilleCavity = new THREE.MeshStandardMaterial({
          color: 0x050608,
          roughness: 0.88,
          metalness: 0.10
      });
      mats.headlightLens = new THREE.MeshPhysicalMaterial({
          color: 0xdbeafe,
          transparent: true,
          opacity: 0.32,
          roughness: 0.04,
          metalness: 0.05,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 0.95
      });
      mats.rangerLettering = new THREE.MeshStandardMaterial({
          map: createRangerLetteringTexture(),
          roughness: 0.55,
          metalness: 0.2
      });
      mats.licensePlate = new THREE.MeshStandardMaterial({
          map: createLicensePlateTexture(),
          roughness: 0.45,
          metalness: 0.15
      });
      mats.headlightLeft = new THREE.MeshPhysicalMaterial({
          map: createRangerHeadlightTexture(-1),
          roughness: 0.10,
          metalness: 0.15,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05
      });
      mats.headlightRight = new THREE.MeshPhysicalMaterial({
          map: createRangerHeadlightTexture(1),
          roughness: 0.10,
          metalness: 0.15,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05
      });
      mats.blackTrim = new THREE.MeshStandardMaterial({
          color: 0x181b20,
          roughness: 0.62,
          metalness: 0.15
      });
      mats.chassisBlack = new THREE.MeshStandardMaterial({
          color: 0x111318,
          roughness: 0.5,
          metalness: 0.4
      });
      mats.tireRubber = new THREE.MeshStandardMaterial({
          color: 0x141619,
          roughness: 0.86,
          metalness: 0.05
      });
      mats.steelRimSilver = new THREE.MeshStandardMaterial({
          color: 0xb8c2cc,
          roughness: 0.32,
          metalness: 0.75
      });
      mats.chrome = new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          roughness: 0.12,
          metalness: 0.92
      });
      mats.aluminum = new THREE.MeshStandardMaterial({
          color: 0xd1d5db,
          roughness: 0.34,
          metalness: 0.72
      });
      mats.glass = new THREE.MeshPhysicalMaterial({
          color: 0x1e293b,
          transparent: true,
          opacity: 0.54,
          roughness: 0.08,
          metalness: 0.1,
          reflectivity: 0.9
      });
      mats.headlightGlow = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xe0f2fe,
          emissiveIntensity: 0.9,
          roughness: 0.15
      });
      mats.taillightRed = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0x991b1b,
          emissiveIntensity: 0.55,
          roughness: 0.2
      });
      mats.amberSignal = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.6,
          roughness: 0.2
      });
      mats.hazardStripe = new THREE.MeshStandardMaterial({
          map: createHazardStripeTexture(),
          roughness: 0.4,
          metalness: 0.2
      });
  }

  // Helper: Creates a smooth parametric 3D surface patch with computed vertex normals
  function createParametricSurface(uSegs, vSegs, evalPtFn, material, doubleSided = false) {
      const geo = new THREE.BufferGeometry();
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let iu = 0; iu <= uSegs; iu++) {
          const u = iu / uSegs;
          for (let iv = 0; iv <= vSegs; iv++) {
              const v = iv / vSegs;
              const p = evalPtFn(u, v);
              positions.push(p.x, p.y, p.z);
              uvs.push(u, v);
          }
      }

      const stride = vSegs + 1;
      for (let iu = 0; iu < uSegs; iu++) {
          for (let iv = 0; iv < vSegs; iv++) {
              const a = iu * stride + iv;
              const b = (iu + 1) * stride + iv;
              const c = (iu + 1) * stride + (iv + 1);
              const d = iu * stride + (iv + 1);
              indices.push(a, d, b);
              indices.push(b, d, c);
          }
      }

      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();

      const matToUse = doubleSided ? material.clone() : material;
      if (doubleSided) matToUse.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(geo, matToUse);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
  }

  // ============================================================================
  // DYNAMIC HYDRAULIC CYLINDER HELPER
  // ============================================================================
  function createHydraulicCylinder(barrelRadius, rodRadius, barrelLen, colorMat) {
      const barrelGroup = new THREE.Group();
      const barrelGeo = new THREE.CylinderGeometry(barrelRadius, barrelRadius, barrelLen, 16);
      barrelGeo.rotateX(Math.PI / 2);
      barrelGeo.translate(0, 0, barrelLen / 2);
      const barrelMesh = new THREE.Mesh(barrelGeo, colorMat || mats.cometGreen);
      barrelMesh.castShadow = true;
      barrelGroup.add(barrelMesh);

      const capGeo = new THREE.CylinderGeometry(barrelRadius * 1.12, barrelRadius * 1.12, 0.04, 16);
      capGeo.rotateX(Math.PI / 2);
      capGeo.translate(0, 0, barrelLen);
      barrelGroup.add(new THREE.Mesh(capGeo, mats.chassisBlack));

      const rodGroup = new THREE.Group();
      const rodGeo = new THREE.CylinderGeometry(rodRadius, rodRadius, barrelLen * 1.15, 16);
      rodGeo.rotateX(Math.PI / 2);
      rodGeo.translate(0, 0, (barrelLen * 1.15) / 2);
      const rodMesh = new THREE.Mesh(rodGeo, mats.chrome);
      rodMesh.castShadow = true;
      rodGroup.add(rodMesh);

      return { barrelGroup, rodGroup };
  }

  function registerHydraulicLink(parentA, localPosA, parentB, localPosB, barrelR, rodR, barrelLen, mat) {
      const { barrelGroup, rodGroup } = createHydraulicCylinder(barrelR, rodR, barrelLen, mat);
      barrelGroup.position.copy(localPosA);
      rodGroup.position.copy(localPosB);
      parentA.add(barrelGroup);
      parentB.add(rodGroup);
      hydraulicCylinders.push({ barrelGroup, rodGroup });
  }

  function updateAllHydraulicCylinders() {
      const worldA = new THREE.Vector3();
      const worldB = new THREE.Vector3();
      for (const cyl of hydraulicCylinders) {
          cyl.barrelGroup.getWorldPosition(worldA);
          cyl.rodGroup.getWorldPosition(worldB);
          cyl.barrelGroup.lookAt(worldB);
          cyl.rodGroup.lookAt(worldA);
      }
  }

  // ============================================================================
  // BUILD FORD RANGER XL 16" SILVER STEEL WHEELS & ALL-TERRAIN TIRES
  // ============================================================================
  function createFordRangerWheel() {
      const wheelGroup = new THREE.Group();
      const outerRadius = 0.390; // 780mm off-road 4x4 tire diameter
      const tireWidth = 0.245;

      // Main tire tread cylinder
      const tireGeo = new THREE.CylinderGeometry(outerRadius, outerRadius, tireWidth, 36);
      tireGeo.rotateX(Math.PI / 2);
      const tireMesh = new THREE.Mesh(tireGeo, mats.tireRubber);
      tireMesh.castShadow = true;
      tireMesh.receiveShadow = true;
      wheelGroup.add(tireMesh);

      // Sidewall rounded torus rings
      const torusGeo = new THREE.TorusGeometry(outerRadius - 0.042, 0.045, 14, 36);
      const sideL = new THREE.Mesh(torusGeo, mats.tireRubber);
      sideL.position.z = tireWidth / 2 - 0.025;
      const sideR = new THREE.Mesh(torusGeo, mats.tireRubber);
      sideR.position.z = -tireWidth / 2 + 0.025;
      wheelGroup.add(sideL, sideR);

      // Silver heavy-duty XL steel rim (as seen in photo image_260179.jpg)
      const rimGeo = new THREE.CylinderGeometry(0.235, 0.235, tireWidth + 0.008, 32);
      rimGeo.rotateX(Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, mats.steelRimSilver);
      wheelGroup.add(rimMesh);

      // Deep dished inner rim ring & 12 circular ventilation holes + 6 lug nuts + black 4x4 hub center
      const detailGroup = new THREE.Group();
      const dishRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.165, 0.022, 12, 28),
          mats.steelRimSilver
      );
      dishRing.position.z = tireWidth / 2 + 0.002;
      detailGroup.add(dishRing);

      for (let i = 0; i < 12; i++) {
          const angle = (i / 12) * Math.PI * 2;
          const ventHole = new THREE.Mesh(
              new THREE.CylinderGeometry(0.017, 0.017, 0.02, 12).rotateX(Math.PI / 2),
              mats.chassisBlack
          );
          ventHole.position.set(Math.cos(angle) * 0.165, Math.sin(angle) * 0.165, tireWidth / 2 + 0.006);
          detailGroup.add(ventHole);
      }

      for (let i = 0; i < 6; i++) {
          const angle = (i / 6) * Math.PI * 2;
          const lug = new THREE.Mesh(
              new THREE.CylinderGeometry(0.012, 0.012, 0.028, 8).rotateX(Math.PI / 2),
              mats.chrome
          );
          lug.position.set(Math.cos(angle) * 0.088, Math.sin(angle) * 0.088, tireWidth / 2 + 0.010);
          detailGroup.add(lug);
      }

      const centerHub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.056, 0.062, 0.045, 20).rotateX(Math.PI / 2),
          mats.chassisBlack
      );
      centerHub.position.z = tireWidth / 2 + 0.015;
      detailGroup.add(centerHub);

      wheelGroup.add(detailGroup);
      const innerDetail = detailGroup.clone();
      innerDetail.scale.z = -1;
      wheelGroup.add(innerDetail);

      return wheelGroup;
  }

  // ============================================================================
  // BUILD FORD RANGER SINGLE CAB 4x4 XL (EXACT MATCH TO PHOTO image_260179.jpg)
  // ============================================================================
  function evalRangerNosePoint(s, y, radialOffset = 0) {
      const absS = Math.abs(s);
      const signS = s < 0 ? -1 : 1;

      // Transverse half-width matching fender front seam (Z ~ ±0.80..0.835m at X = 2.34m)
      const upperTaper = y > 0.85 ? Math.pow((y - 0.85) / 0.26, 1.35) * 0.042 : 0;
      const lowerTaper = y < 0.56 ? Math.pow((0.56 - y) / 0.18, 1.35) * 0.026 : 0;
      const halfW = 0.838 - upperTaper - lowerTaper;

      // Centerline longitudinal profile X(y): distinct pickup-truck bumper step at Y = 0.815m!
      const bumperStep = 1 - THREE.MathUtils.smoothstep(y, 0.795, 0.835);
      let xUpper = 2.478 - 0.042 * Math.pow(Math.max(0, (y - 0.82) / 0.29), 1.25);
      let xLower = 2.536;
      if (y < 0.62) {
          const t = Math.max(0, (0.62 - y) / 0.24);
          xLower = 2.536 - 0.034 * Math.pow(t, 1.35);
      }
      if (y < 0.43) {
          const t = (0.43 - y) / 0.05;
          xLower -= 0.048 * Math.pow(t, 1.5);
      }
      const xCenter = THREE.MathUtils.lerp(xUpper, xLower, bumperStep);

      // Plan-view wrap-around: converges to X = 2.340m at |s| = 1.0 (exact front edge of fenderSurface!)
      const sweepFrac = 0.36 * Math.pow(absS, 2.0) + 0.64 * Math.pow(absS, 3.8);
      const x = xCenter - (xCenter - 2.340) * sweepFrac + radialOffset * (1.0 - 0.35 * absS * absS);
      const z = s * halfW + signS * radialOffset * 0.38 * Math.pow(absS, 1.4);

      return new THREE.Vector3(x, y, z);
  }

  // Returns the transverse half-width |s| of the T6 Facelift hexagonal grille & lower black mask
  function evalRangerMaskHalfS(y) {
      if (y >= 0.960) {
          // Pronounced upper hexagonal shoulder: tapers from 0.545 at Y=0.960 to 0.390 at Y=1.105
          const t = Math.min(1, (y - 0.960) / 0.145);
          return 0.545 - 0.155 * t;
      }
      if (y >= 0.820) {
          // Lower half of upper hexagon: tapers from 0.545 at Y=0.960 to 0.465 at Y=0.820
          const t = (0.960 - y) / 0.140;
          return 0.545 - 0.080 * t;
      }
      // Lower black bumper mask & lower intake: tapers from 0.485 at Y=0.820 down to 0.415 at Y=0.495
      const t = Math.min(1, Math.max(0, (0.820 - y) / 0.325));
      return 0.485 - 0.070 * t;
  }

  function buildFordRangerSingleCab(parentGroup) {
      const cabGroup = new THREE.Group();
      const halfW = DIMENSIONS.cabWidth / 2; // 0.930 m

      // 1. Sculpted Clamshell Hood (Kapota) from X = +1.08m (windshield base) to front nose (Y = 1.105m)
      const hoodSurface = createParametricSurface(32, 28, (u, v) => {
          const s = (v - 0.5) * 2;
          const absS = Math.abs(s);

          // Front edge (u = 1) matches evalRangerNosePoint(s, 1.105) for a zero-gap seam!
          const frontNosePt = evalRangerNosePoint(s, 1.105, 0.004);
          const zRear = s * 0.875;
          const z = THREE.MathUtils.lerp(zRear, frontNosePt.z, Math.pow(u, 1.25));

          const xRear = 1.08;
          const x = THREE.MathUtils.lerp(xRear, frontNosePt.x, u);

          // Ford T6 power-dome hood with twin sculpted longitudinal character ridges
          const yRear = 1.255 - 0.026 * Math.pow(absS, 3.0);
          const yBase = THREE.MathUtils.lerp(yRear, frontNosePt.y + 0.004, Math.pow(u, 1.32));
          const archCrown = 0.024 * Math.sin(u * Math.PI);
          const powerDome = 0.024 * (1 - THREE.MathUtils.smoothstep(absS, 0.34, 0.52)) * Math.sin(u * Math.PI * 0.92);
          const ridgeCrease = 0.007 * Math.exp(-Math.pow((absS - 0.44) / 0.04, 2)) * Math.sin(u * Math.PI);

          return new THREE.Vector3(x, yBase + archCrown + powerDome + ridgeCrease, z);
      }, mats.rangerSilver, true);
      cabGroup.add(hoodSurface);

      // Black cowl wiper tray at base of windshield
      const cowlMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.04, 1.66),
          mats.blackTrim
      );
      cowlMesh.position.set(1.06, 1.25, 0);
      cabGroup.add(cowlMesh);

      // 2. Front Fascia: Stepped White Pickup Bumper, Hexagonal T6 Grille, 3D Headlights & Fog Pockets
      // Base sculpted white bumper fascia covering the full nose (Y = 0.425m to Y = 1.105m)
      const frontBumperSurface = createParametricSurface(48, 32, (u, v) => {
          const s = (u - 0.5) * 2;
          const absS = Math.abs(s);
          const y = 0.425 + v * 0.680;

          // Sculpted cheek flare under headlights & crisp lower white chin lip
          const cheekCrease = (absS > 0.48 && y > 0.64 && y < 0.82)
              ? 0.010 * Math.sin(((y - 0.64) / 0.18) * Math.PI) * THREE.MathUtils.smoothstep(absS, 0.48, 0.58)
              : 0;
          const lowerChinLip = (y < 0.495) ? 0.008 * Math.sin(((y - 0.425) / 0.070) * Math.PI) : 0;
          return evalRangerNosePoint(s, y, cheekCrease + lowerChinLip);
      }, mats.rangerSilver, true);
      cabGroup.add(frontBumperSurface);

      // Lower matte-black air dam skirt underneath the white lower bumper chin (Y = 0.380..0.430m)
      const lowerValence = createParametricSurface(32, 8, (u, v) => {
          const s = (u - 0.5) * 1.92;
          const y = 0.380 + v * 0.052;
          return evalRangerNosePoint(s, y, -0.002);
      }, mats.blackTrim, true);
      cabGroup.add(lowerValence);

      // Silver/grey lower center skid-plate garnish with vertical ribs (Y = 0.388..0.434m)
      const skidPlate = createParametricSurface(18, 6, (u, v) => {
          const s = (u - 0.5) * 0.78;
          const y = 0.388 + v * 0.046;
          return evalRangerNosePoint(s, y, 0.008);
      }, mats.aluminum, true);
      cabGroup.add(skidPlate);

      [-0.24, -0.08, 0.08, 0.24].forEach(ribS => {
          const rib = createParametricSurface(4, 6, (u, v) => {
              const s = ribS + (u - 0.5) * 0.028;
              const y = 0.388 + v * 0.046;
              return evalRangerNosePoint(s, y, 0.013);
          }, mats.blackTrim, true);
          cabGroup.add(rib);
      });

      // --- T6 Facelift Hexagonal Grille & Stepped Black Center Bumper Mask (Y = 0.495..1.105m) ---
      // 1. Lower Black Bumper Cross-Beam & Lower Air Intake Surround (Y = 0.495..0.822m)
      const lowerBlackMask = createParametricSurface(32, 20, (u, v) => {
          const y = 0.495 + v * 0.327;
          const halfS = evalRangerMaskHalfS(y);
          const sNorm = (u - 0.5) * 2;
          const s = sNorm * halfS;
          const absNorm = Math.abs(sNorm);

          const edgeBevel = THREE.MathUtils.smoothstep(1 - absNorm, 0, 0.07) *
                            THREE.MathUtils.smoothstep(v, 0, 0.06);
          // Deep recess for the lower air intake opening (Y = 0.510..0.608m, |sNorm| < 0.84)
          const inLowerIntake = (y > 0.510 && y < 0.608 && absNorm < 0.84) ? 1 : 0;
          const offset = 0.014 * edgeBevel - 0.022 * inLowerIntake;
          return evalRangerNosePoint(s, y, offset);
      }, mats.grilleBar, true);
      cabGroup.add(lowerBlackMask);

      // Deep pitch-black lower intake cavity + 2 horizontal slats
      const lowerIntakeCavity = createParametricSurface(18, 6, (u, v) => {
          const y = 0.512 + v * 0.094;
          const s = (u - 0.5) * 2 * (evalRangerMaskHalfS(y) * 0.82);
          return evalRangerNosePoint(s, y, -0.004);
      }, mats.grilleCavity, true);
      cabGroup.add(lowerIntakeCavity);

      [0.540, 0.576].forEach(slatY => {
          const slat = createParametricSurface(18, 4, (u, v) => {
              const s = (u - 0.5) * 2 * (evalRangerMaskHalfS(slatY) * 0.82);
              const y = slatY + (v - 0.5) * 0.014;
              return evalRangerNosePoint(s, y, 0.012);
          }, mats.blackTrim, true);
          cabGroup.add(slat);
      });

      // 2. Upper Hexagonal Grille: Deep Recessed Honeycomb Cavity + 3D Satin-Charcoal Hexagonal Surround
      const upperGrilleCavity = createParametricSurface(28, 18, (u, v) => {
          const y = 0.822 + v * 0.280;
          const halfS = evalRangerMaskHalfS(y) * 0.96;
          const s = (u - 0.5) * 2 * halfS;
          return evalRangerNosePoint(s, y, 0.004);
      }, mats.grilleMesh, true);
      cabGroup.add(upperGrilleCavity);

      // 3D Satin-Charcoal Outer Hexagonal Surround Ring (thick beveled frame around the upper grille)
      const hexFrame = createParametricSurface(48, 6, (u, v) => {
          // u traces perimeter around the upper hexagon (0..1), v is radial frame width (inner -> outer)
          const angle = u * Math.PI * 2;
          const cy = 0.962;
          const ry = 0.142;
          const innerScale = 0.84 + 0.16 * v;
          const y = THREE.MathUtils.clamp(cy + Math.sin(angle) * ry * innerScale, 0.818, 1.105);
          const halfS = evalRangerMaskHalfS(y);
          const s = Math.cos(angle) * halfS * (0.82 + 0.18 * v);
          const bevel = Math.sin(v * Math.PI) * 0.008;
          return evalRangerNosePoint(s, y, 0.018 + bevel);
      }, mats.grilleBar, true);
      cabGroup.add(hexFrame);

      // 3D Sculpted Top Header Bar with embossed "R A N G E R" lettering (Y = 1.064..1.103m)
      const rangerHeaderBar = createParametricSurface(24, 6, (u, v) => {
          const y = 1.064 + v * 0.039;
          const halfS = evalRangerMaskHalfS(y) * 0.94;
          const s = (u - 0.5) * 2 * halfS;
          return evalRangerNosePoint(s, y, 0.024);
      }, mats.rangerLettering, true);
      cabGroup.add(rangerHeaderBar);

      // 3D Sculpted Central Horizontal Bar across the hexagonal grille (Y = 0.914..0.986m)
      const centerGrilleBar = createParametricSurface(32, 10, (u, v) => {
          const y = 0.914 + v * 0.072;
          const halfS = evalRangerMaskHalfS(y) * 0.95;
          const sNorm = (u - 0.5) * 2;
          const s = sNorm * halfS;
          const absNorm = Math.abs(sNorm);

          // Deep recessed nostril slots on left & right of the central Ford oval (0.26 < |sNorm| < 0.86)
          const inNostrilSlot = (absNorm > 0.26 && absNorm < 0.86 && v > 0.20 && v < 0.80) ? 1 : 0;
          const barProfile = Math.sin(v * Math.PI) * 0.007;
          const offset = 0.025 + barProfile - 0.016 * inNostrilSlot;
          return evalRangerNosePoint(s, y, offset);
      }, mats.grilleBar, true);
      cabGroup.add(centerGrilleBar);

      // Pitch-black nostril slot inserts inside the central bar
      [-1, 1].forEach(side => {
          const nostrilInsert = createParametricSurface(10, 4, (u, v) => {
              const y = 0.930 + v * 0.040;
              const halfS = evalRangerMaskHalfS(y) * 0.95;
              const s = side * (0.28 + u * 0.55) * halfS;
              return evalRangerNosePoint(s, y, 0.013);
          }, mats.grilleCavity, true);
          cabGroup.add(nostrilInsert);
      });

      // Upper & lower secondary horizontal grille bars framing the honeycomb nostrils
      [0.862, 1.032].forEach(barY => {
          const secBar = createParametricSurface(24, 4, (u, v) => {
              const y = barY + (v - 0.5) * 0.022;
              const halfS = evalRangerMaskHalfS(y) * 0.92;
              const s = (u - 0.5) * 2 * halfS;
              return evalRangerNosePoint(s, y, 0.020);
          }, mats.grilleBar, true);
          cabGroup.add(secBar);
      });

      // 3D Curved Chrome Backing Ring + Ford Blue Oval Emblem centered on the horizontal bar
      const ovalBacking = createParametricSurface(16, 12, (u, v) => {
          const theta = u * Math.PI * 2;
          const r = v;
          const s = Math.cos(theta) * r * 0.135;
          const y = 0.950 + Math.sin(theta) * r * 0.050;
          return evalRangerNosePoint(s, y, 0.031);
      }, mats.chrome, true);
      cabGroup.add(ovalBacking);

      const fordBadge = createParametricSurface(16, 10, (u, v) => {
          const s = (u - 0.5) * 2 * 0.125;
          const y = 0.906 + v * 0.088;
          const nx = (u - 0.5) * 2;
          const ny = (v - 0.5) * 2;
          const r2 = nx * nx + ny * ny;
          const clamped = r2 > 1 ? 1 / Math.sqrt(r2) : 1;
          const sEll = s * clamped;
          const yEll = 0.950 + (y - 0.950) * clamped;
          const dome = Math.max(0, 1 - r2) * 0.006;
          return evalRangerNosePoint(sEll, yEll, 0.033 + dome);
      }, mats.fordOval, true);
      cabGroup.add(fordBadge);

      // 3D Black License-Plate Mounting Bracket & Curved "CONTSYSTEM" Plate on Black Bumper Beam (Y = 0.638..0.768m)
      const plateBracket = createParametricSurface(18, 8, (u, v) => {
          const s = (u - 0.5) * 2 * 0.315;
          const y = 0.635 + v * 0.134;
          return evalRangerNosePoint(s, y, 0.020);
      }, mats.blackTrim, true);
      cabGroup.add(plateBracket);

      const licensePlate = createParametricSurface(18, 8, (u, v) => {
          const s = (u - 0.5) * 2 * 0.298;
          const y = 0.645 + v * 0.114;
          return evalRangerNosePoint(s, y, 0.025);
      }, mats.licensePlate, true);
      cabGroup.add(licensePlate);

      // --- Solid Matte-Black Trapezoidal Fog-Light Pockets in White Bumper Cheeks ---
      [-1, 1].forEach(side => {
          // Deep pitch-black trapezoidal recess in the lower white bumper cheek
          const fogPocketBack = createParametricSurface(12, 8, (u, v) => {
              const y = 0.515 + v * 0.130;
              const sInner = 0.570 + 0.022 * v;
              const sOuter = 0.850 - 0.015 * (1 - v);
              const s = side * (sInner + u * (sOuter - sInner));
              return evalRangerNosePoint(s, y, 0.005);
          }, mats.grilleCavity, true);
          cabGroup.add(fogPocketBack);

          // Sculpted horizontal black splitter fin across the middle of the fog pocket
          const fogFin = createParametricSurface(10, 4, (u, v) => {
              const y = 0.575 + (v - 0.5) * 0.018;
              const s = side * (0.58 + u * 0.25);
              return evalRangerNosePoint(s, y, 0.012);
          }, mats.grilleBar, true);
          cabGroup.add(fogFin);

          // Recessed circular fog-lamp housing & dark glass lens in outer half of pocket
          const fogCenter = evalRangerNosePoint(side * 0.74, 0.580, 0.008);
          const fogRing = new THREE.Mesh(
              new THREE.TorusGeometry(0.032, 0.007, 10, 20).rotateY(Math.PI / 2 - side * 0.34),
              mats.grilleBar
          );
          fogRing.position.copy(fogCenter);
          const fogLens = new THREE.Mesh(
              new THREE.SphereGeometry(0.026, 12, 12),
              mats.chrome
          );
          fogLens.scale.set(0.45, 1, 1);
          fogLens.position.copy(fogCenter);
          cabGroup.add(fogRing, fogLens);
      });

      // --- 3D Sculpted Swept-Back Headlight Clusters (Real 3D Reflector Bowls + Projector + Glass Cover) ---
      [-1, 1].forEach(side => {
          // 1. Recessed smoked-black headlight housing cavity
          const hlHousing = createParametricSurface(20, 12, (u, v) => {
              const yBot = 0.842 + 0.046 * Math.pow(u, 1.15);
              const yTop = 1.104 - 0.008 * Math.pow(u, 2.0);
              const y = yBot + v * (yTop - yBot);

              const sInner = evalRangerMaskHalfS(y) * 0.99;
              const sOuter = 0.985;
              const s = side * (sInner + u * (sOuter - sInner));

              const isRim = (u < 0.06 || u > 0.94 || v < 0.09 || v > 0.91) ? 1 : 0;
              const offset = isRim ? 0.010 : -0.018;
              return evalRangerNosePoint(s, y, offset);
          }, mats.blackTrim, true);
          cabGroup.add(hlHousing);

          // 2. Top smoked-chrome eyebrow strip under hood edge
          const hlBrow = createParametricSurface(16, 4, (u, v) => {
              const y = 1.076 + v * 0.022;
              const sInner = evalRangerMaskHalfS(y) * 1.02;
              const s = side * (sInner + u * (0.96 - sInner));
              return evalRangerNosePoint(s, y, 0.006);
          }, mats.grilleBar, true);
          cabGroup.add(hlBrow);

          // 3. Inner 3D Chrome High-Beam Parabolic Reflector Bowl (next to hexagonal grille)
          const innerBowl = createParametricSurface(12, 10, (u, v) => {
              const y = 0.895 + v * 0.165;
              const sInner = evalRangerMaskHalfS(y) + 0.025;
              const s = side * (sInner + u * 0.18);
              const dish = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
              return evalRangerNosePoint(s, y, 0.002 - 0.014 * dish);
          }, mats.chrome, true);
          cabGroup.add(innerBowl);

          // 4. Inner-bottom 3D Amber Turn-Signal Reflector Strip (along lower inner corner)
          const amberStrip = createParametricSurface(10, 4, (u, v) => {
              const y = 0.852 + v * 0.036 + u * 0.012;
              const sInner = evalRangerMaskHalfS(y) + 0.020;
              const s = side * (sInner + u * 0.19);
              return evalRangerNosePoint(s, y, 0.005);
          }, mats.amberSignal, true);
          cabGroup.add(amberStrip);

          // 5. Outer 3D Chrome Projector Shroud & Glowing Convex Projector Lens
          const projPos = evalRangerNosePoint(side * 0.78, 0.975, -0.002);
          const projGroup = new THREE.Group();
          projGroup.position.copy(projPos);
          projGroup.rotation.y = -side * 0.34;

          const projShroud = new THREE.Mesh(
              new THREE.CylinderGeometry(0.044, 0.052, 0.032, 20, 1, true).rotateZ(Math.PI / 2),
              mats.chrome
          );
          const projEye = new THREE.Mesh(
              new THREE.SphereGeometry(0.036, 18, 14),
              mats.headlightGlow
          );
          projEye.scale.x = 0.55;
          projEye.position.x = 0.008;
          projGroup.add(projShroud, projEye);
          cabGroup.add(projGroup);

          // 6. Sleek Curved Clear Glass Outer Lens Cover flush with nose contour
          const hlGlass = createParametricSurface(20, 12, (u, v) => {
              const yBot = 0.842 + 0.046 * Math.pow(u, 1.15);
              const yTop = 1.104 - 0.008 * Math.pow(u, 2.0);
              const y = yBot + v * (yTop - yBot);

              const sInner = evalRangerMaskHalfS(y) * 0.99;
              const sOuter = 0.985;
              const s = side * (sInner + u * (sOuter - sInner));
              return evalRangerNosePoint(s, y, 0.013);
          }, mats.headlightLens, true);
          cabGroup.add(hlGlass);
      });

      // 3. Muscular Front Fender Sides & Iconic Black Side Fender Vent Badge (X from +0.98m to +2.35m)
      [-1, 1].forEach(side => {
          const fenderSurface = createParametricSurface(28, 16, (u, v) => {
              // u: 0 (door seam X=0.98) -> 1 (front nose X=2.34)
              const x = 0.98 + u * 1.36;
              // Wheel arch cutout curve around frontAxleX = 1.610m, radius ~ 0.46m
              const dxArch = x - DIMENSIONS.frontAxleX;
              const archCutY = Math.abs(dxArch) < 0.48
                  ? 0.40 + Math.sqrt(Math.max(0, 0.48 * 0.48 - dxArch * dxArch))
                  : 0.42;

              const yTop = 1.245 - 0.11 * Math.pow(u, 1.35);
              const y = archCutY + v * (yTop - archCutY);

              // Muscular wheel-arch blister flare + body side curvature
              const archDist = Math.hypot(dxArch, (y - 0.40) * 0.95);
              const archFlare = 0.042 * Math.exp(-Math.pow((archDist - 0.50) / 0.14, 2));
              const verticalCurve = 0.032 * Math.sin(v * Math.PI);
              const frontTaper = u > 0.7 ? Math.pow((u - 0.7) / 0.3, 2) * 0.075 : 0;

              const z = side * (0.875 + archFlare + verticalCurve - frontTaper);
              return new THREE.Vector3(x, y, z);
          }, mats.rangerSilver, true);
          cabGroup.add(fenderSurface);

          // Inner black wheelhouse liner around front wheel
          const wheelHouse = new THREE.Mesh(
              new THREE.CylinderGeometry(0.45, 0.45, 0.34, 24, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
              mats.chassisBlack
          );
          wheelHouse.position.set(DIMENSIONS.frontAxleX, 0.39, side * 0.70);
          cabGroup.add(wheelHouse);

          // Black trapezoidal Fender Vent / Side Indicator Badge (seen clearly behind front wheel arch in photo!)
          const ventGroup = new THREE.Group();
          ventGroup.position.set(1.13, 1.00, side * 0.905);
          const ventShape = new THREE.Shape();
          ventShape.moveTo(-0.08, -0.045);
          ventShape.lineTo(0.09, -0.035);
          ventShape.lineTo(0.12, 0.045);
          ventShape.lineTo(-0.07, 0.045);
          ventShape.closePath();
          const ventGeo = new THREE.ExtrudeGeometry(ventShape, { depth: 0.015, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005 });
          const ventMesh = new THREE.Mesh(ventGeo, mats.blackTrim);
          ventMesh.position.z = side > 0 ? 0 : -0.015;
          ventGroup.add(ventMesh);

          const sideBlinker = new THREE.Mesh(
              new THREE.SphereGeometry(0.014, 10, 10),
              mats.amberSignal
          );
          sideBlinker.scale.set(1.6, 0.8, 0.6);
          sideBlinker.position.set(0.04, 0.0, side * 0.016);
          ventGroup.add(sideBlinker);
          cabGroup.add(ventGroup);
      });

      // 4. Sloped Panoramic Windshield, Sleek Automotive A-Pillars, Interior Dash & Domed White Roof
      // Black rubber windshield weatherseal molding around the glass perimeter
      const windshieldSeal = createParametricSurface(24, 16, (u, v) => {
          const s = (u - 0.5) * 2;
          const y = 1.242 + v * 0.605;
          const halfZ = 0.81 - v * 0.095;
          const z = s * halfZ;
          const curveForward = 0.064 * (1 - s * s);
          const x = (1.078 - v * 0.66) + curveForward;
          return new THREE.Vector3(x, y, z);
      }, mats.blackTrim, true);
      cabGroup.add(windshieldSeal);

      const windshieldSurface = createParametricSurface(24, 16, (u, v) => {
          const s = (u - 0.5) * 2;
          const y = 1.258 + v * 0.574;
          const halfZ = (0.775 - v * 0.092);
          const z = s * halfZ;
          const curveForward = 0.066 * (1 - s * s);
          const x = (1.082 - v * 0.642) + curveForward;
          return new THREE.Vector3(x, y, z);
      }, mats.glass, true);
      cabGroup.add(windshieldSurface);

      // Interior dashboard cowl & rearview mirror visible behind windshield
      const dashCowl = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.34, 1.54),
          mats.blackTrim
      );
      dashCowl.position.set(0.84, 1.08, 0);
      cabGroup.add(dashCowl);

      // Sleek flattened White A-Pillars & Roof Side Rails
      [-1, 1].forEach(side => {
          const aPillarCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(1.06, 1.24, side * 0.835),
              new THREE.Vector3(0.75, 1.56, side * 0.77),
              new THREE.Vector3(0.42, 1.84, side * 0.705),
              new THREE.Vector3(0.10, 1.86, side * 0.695),
              new THREE.Vector3(-0.18, 1.84, side * 0.705),
              new THREE.Vector3(-0.24, 1.24, side * 0.85)
          ]);
          const pillarGeo = new THREE.TubeGeometry(aPillarCurve, 36, 0.036, 14, false);
          pillarGeo.scale(1, 0.72, 0.68);
          const pillarMesh = new THREE.Mesh(pillarGeo, mats.rangerSilver);
          pillarMesh.castShadow = true;
          cabGroup.add(pillarMesh);
      });

      // Domed Silver Single Cab Roof (X from -0.20m to +0.44m, Y ~ 1.86m) + Rear Roof Antenna Nub
      const roofSurface = createParametricSurface(20, 18, (u, v) => {
          const s = (u - 0.5) * 2;
          const x = -0.20 + v * 0.64;
          const halfZ = 0.70 - 0.015 * Math.pow(v - 0.5, 2);
          const z = s * halfZ;
          const crown = 0.036 * (1 - Math.pow(Math.abs(s), 2.2));
          const fDrop = v > 0.8 ? Math.pow((v - 0.8) / 0.2, 2) * 0.025 : 0;
          const rDrop = v < 0.2 ? Math.pow((0.2 - v) / 0.2, 2) * 0.025 : 0;
          return new THREE.Vector3(x, 1.855 + crown - fDrop - rDrop, z);
      }, mats.rangerSilver, true);
      cabGroup.add(roofSurface);

      // Black roof radio antenna base at rear of roof (visible in photo!)
      const antennaBase = new THREE.Mesh(
          new THREE.ConeGeometry(0.028, 0.055, 12),
          mats.blackTrim
      );
      antennaBase.position.set(-0.08, 1.90, 0);
      cabGroup.add(antennaBase);

      // Rear Cab Bulkhead Wall & Rear Window (X = -0.22m)
      const rearCabWall = createParametricSurface(20, 14, (u, v) => {
          const s = (u - 0.5) * 2;
          const y = 0.44 + v * 1.40;
          const tumble = y > 1.22 ? ((y - 1.22) / 0.62) * 0.16 : 0;
          const z = s * (0.87 - tumble);
          return new THREE.Vector3(-0.22, y, z);
      }, mats.rangerSilver, true);
      cabGroup.add(rearCabWall);

      const rearWindow = new THREE.Mesh(
          new THREE.PlaneGeometry(1.12, 0.42).rotateY(-Math.PI / 2),
          mats.glass
      );
      rearWindow.position.set(-0.23, 1.54, 0);
      cabGroup.add(rearWindow);

      // Lower Cab Rocker Sill & Interior Seats/Dashboard
      const cabFloor = new THREE.Mesh(
          new THREE.BoxGeometry(1.30, 0.12, 1.72),
          mats.chassisBlack
      );
      cabFloor.position.set(0.42, 0.44, 0);
      cabGroup.add(cabFloor);

      // Interior Dashboard & 2 Bucket Seats
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 1.56), mats.blackTrim);
      dash.position.set(0.88, 1.04, 0);
      cabGroup.add(dash);

      [-0.38, 0.38].forEach(zSeat => {
          const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.46), mats.blackTrim);
          seatBack.position.set(0.02, 1.06, zSeat);
          seatBack.rotation.z = -0.15;
          const headRest = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 0.24), mats.blackTrim);
          headRest.position.set(-0.04, 1.44, zSeat);
          cabGroup.add(seatBack, headRest);
      });

      // 5. Left & Right Single Cab Doors (hinged at X = +0.98m, opening OUTWARD properly!)
      doorPivotR = createRangerDoor(1);  // Right door (+Z)
      doorPivotL = createRangerDoor(-1); // Left door (-Z)
      cabGroup.add(doorPivotR, doorPivotL);

      parentGroup.add(cabGroup);
  }

  function createRangerDoor(side) {
      // Front hinge at X = +0.98m, Z = side * 0.875m
      const pivot = new THREE.Group();
      pivot.position.set(0.98, 0, side * 0.875);

      // Door length is 1.18m (from dx = 0 at front hinge back to dx = -1.18 at B-pillar)
      const doorSkin = createParametricSurface(24, 16, (u, v) => {
          const dx = -u * 1.18;
          const yBot = 0.44;
          // Ford Ranger beltline dips slightly toward the front mirror
          const yTop = 1.24 - 0.035 * Math.pow(1 - u, 2);
          const y = yBot + v * (yTop - yBot);

          // Lower character crease & convex barrel profile
          const barrel = 0.032 * Math.sin(v * Math.PI);
          const lowerIndent = (v > 0.12 && v < 0.28) ? -0.008 * Math.sin(((v - 0.12) / 0.16) * Math.PI) : 0;
          return new THREE.Vector3(dx, y, side * (barrel + lowerIndent));
      }, mats.rangerSilver, true);
      pivot.add(doorSkin);

      // Black window frame & tinted side glass (with realistic inward tumblehome)
      const windowFrame = createParametricSurface(20, 12, (u, v) => {
          const dxBot = -0.04 - u * 1.12;
          const yBot = 1.22;
          const dxTop = -0.52 - u * 0.62;
          const yTop = 1.82;
          const dx = dxBot + v * (dxTop - dxBot);
          const y = yBot + v * (yTop - yBot);
          const zLocal = -side * (v * 0.155);
          return new THREE.Vector3(dx, y, zLocal);
      }, mats.glass, true);
      pivot.add(windowFrame);

      // Black B-pillar window trim along rear edge of door window
      const bPillarTrim = createParametricSurface(6, 12, (u, v) => {
          const dx = -1.08 - u * 0.10;
          const y = 1.22 + v * 0.60;
          const zLocal = -side * (v * 0.155) + side * 0.006;
          return new THREE.Vector3(dx, y, zLocal);
      }, mats.blackTrim, true);
      pivot.add(bPillarTrim);

      // Black horizontal exterior door handle (at rear of door)
      const handleMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.042, 0.035),
          mats.blackTrim
      );
      handleMesh.position.set(-0.94, 1.06, side * 0.032);
      pivot.add(handleMesh);

      // Sculpted Black Side Mirror at front corner of window
      const mirrorGroup = new THREE.Group();
      mirrorGroup.position.set(-0.14, 1.26, side * 0.01);

      const mirrorBase = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.14, 0.06),
          mats.blackTrim
      );
      const mirrorShellGeo = new THREE.SphereGeometry(0.11, 20, 16);
      mirrorShellGeo.scale(0.65, 0.82, 1.15);
      const mirrorShell = new THREE.Mesh(mirrorShellGeo, mats.blackTrim);
      mirrorShell.position.set(-0.04, 0.03, side * 0.14);
      mirrorGroup.add(mirrorBase, mirrorShell);
      pivot.add(mirrorGroup);

      return pivot;
  }

  // ============================================================================
  // BUILD PICKUP BED (WITH CUTAWAY BAY), CO.ME.T. ROLLER BOX & 4 OUTRIGGERS
  // ============================================================================
  function buildBedAndOutriggers(parentGroup) {
      const bedGroup = new THREE.Group();

      // 1. Heavy-Duty Ladder Frame Rails (from front axle +1.85m to rear bumper -2.76m)
      [-0.44, 0.44].forEach(zRail => {
          const rail = new THREE.Mesh(
              new THREE.BoxGeometry(4.55, 0.17, 0.09),
              mats.chassisBlack
          );
          rail.position.set(-0.42, 0.50, zRail);
          rail.castShadow = true;
          bedGroup.add(rail);
      });

      // 2. Modified Ford Ranger Pickup Bed (X from -0.25m to -2.72m)
      // Notice in photo image_260179.jpg:
      // - From X = -0.25m to -1.12m is the recessed cutaway bay for the CO.ME.T. turret & right-side basket/ladder!
      // - Lower silver rocker skirt runs along the bottom from X = -0.25m to -1.12m (Y = 0.44..0.60m).
      // - From X = -1.12m to -2.72m is the full-height silver pickup bed side with wheel arch, 4 black tie-down hooks, and wrap-around red/clear taillight!
      const bedFloor = new THREE.Mesh(
          new THREE.BoxGeometry(2.46, 0.08, 1.76),
          mats.chassisBlack
      );
      bedFloor.position.set(-1.48, 0.58, 0);
      bedFloor.castShadow = true;
      bedGroup.add(bedFloor);

      [-1, 1].forEach(side => {
          // Lower silver rocker panel under the forward cutaway bay (X from -0.24m to -1.12m, Y from 0.44m to 0.58m)
          const lowerSkirt = new THREE.Mesh(
              new THREE.BoxGeometry(0.92, 0.14, 0.08),
              mats.rangerSilver
          );
          lowerSkirt.position.set(-0.68, 0.51, side * 0.855);
          lowerSkirt.castShadow = true;
          bedGroup.add(lowerSkirt);

          // Black protective step trim on top of the lower skirt
          const skirtTrim = new THREE.Mesh(
              new THREE.BoxGeometry(0.92, 0.025, 0.10),
              mats.blackTrim
          );
          skirtTrim.position.set(-0.68, 0.59, side * 0.855);
          bedGroup.add(skirtTrim);

          // Rear Pickup Bed Side Panel (X from -1.12m back to -2.72m, Y up to 1.24m)
          const bedSideSurface = createParametricSurface(28, 16, (u, v) => {
              const x = -1.12 - u * 1.60; // -1.12 to -2.72
              const dxArch = x - DIMENSIONS.rearAxleX; // rearAxleX = -1.610m
              const archCutY = Math.abs(dxArch) < 0.49
                  ? 0.40 + Math.sqrt(Math.max(0, 0.49 * 0.49 - dxArch * dxArch))
                  : 0.45;

              const yTop = 1.24;
              const y = archCutY + v * (yTop - archCutY);

              const archDist = Math.hypot(dxArch, (y - 0.40) * 0.95);
              const archFlare = 0.042 * Math.exp(-Math.pow((archDist - 0.51) / 0.14, 2));
              const barrel = 0.030 * Math.sin(v * Math.PI);

              return new THREE.Vector3(x, y, side * (0.875 + archFlare + barrel));
          }, mats.rangerSilver, true);
          bedGroup.add(bedSideSurface);

          // Rear wheelhouse black inner liner & mudflap behind rear tire
          const rWheelHouse = new THREE.Mesh(
              new THREE.CylinderGeometry(0.46, 0.46, 0.36, 24, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
              mats.chassisBlack
          );
          rWheelHouse.position.set(DIMENSIONS.rearAxleX, 0.39, side * 0.69);
          bedGroup.add(rWheelHouse);

          const mudFlap = new THREE.Mesh(
              new THREE.BoxGeometry(0.02, 0.28, 0.26),
              mats.blackTrim
          );
          mudFlap.position.set(DIMENSIONS.rearAxleX - 0.49, 0.32, side * 0.77);
          bedGroup.add(mudFlap);

          // 4 Black Rope/Tie-Down Hooks along the upper bed rail (exact detail from photo image_260179.jpg!)
          [-1.25, -1.60, -1.96, -2.32].forEach(xHook => {
              const hook = new THREE.Mesh(
                  new THREE.BoxGeometry(0.065, 0.035, 0.03),
                  mats.blackTrim
              );
              hook.position.set(xHook, 1.19, side * 0.905);
              bedGroup.add(hook);
          });

          // Vertical Wrap-Around Red/White Taillight at X = -2.69m
          const tailRed = new THREE.Mesh(
              new THREE.BoxGeometry(0.11, 0.36, 0.09),
              mats.taillightRed
          );
          tailRed.position.set(-2.68, 0.96, side * 0.855);
          const tailClear = new THREE.Mesh(
              new THREE.BoxGeometry(0.115, 0.12, 0.095),
              mats.headlightGlow
          );
          tailClear.position.set(-2.68, 0.92, side * 0.855);
          bedGroup.add(tailRed, tailClear);
      });

      // Rear Tailgate & Black Step Bumper (at X = -2.72m to -2.762m)
      const tailgate = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.64, 1.72),
          mats.rangerSilver
      );
      tailgate.position.set(-2.70, 0.90, 0);
      bedGroup.add(tailgate);

      // Front bed bulkhead wall at X = -1.13m (separating the open pickup bed from the forward boom cutaway bay!)
      const bedFrontWall = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 0.64, 1.74),
          mats.rangerSilver
      );
      bedFrontWall.position.set(-1.13, 0.90, 0);
      bedFrontWall.castShadow = true;
      bedGroup.add(bedFrontWall);

      const rearStepBumper = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.16, 1.78),
          mats.chassisBlack
      );
      rearStepBumper.position.set(-2.72, 0.44, 0);
      bedGroup.add(rearStepBumper);

      // 3. CO.ME.T. ALUMINUM ROLLER-SHUTTER TOOL CABINET ON REAR BED (Toggleable for open-bed vs cabinet version!)
      rearCabinetBoxGroup = new THREE.Group();
      const boxLen = 1.48;
      const boxHei = 0.84;
      rearCabinetBoxGroup.position.set(-1.91, 1.66, 0.0);

      const boxMain = new THREE.Mesh(
          new THREE.BoxGeometry(boxLen, boxHei, 1.68),
          mats.aluminum
      );
      boxMain.castShadow = true;
      rearCabinetBoxGroup.add(boxMain);

      // Rounded extruded aluminum corner frames on top & sides of the cabinet
      [-1, 1].forEach(sZ => {
          const topCornerRail = new THREE.Mesh(
              new THREE.CylinderGeometry(0.032, 0.032, boxLen + 0.02, 12).rotateZ(Math.PI / 2),
              mats.chrome
          );
          topCornerRail.position.set(0, boxHei / 2, sZ * 0.84);
          rearCabinetBoxGroup.add(topCornerRail);
      });

      // Interior dark tool shelf visible when roller shutter opens
      const innerCavity = new THREE.Mesh(
          new THREE.BoxGeometry(boxLen - 0.14, boxHei - 0.14, 1.70),
          mats.chassisBlack
      );
      rearCabinetBoxGroup.add(innerCavity);

      // Animated Roller Shutter Door on both sides (+Z and -Z) with "CO.ME.T." logo!
      shutterSlatsGroup = new THREE.Group();
      [-1, 1].forEach(sZ => {
          const shutterPanel = new THREE.Mesh(
              new THREE.PlaneGeometry(boxLen - 0.12, boxHei - 0.12),
              mats.shutterDoor
          );
          shutterPanel.position.set(0, 0, sZ * 0.858);
          if (sZ < 0) shutterPanel.rotation.y = Math.PI;
          shutterSlatsGroup.add(shutterPanel);
      });
      rearCabinetBoxGroup.add(shutterSlatsGroup);
      bedGroup.add(rearCabinetBoxGroup);

      // 4. FOUR HYDRAULIC OUTRIGGERS (Extending to 2910 mm span!)
      // Front pair at X = -0.68m (under cutaway bay, clearly visible with angled black footpad in photo image_260179.jpg!)
      // Rear pair at X = -2.35m (under rear bed overhang)
      outriggers.fr = createRangerOutrigger(1, true);
      outriggers.fl = createRangerOutrigger(-1, true);
      outriggers.fr.root.position.set(-0.68, 0.44, 0);
      outriggers.fl.root.position.set(-0.68, 0.44, 0);

      outriggers.rr = createRangerOutrigger(1, false);
      outriggers.rl = createRangerOutrigger(-1, false);
      outriggers.rr.root.position.set(-2.35, 0.44, 0);
      outriggers.rl.root.position.set(-2.35, 0.44, 0);

      bedGroup.add(outriggers.fr.root, outriggers.fl.root, outriggers.rr.root, outriggers.rl.root);

      parentGroup.add(bedGroup);
  }

  function createRangerOutrigger(side, isFront) {
      const root = new THREE.Group();
      const slideGroup = new THREE.Group();
      root.add(slideGroup);

      // Stowed lateral position Z = ±0.82m (tucked under 1860mm body); Max extended = ±1.455m (2910 mm span!)
      const baseZ = 0.82;
      slideGroup.position.z = side * baseZ;

      // Horizontal telescopic outrigger beam
      const beamLen = 0.78;
      const beamMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.10, beamLen),
          mats.chassisBlack
      );
      beamMesh.position.z = -side * (beamLen / 2);
      beamMesh.castShadow = true;
      slideGroup.add(beamMesh);

      // Vertical/slightly canted stabilizer cylinder leg
      const legCylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.052, 0.34, 16),
          mats.chassisBlack
      );
      legCylinder.position.y = -0.02;
      slideGroup.add(legCylinder);

      // Moving vertical piston & heavy-duty articulated footpad (visible under bed in photo image_260179.jpg)
      const pistonGroup = new THREE.Group();
      pistonGroup.position.y = -0.16;

      const chromeRod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.036, 0.32, 16),
          mats.chrome
      );
      chromeRod.position.y = 0.14;
      pistonGroup.add(chromeRod);

      const footBracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.12, 0.14),
          mats.chassisBlack
      );
      footBracket.position.y = -0.02;
      footBracket.rotation.z = 0.12;
      pistonGroup.add(footBracket);

      const footPadPlate = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.12, 0.035, 18),
          mats.chassisBlack
      );
      footPadPlate.position.y = -0.08;
      pistonGroup.add(footPadPlate);

      const contactRing = new THREE.Mesh(
          new THREE.RingGeometry(0.12, 0.16, 24).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0 })
      );
      contactRing.position.y = -0.095;
      pistonGroup.add(contactRing);

      slideGroup.add(pistonGroup);
      return { root, slideGroup, pistonGroup, contactRing, side, baseZ };
  }

  // ============================================================================
  // BUILD CO.ME.T. 14m AERIAL WORK PLATFORM (TRANSVERSE STOWED V/N GEOMETRY BEHIND CAB!)
  // ============================================================================
  function buildComet14mPlatform(parentGroup) {
      // Look closely at photos image_2669bf.png, image_2669de.png, image_260179.jpg & blueprint image_26015e.png:
      // - The ENTIRE stowed boom assembly fits inside the narrow cutaway bay right behind the cab (X = -0.26m to -1.10m).
      // - Nothing protrudes over the rear bed! The folding happens TRANSVERSELY (across the width Z of the truck):
      //   1) The tall green Turret Column stands right behind the cab at X = -0.45m, Z = +0.08m, reaching up to Y = 2.68m.
      //   2) From the top of the green turret column (Y = 2.58m), the Lower Pantograph Link slopes DOWN and to the LEFT (-Z)
      //      into the left-side cutaway bay behind the driver door, ending at the lower green knuckle at Z = -0.68m, Y = 1.05m.
      //   3) From that left-side knuckle (Z = -0.68m, Y = 1.05m), the White Main Telescopic Boom (with "CO.ME.T." logo)
      //      slopes UPWARD and to the RIGHT (+Z), reaching its top tip at Z = +0.34m, Y = 2.66m (forming the iconic V/N shape!).
      //   4) From that upper-right boom tip, the vertical support bracket holds the Work Basket & 3-rung Access Ladder on the
      //      right side (+Z = +0.52m) directly in front of the rear bed wall, with top guardrail at exact Y = 2.80m (2800 mm)!

      // Base subframe pedestal in the cutaway bay behind the cab
      const basePedestal = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.30, 0.96),
          mats.chassisBlack
      );
      basePedestal.position.set(-0.56, 0.72, -0.05);
      basePedestal.castShadow = true;
      parentGroup.add(basePedestal);

      // Black hydraulic tank, control valves & yellow emergency hand-pump box visible at bottom of right cutaway bay (photo detail!)
      const hydroTank = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.28, 0.36),
          mats.chassisBlack
      );
      hydroTank.position.set(-0.42, 0.74, 0.48);
      parentGroup.add(hydroTank);

      const yellowControlBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.10, 0.16, 0.10),
          mats.amberSignal
      );
      yellowControlBox.position.set(-0.42, 0.70, 0.68);
      parentGroup.add(yellowControlBox);

      // 1. ROTATING TURRET GROUP (Zelená otočná věž CO.ME.T. těsně za kabinou, X = -0.46m, Y = 0.88m, Z = +0.06m)
      // In stowed state (turretDeg = 0°), the turret's local plane of motion is aligned TRANSVERSELY along Z!
      // Specifically, inside turretGroup, booms swing in the Y-Z plane (around local X axis), so when stowed at 0°
      // the entire V-shaped boom package sits flat in the transverse gap behind the cab without overhanging the bed!
      turretGroup = new THREE.Group();
      turretGroup.position.set(-0.46, 0.88, 0.06);
      parentGroup.add(turretGroup);

      const slewRing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.26, 0.08, 28),
          mats.chassisBlack
      );
      turretGroup.add(slewRing);

      // Tall green vertical turret column right behind the cab (visible in both right and left side photos, reaching Y = 2.68m!)
      const columnHeight = 1.76;
      const turretColumn = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, columnHeight, 0.28),
          mats.cometGreen
      );
      turretColumn.position.set(0.0, columnHeight / 2 + 0.04, 0.0);
      turretColumn.castShadow = true;
      turretGroup.add(turretColumn);

      // Top curved green turret head plates at Y = 2.68m (seen at the top of the green column in all photos!)
      const turretTopCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.30, 16).rotateZ(Math.PI / 2),
          mats.cometGreen
      );
      turretTopCap.position.set(0.0, columnHeight + 0.04, 0.0);
      turretGroup.add(turretTopCap);

      // Safety instruction stickers on the right (+Z) face of the green turret column (visible in photo!)
      const columnSticker = new THREE.Mesh(
          new THREE.PlaneGeometry(0.20, 0.36).rotateY(Math.PI / 2),
          mats.controlDecal
      );
      columnSticker.position.set(0.142, 1.05, 0.0);
      turretGroup.add(columnSticker);
      const columnStickerRight = new THREE.Mesh(
          new THREE.PlaneGeometry(0.20, 0.36),
          mats.controlDecal
      );
      columnStickerRight.position.set(0.0, 1.05, 0.142);
      turretGroup.add(columnStickerRight);

      // 2. LOWER ARTICULATED PANTOGRAPH BOOM (Spodní kloubový pantograf)
      // Pivots near the TOP of the green turret column (local Y = 1.66m, Z = -0.06m).
      // In stowed state (lowerBoom = 0), it points DOWNWARD and to the LEFT (-Z) at stowedLowerAngle,
      // placing the intermediate knuckle inside the left-hand cutaway bay behind the driver's door (just like photo image_2669de.png)!
      // When raised (lowerBoom -> 100), it swings UPWARD around local X axis to lift the knuckle high above the truck!
      const pantographLen = 1.68;
      const stowedLowerAngle = 0.44; // Rad from straight down (-Y) toward left (-Z)

      lowerBoomGroup = new THREE.Group();
      lowerBoomGroup.position.set(-0.02, 1.66, -0.06);
      lowerBoomGroup.rotation.x = stowedLowerAngle;
      turretGroup.add(lowerBoomGroup);

      // Main lower pantograph beam (extends along local -Y of lowerBoomGroup)
      const lowerArmMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, pantographLen, 0.18),
          mats.cometGreen
      );
      lowerArmMesh.position.set(0, -pantographLen / 2, 0);
      lowerArmMesh.castShadow = true;
      lowerBoomGroup.add(lowerArmMesh);

      // Parallel 4-bar companion link (white/green parallel bar visible alongside the pantograph in blueprint & photos)
      lowerParallelLinkGroup = new THREE.Group();
      lowerParallelLinkGroup.position.set(-0.02, 1.44, -0.18);
      lowerParallelLinkGroup.rotation.x = stowedLowerAngle;
      turretGroup.add(lowerParallelLinkGroup);

      const parallelLinkMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.10, pantographLen, 0.10),
          mats.boomWhite
      );
      parallelLinkMesh.position.set(0, -pantographLen / 2, 0);
      parallelLinkMesh.castShadow = true;
      lowerParallelLinkGroup.add(parallelLinkMesh);

      // Lower Pantograph Hydraulic Lift Cylinder (hidden neatly inside the V-frame)
      registerHydraulicLink(
          turretGroup, new THREE.Vector3(-0.02, 0.55, -0.08),
          lowerBoomGroup, new THREE.Vector3(0, -0.82, 0.08),
          0.048, 0.032, 0.72, mats.cometGreen
      );

      // 3. INTERMEDIATE KNUCKLE RISER (Spodní zelený kloub na levé straně za řidičem - viz foto image_2669de.png!)
      // Sits at the end of lowerBoomGroup (local Y = -pantographLen).
      // In stowed state, this sits at World Y ≈ 1.02m, Z ≈ -0.76m (right inside the left cutaway pocket behind the cab!).
      knuckleRiserGroup = new THREE.Group();
      knuckleRiserGroup.position.set(0, -pantographLen, 0);
      knuckleRiserGroup.rotation.x = -stowedLowerAngle;
      lowerBoomGroup.add(knuckleRiserGroup);

      // Distinctive green vertical cheek plates on the left-side knuckle (prominently visible behind driver door in photo image_2669de.png!)
      const knucklePost = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.88, 0.28),
          mats.cometGreen
      );
      knucklePost.position.set(-0.02, 0.36, -0.02);
      knucklePost.castShadow = true;
      knuckleRiserGroup.add(knucklePost);

      // 4. UPPER TELESCOPIC MAIN BOOM (Bílé hlavní rameno s logem CO.ME.T.)
      // Pivots on the intermediate knuckle (shifted slightly rearward by ΔX = -0.22m so it passes cleanly behind the turret column).
      // Extends along its local +Y axis!
      // In stowed state (upperBoom = 0), it slopes UPWARD and to the RIGHT (+Z) at stowedUpperAngle = -0.52 rad,
      // forming the exact diagonal white beam with "CO.ME.T." logo seen in photo image_2669de.png and rear blueprint image_26015e.png!
      const stowedUpperAngle = -0.52; // Tilted toward +Z (right side of truck)
      upperBoomGroup = new THREE.Group();
      upperBoomGroup.position.set(-0.22, 0.14, 0.04);
      upperBoomGroup.rotation.x = stowedUpperAngle;
      knuckleRiserGroup.add(upperBoomGroup);

      const mainBoomLen = 1.92;
      const boomMaterials = [
          mats.boomLogoSide, // +X face (front-facing diagonal face)
          mats.boomLogoSide, // -X face (rear-facing diagonal face)
          mats.boomWhite,
          mats.boomWhite,
          mats.boomWhite,
          mats.boomWhite
      ];
      const mainBoomMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.20, mainBoomLen, 0.22),
          boomMaterials
      );
      mainBoomMesh.position.set(0, mainBoomLen / 2, 0);
      mainBoomMesh.castShadow = true;
      upperBoomGroup.add(mainBoomMesh);

      // Upper Boom Lift Hydraulic Cylinder (underneath the white main boom, visible in rear view of blueprint!)
      registerHydraulicLink(
          knuckleRiserGroup, new THREE.Vector3(-0.22, -0.08, 0.14),
          upperBoomGroup, new THREE.Vector3(0, 0.85, 0.12),
          0.052, 0.034, 0.76, mats.cometGreen
      );

      // 5. TWO-STAGE TELESCOPIC EXTENSION SECTIONS (extends along local +Y of upperBoomGroup!)
      teleBoom1Group = new THREE.Group();
      teleBoom1Group.position.set(0, 0.05, 0);
      upperBoomGroup.add(teleBoom1Group);

      const tele1Len = 1.85;
      const tele1Mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.155, tele1Len, 0.17),
          mats.boomWhite
      );
      tele1Mesh.position.set(0, tele1Len / 2, 0);
      tele1Mesh.castShadow = true;
      teleBoom1Group.add(tele1Mesh);

      teleBoom2Group = new THREE.Group();
      teleBoom2Group.position.set(0, 0.05, 0);
      teleBoom1Group.add(teleBoom2Group);

      const tele2Len = 1.82;
      const tele2Mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, tele2Len, 0.13),
          mats.cometGreen
      );
      tele2Mesh.position.set(0, tele2Len / 2, 0);
      tele2Mesh.castShadow = true;
      teleBoom2Group.add(tele2Mesh);

      // 6. AUTO-LEVELED JIB CARRIER & WORK BASKET WITH ACCESS LADDER
      // At the top tip of teleBoom2Group (local Y = tele2Len = 1.82m):
      // In the stowed state, this tip is located at the top-center/right (World X = -0.70m, Y = 2.66m, Z = +0.26m),
      // and the green/white vertical basket support hangs down to hold the basket floor at Y = 1.70m and top rail at Y = 2.80m!
      jibCarrierGroup = new THREE.Group();
      jibCarrierGroup.position.set(0, tele2Len, 0);
      teleBoom2Group.add(jibCarrierGroup);

      // Green boom-tip nose & white vertical drop bracket holding the basket on the right side (+Z)
      const tipNose = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.24, 0.24),
          mats.cometGreen
      );
      tipNose.position.set(0, -0.04, 0.08);
      jibCarrierGroup.add(tipNose);

      const basketDropBracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 1.05, 0.18),
          mats.cometGreen
      );
      basketDropBracket.position.set(0, -0.52, 0.18);
      basketDropBracket.castShadow = true;
      jibCarrierGroup.add(basketDropBracket);

      basketRotateGroup = new THREE.Group();
      // Positions the basket at World X = -0.70m (in the cutaway bay between cab and bed!),
      // World Y = 1.70m (so top of 1.10m cage is at exact 2.80m / 2800mm!), and World Z = +0.54m (flush with right side of truck!)
      basketRotateGroup.position.set(0.0, -0.96, 0.34);
      jibCarrierGroup.add(basketRotateGroup);

      buildCometBasketAndLadder(basketRotateGroup);
  }

  function buildCometBasketAndLadder(parentGroup) {
      // Exact match to photo image_260179.jpg:
      // - Rectangular aluminum tubular cage (Length X = 0.74m, Width Z = 0.72m, Height Y = 1.10m)
      // - Red/white diagonal hazard stripe kickboard around base
      // - Upper aluminum control box with blue 230V socket & safety decals on the outer face
      // - 3-rung access ladder hanging below the basket into the cutaway step bay!
      const bLen = 0.74;
      const bWid = 0.72;
      const bHei = 1.10;

      const basketGroup = new THREE.Group();
      parentGroup.add(basketGroup);

      basketFloorMarker = new THREE.Object3D();
      basketFloorMarker.position.set(0, 0, 0);
      basketGroup.add(basketFloorMarker);

      // 1. Molded White/Aluminum Basket Pan & Red/White Hazard Baseboard
      const floorPan = new THREE.Mesh(
          new THREE.BoxGeometry(bLen, 0.06, bWid),
          mats.boomWhite
      );
      floorPan.position.y = 0.03;
      floorPan.castShadow = true;
      basketGroup.add(floorPan);

      // Tapered white under-pan support (visible between basket base and ladder in photo!)
      const underPan = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.16, 0.18, 4).rotateY(Math.PI / 4),
          mats.boomWhite
      );
      underPan.position.y = -0.08;
      basketGroup.add(underPan);

      // Red/White hazard stripe kickboard on all 4 sides
      const kbSideR = new THREE.Mesh(new THREE.BoxGeometry(bLen + 0.02, 0.14, 0.025), mats.hazardStripe);
      kbSideR.position.set(0, 0.09, bWid / 2);
      const kbSideL = kbSideR.clone();
      kbSideL.position.z = -bWid / 2;
      const kbFront = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, bWid), mats.hazardStripe);
      kbFront.position.set(bLen / 2, 0.09, 0);
      const kbBack = kbFront.clone();
      kbBack.position.x = -bLen / 2;
      basketGroup.add(kbSideR, kbSideL, kbFront, kbBack);

      // 2. Tubular Aluminum Guard Rails (Mid rail at Y = 0.58m, Top rail at Y = 1.10m + 4 corner posts)
      const tubeR = 0.018;
      [0.58, bHei].forEach(yRail => {
          [-bWid / 2, bWid / 2].forEach(zPos => {
              const railX = new THREE.Mesh(
                  new THREE.CylinderGeometry(tubeR, tubeR, bLen, 12).rotateZ(Math.PI / 2),
                  mats.aluminum
              );
              railX.position.set(0, yRail, zPos);
              railX.castShadow = true;
              basketGroup.add(railX);
          });
          [-bLen / 2, bLen / 2].forEach(xPos => {
              const railZ = new THREE.Mesh(
                  new THREE.CylinderGeometry(tubeR, tubeR, bWid, 12).rotateX(Math.PI / 2),
                  mats.aluminum
              );
              railZ.position.set(xPos, yRail, 0);
              railZ.castShadow = true;
              basketGroup.add(railZ);
          });
      });

      [[-bLen / 2, -bWid / 2], [bLen / 2, -bWid / 2], [-bLen / 2, bWid / 2], [bLen / 2, bWid / 2]].forEach(([px, pz]) => {
          const post = new THREE.Mesh(
              new THREE.CylinderGeometry(tubeR, tubeR, bHei, 12),
              mats.aluminum
          );
          post.position.set(px, bHei / 2, pz);
          post.castShadow = true;
          basketGroup.add(post);
      });

      // 3. Upper Operator Control Box with Decal & Blue 230V Socket (seen inside upper basket in photo!)
      const ctrlBoxMaterials = [
          mats.aluminum, mats.aluminum, mats.aluminum, mats.aluminum,
          mats.controlDecal, // Outer +Z face
          mats.aluminum
      ];
      const ctrlBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.34, 0.20),
          ctrlBoxMaterials
      );
      ctrlBox.position.set(-0.08, 0.80, bWid / 2 - 0.12);
      ctrlBox.castShadow = true;
      basketGroup.add(ctrlBox);

      // 4. Vertical 3-Rung Access Ladder hanging below the basket (exact detail from photo image_260179.jpg!)
      const ladderGroup = new THREE.Group();
      const ladderW = 0.48;
      const ladderH = 0.78;
      ladderGroup.position.set(-0.02, -ladderH / 2 - 0.02, bWid / 2 - 0.02);

      [-ladderW / 2, ladderW / 2].forEach(xStile => {
          const stile = new THREE.Mesh(
              new THREE.BoxGeometry(0.022, ladderH, 0.035),
              mats.aluminum
          );
          stile.position.x = xStile;
          ladderGroup.add(stile);
      });

      [-0.28, -0.02, 0.24].forEach(yRung => {
          const rung = new THREE.Mesh(
              new THREE.CylinderGeometry(0.012, 0.012, ladderW, 10).rotateZ(Math.PI / 2),
              mats.aluminum
          );
          rung.position.y = yRung;
          ladderGroup.add(rung);
      });

      basketGroup.add(ladderGroup);
  }

  function buildCadDimensions() {
    dimensionGroup = new THREE.Group();
    dimensionGroup.name = 'dimensions';
    vehicleRoot.add(dimensionGroup);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function makeLabel(text) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(15,23,42,0.92)';
      ctx.strokeStyle = 'rgba(56,189,248,0.7)';
      ctx.lineWidth = 3;
      roundRect(ctx, 8, 8, 240, 48, 8);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 28px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(text) + ' mm', 128, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      spr.scale.set(0.55, 0.14, 1);
      return spr;
    }
    function arrowHead(from, to) {
      const dir = new THREE.Vector3().subVectors(to, from);
      if (dir.length() < 1e-4) return;
      dir.normalize();
      const side = new THREE.Vector3(0, 1, 0).cross(dir);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(dir);
      side.normalize().multiplyScalar(0.05);
      const back = dir.clone().multiplyScalar(-0.1);
      const tip = to.clone();
      const geo = new THREE.BufferGeometry().setFromPoints([
        tip, tip.clone().add(back).add(side),
        tip, tip.clone().add(back).sub(side),
      ]);
      dimensionGroup.add(new THREE.LineSegments(geo, lineMat));
    }
    function addDimLine(p1, p2, ext1, ext2, labelText) {
      const pts = [];
      if (ext1) { pts.push(ext1, p1); }
      pts.push(p1, p2);
      if (ext2) { pts.push(p2, ext2); }
      dimensionGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
      arrowHead(p1, p2);
      arrowHead(p2, p1);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y += 0.06;
      const spr = makeLabel(labelText);
      spr.position.copy(mid);
      dimensionGroup.add(spr);
    }
    const zPlane = -1.75;
    addDimLine(
        new THREE.Vector3(DIMENSIONS.frontAxleX, 0.03, zPlane),
        new THREE.Vector3(DIMENSIONS.rearAxleX, 0.03, zPlane),
        new THREE.Vector3(DIMENSIONS.frontAxleX, 0.03, -0.95),
        new THREE.Vector3(DIMENSIONS.rearAxleX, 0.03, -0.95),
        '3220'
    );
    addDimLine(
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, zPlane),
        new THREE.Vector3(DIMENSIONS.frontAxleX, 0.03, zPlane),
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, -0.95),
        null,
        '905'
    );
    addDimLine(
        new THREE.Vector3(DIMENSIONS.rearAxleX, 0.03, zPlane),
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, zPlane),
        null,
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, -0.95),
        '1152'
    );
    addDimLine(
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, zPlane - 0.48),
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, zPlane - 0.48),
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, zPlane),
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, zPlane),
        '5277'
    );
    addDimLine(
        new THREE.Vector3(-3.35, 0, 0),
        new THREE.Vector3(-3.35, DIMENSIONS.stowedHeight, 0),
        new THREE.Vector3(-2.76, 0, 0),
        new THREE.Vector3(-0.35, DIMENSIONS.stowedHeight, 0),
        '2800'
    );
    addDimLine(
        new THREE.Vector3(3.05, 0.03, -DIMENSIONS.cabWidth / 2),
        new THREE.Vector3(3.05, 0.03, DIMENSIONS.cabWidth / 2),
        new THREE.Vector3(2.51, 0.03, -DIMENSIONS.cabWidth / 2),
        new THREE.Vector3(2.51, 0.03, DIMENSIONS.cabWidth / 2),
        '1860'
    );
    addDimLine(
        new THREE.Vector3(-3.45, 0.03, -DIMENSIONS.outriggerMaxSpan / 2),
        new THREE.Vector3(-3.45, 0.03, DIMENSIONS.outriggerMaxSpan / 2),
        new THREE.Vector3(-2.35, 0.03, -DIMENSIONS.outriggerMaxSpan / 2),
        new THREE.Vector3(-2.35, 0.03, DIMENSIONS.outriggerMaxSpan / 2),
        '2910'
    );
    dimensionGroup.visible = false;
  dimensionGroup.traverse((obj) => {
    obj.raycast = () => {};
  });
  }

  function setPoseTargets(pose) {
    state.target.beamExt = (pose.frontBeam ?? pose.legs ?? 0) * 100;
    state.target.frontJackDown = (pose.frontJack ?? pose.legs ?? 0) * 100;
    state.target.rearJackDown = (pose.rearJack ?? pose.legs ?? 0) * 100;
    state.target.turretDeg = pose.turretDeg ?? 0;
    state.target.lowerBoom = (pose.lowerBoom ?? pose.lift ?? 0) * 100;
    state.target.upperBoom = (pose.upperBoom ?? pose.lift ?? 0) * 100;
    state.target.telescope = (pose.telescope ?? 0) * 100;
    state.target.basketRotDeg = pose.basketRotDeg ?? 0;
    state.target.steeringDeg = pose.steeringDeg ?? 0;
    state.target.doorsOpen = pose.doorsOpen ?? 0;
    state.target.shutterOpen = (pose.shutterOpen ?? 0) * 100;
    state.showDimensions = !!pose.showDimensions;
    if (dimensionGroup) dimensionGroup.visible = state.showDimensions;
  }

  initMaterials();
  vehicleRoot = new THREE.Group();
  vehicleRoot.name = "ranger-cad";
  // Root Vehicle Assembly
  // 4 Wheels (stay on ground Y = 0.390m while chassis lifts on outriggers)
  const wheelTrackHalf = 0.785; // 1860mm outer tire/body width
  frontWheelPivotR = new THREE.Group();
  frontWheelPivotR.position.set(DIMENSIONS.frontAxleX, 0.390, wheelTrackHalf);
  frontWheelPivotR.add(createFordRangerWheel());
  
  frontWheelPivotL = new THREE.Group();
  frontWheelPivotL.position.set(DIMENSIONS.frontAxleX, 0.390, -wheelTrackHalf);
  const fwL = createFordRangerWheel();
  fwL.rotation.y = Math.PI;
  frontWheelPivotL.add(fwL);
  
  const rearWheelR = createFordRangerWheel();
  rearWheelR.position.set(DIMENSIONS.rearAxleX, 0.390, wheelTrackHalf);
  const rearWheelL = createFordRangerWheel();
  rearWheelL.position.set(DIMENSIONS.rearAxleX, 0.390, -wheelTrackHalf);
  rearWheelL.rotation.y = Math.PI;
  
  // Front & Rear 4x4 Axles & Differential Housings
  const fAxle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, wheelTrackHalf * 2, 16).rotateX(Math.PI / 2),
      mats.chassisBlack
  );
  fAxle.position.set(DIMENSIONS.frontAxleX, 0.390, 0);
  const rAxle = fAxle.clone();
  rAxle.position.set(DIMENSIONS.rearAxleX, 0.390, 0);
  const rDiff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), mats.chassisBlack);
  rDiff.position.set(DIMENSIONS.rearAxleX, 0.390, 0);
  
  vehicleRoot.add(frontWheelPivotR, frontWheelPivotL, rearWheelR, rearWheelL, fAxle, rAxle, rDiff);
  
  // Suspended Chassis + Cab + Pickup Bed + CO.ME.T. 14m Platform
  chassisSuspendGroup = new THREE.Group();
  vehicleRoot.add(chassisSuspendGroup);
  
  buildFordRangerSingleCab(chassisSuspendGroup);
  buildBedAndOutriggers(chassisSuspendGroup);
  buildComet14mPlatform(chassisSuspendGroup);
  buildCadDimensions();

  function updateKinematics(dt) {
      const lerpFactor = Math.min(1, dt * 6.5);

      for (const key in state.target) {
          state.current[key] += (state.target[key] - state.current[key]) * lerpFactor;
      }

      // 1. Steering & FIXED Outward Door Opening
      // Right door (+Z) hinges at front (+X) and extends along -X.
      // Rotating by +doorRad around Y swings the rear (-X) outward toward +Z!
      // Left door (-Z) rotating by -doorRad around Y swings the rear (-X) outward toward -Z!
      const steerRad = THREE.MathUtils.degToRad(state.current.steeringDeg);
      frontWheelPivotL.rotation.y = steerRad;
      frontWheelPivotR.rotation.y = steerRad;

      const doorRad = THREE.MathUtils.degToRad(state.current.doorsOpen * 64);
      doorPivotR.rotation.y = doorRad;   // Swings outward to +Z
      doorPivotL.rotation.y = -doorRad;  // Swings outward to -Z

      // Roller shutter cabinet animation
      const shutterFrac = state.current.shutterOpen / 100;
      shutterSlatsGroup.scale.y = Math.max(0.08, 1 - shutterFrac * 0.90);
      shutterSlatsGroup.position.y = shutterFrac * 0.34;

      // 2. Outriggers (1860 mm stowed -> 2910 mm extended span)
      const beamFrac = state.current.beamExt / 100;
      const outZ = 0.82 + beamFrac * (1.455 - 0.82); // 1.455 * 2 = 2.910 m!
      outriggers.fl.slideGroup.position.z = -outZ;
      outriggers.fr.slideGroup.position.z = outZ;
      outriggers.rl.slideGroup.position.z = -outZ;
      outriggers.rr.slideGroup.position.z = outZ;

      const fJackFrac = state.current.frontJackDown / 100;
      const rJackFrac = state.current.rearJackDown / 100;
      const avgGrounded = Math.min(fJackFrac, rJackFrac);
      const chassisLift = Math.max(0, (avgGrounded - 0.65) / 0.35) * 0.065;
      chassisSuspendGroup.position.y = chassisLift;

      const maxStroke = 0.19 + chassisLift;
      outriggers.fl.pistonGroup.position.y = -0.16 - fJackFrac * maxStroke;
      outriggers.fr.pistonGroup.position.y = -0.16 - fJackFrac * maxStroke;
      outriggers.rl.pistonGroup.position.y = -0.16 - rJackFrac * maxStroke;
      outriggers.rr.pistonGroup.position.y = -0.16 - rJackFrac * maxStroke;

      outriggers.fl.contactRing.material.opacity = fJackFrac > 0.68 ? 0.8 : 0;
      outriggers.fr.contactRing.material.opacity = fJackFrac > 0.68 ? 0.8 : 0;
      outriggers.rl.contactRing.material.opacity = rJackFrac > 0.68 ? 0.8 : 0;
      outriggers.rr.contactRing.material.opacity = rJackFrac > 0.68 ? 0.8 : 0;

      // 3. CO.ME.T. 14m Aerial Platform Kinematics (0% = stowed, 100% = full lift!)
      // 3. CO.ME.T. 14m Aerial Platform Kinematics (0% = transversely stowed behind cab, 100% = full 14m lift!)
      turretGroup.rotation.y = THREE.MathUtils.degToRad(state.current.turretDeg);

      // Lower Pantograph pivots at top of turret (Y=1.66m) and in stowed state (0%) hangs down-left at stowedLowerAngle (+0.44 rad).
      // Increasing lowerBoom from 0 -> 100 rotates it around local X from +0.44 rad to +2.48 rad (pointing steeply UPWARD!).
      const stowedLowerAngle = 0.44;
      const currentLowerAngle = stowedLowerAngle + (state.current.lowerBoom / 100) * 2.04;
      lowerBoomGroup.rotation.x = currentLowerAngle;
      lowerParallelLinkGroup.rotation.x = currentLowerAngle;

      // Keep intermediate knuckle vertically upright regardless of pantograph angle
      knuckleRiserGroup.rotation.x = -currentLowerAngle;

      // Upper Main Boom extends along local +Y.
      // In stowed state (0%) it is tilted at stowedUpperAngle (-0.52 rad) from left knuckle up-right to the basket.
      // Raising upperBoom from 0 -> 100 adjusts its elevation angle from -0.52 rad to +1.05 rad (from near-vertical to horizontal outreach!).
      const stowedUpperAngle = -0.52;
      const currentUpperAngle = stowedUpperAngle + (state.current.upperBoom / 100) * 1.42;
      upperBoomGroup.rotation.x = currentUpperAngle;

      // Two-stage telescopic extension along local +Y (up to 3.40m additional extension)
      const teleFrac = state.current.telescope / 100;
      teleBoom1Group.position.y = 0.05 + teleFrac * 1.65;
      teleBoom2Group.position.y = 0.05 + teleFrac * 1.65;

      // Auto-leveling basket carrier (counter-rotates around X so the basket always remains strictly horizontal!)
      jibCarrierGroup.rotation.x = -currentUpperAngle;
      basketRotateGroup.rotation.y = THREE.MathUtils.degToRad(state.current.basketRotDeg);

      vehicleRoot.updateMatrixWorld(true);
      updateAllHydraulicCylinders();
  }

  setPoseTargets({ legs: 1, lift: 0, doorsOpen: 0 });
  for (const key of Object.keys(state.target)) {
    state.current[key] = state.target[key];
  }
  updateKinematics(1);

  function tick(dt, pose) {
    elapsed += dt;
    if (pose) setPoseTargets(pose);
    updateKinematics(dt);
  }

  function dispose() {
    vehicleRoot.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose?.();
      if (obj.material) {
        const matsArr = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of matsArr) {
          m.map?.dispose?.();
          m.dispose?.();
        }
      }
    });
  }

  return {
    root: vehicleRoot,
    tick,
    dispose,
    setShowDimensions(v) {
      state.showDimensions = !!v;
      if (dimensionGroup) dimensionGroup.visible = state.showDimensions;
    },
    anchors: {
      frontBeam: () => outriggers.fr && outriggers.fr.slideGroup,
      frontJack: () => outriggers.fr && outriggers.fr.pistonGroup,
      rearJack: () => outriggers.rr && outriggers.rr.pistonGroup,
      turret: () => turretGroup,
      lowerBoom: () => lowerBoomGroup,
      upperBoom: () => upperBoomGroup,
      telescope: () => teleBoom2Group,
      basket: () => basketRotateGroup,
      steering: () => frontWheelPivotR,
      doorL: () => doorPivotL,
      doorR: () => doorPivotR,
      shutter: () => shutterSlatsGroup,
    },
  };
}
