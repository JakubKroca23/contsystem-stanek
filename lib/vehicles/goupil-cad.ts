// @ts-nocheck
/** Auto-ported CAD vehicle (goupil-cad) from HTML simulator. */
import * as THREE from "three";

export function createGoupilCad() {
  const DIMENSIONS = {
      totalLength: 5.127,      // 5127 mm
      frontOverhang: 0.586,    // 586 mm
      wheelbase: 3.450,        // 3450 mm
      rearOverhang: 1.092,     // 1092 mm
      stowedHeight: 2.381,     // 2381 mm
      cabWidth: 1.974,         // 1974 mm (overall width across mirrors/outriggers)
      outriggerLongDist: 2.177,// 2177 mm longitudinal distance between front & rear jacks
      rearOutriggerSpan: 1.788,// 1788 mm rear outrigger width
      frontOutriggerMax: 2.988,// 2988 mm front outrigger extended width
      frontAxleX: 1.725,       // +1725 mm from wheelbase midpoint
      rearAxleX: -1.725,       // -1725 mm from wheelbase midpoint
      frontBumperX: 1.725 + 0.586, // +2.311 m
      rearEndX: -1.725 - 1.092,    // -2.817 m
      frontOutriggerX: 0.450,      // Right behind cab (+450 mm)
      rearOutriggerX: 0.450 - 2.177 // -1.727 m (2177 mm behind front outrigger!)
  };
  const state = {
    target: {
      frontBeamExt: 0, frontJackDown: 0, rearJackDown: 0,
      turretDeg: 0, lowerBoom: 0, upperBoom: 0, telescope: 0,
      basketRotDeg: 0, steeringDeg: 0, doorsOpen: 0
    },
    current: {
      frontBeamExt: 0, frontJackDown: 0, rearJackDown: 0,
      turretDeg: 0, lowerBoom: 0, upperBoom: 0, telescope: 0,
      basketRotDeg: 0, steeringDeg: 0, doorsOpen: 0, chassisLiftY: 0
    },
    showDimensions: false,
    beaconsActive: true,
  };
  let vehicleRoot, chassisSuspendGroup;
  let frontWheelPivotL, frontWheelPivotR;
  let doorPivotL, doorPivotR;
  let beaconLightMesh1, beaconLightMesh2, beaconPointLight;
  const outriggers = { fl: {}, fr: {}, rl: {}, rr: {} };
  let turretGroup, lowerBoomGroup, lowerParallelLinkGroup;
  let knuckleRiserGroup, upperBoomGroup, teleBoom1Group, teleBoom2Group;
  let jibCarrierGroup, basketRotateGroup;
  const hydraulicCylinders = [];
  let dimensionGroup;
  const dimLabels = [];
  let mats;
  let elapsed = 0;

  function createCometLogoTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      // Crisp white boom background
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top & bottom subtle green/blue accent pin-stripes
      ctx.fillStyle = '#159931';
      ctx.fillRect(40, 22, 944, 10);
      ctx.fillStyle = '#0f3f7a';
      ctx.fillRect(40, 224, 944, 8);

      // Stylized shooting star / arc swooshes like on the real COMET boom
      ctx.strokeStyle = '#0f3f7a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(80, 185);
      ctx.quadraticCurveTo(260, 45, 510, 68);
      ctx.stroke();

      ctx.strokeStyle = '#159931';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(110, 198);
      ctx.quadraticCurveTo(290, 75, 540, 88);
      ctx.stroke();

      // Bold "COMET" typography
      ctx.save();
      ctx.font = 'italic 900 112px Inter, Arial, sans-serif';
      ctx.fillStyle = '#0c2e59';
      ctx.fillText('COMET', 210, 178);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#159931';
      ctx.strokeText('COMET', 210, 178);
      ctx.restore();

      // Technical sub-label
      ctx.font = 'bold 28px Inter, Arial, sans-serif';
      ctx.fillStyle = '#159931';
      ctx.fillText('AERIAL PLATFORMS', 670, 175);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      return tex;
  }

  function createHazardStripeTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#dc2626';
      const stripeW = 36;
      for (let x = -128; x < canvas.width + 128; x += stripeW * 2) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + stripeW, 0);
          ctx.lineTo(x + stripeW - 90, canvas.height);
          ctx.lineTo(x - 90, canvas.height);
          ctx.closePath();
          ctx.fill();
      }

      // Metallic border
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, canvas.width, canvas.height);

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return tex;
  }

  function createG6BadgeTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#14171c';
      ctx.fillRect(0, 0, 256, 96);

      // Cyan-blue rounded pill badge matching real G6 door panel
      const grad = ctx.createLinearGradient(0, 10, 256, 86);
      grad.addColorStop(0, '#0095ff');
      grad.addColorStop(1, '#0072ce');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(10, 12, 236, 72, 32);
      ctx.fill();

      ctx.font = 'italic 900 44px Inter, Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('G6', 222, 50);

      return new THREE.CanvasTexture(canvas);
  }

  function createGoupilFrontTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, '#059bff');
      grad.addColorStop(1, '#0077d4');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 128);

      // Narrow recessed air slot at the bottom of the blue bridge
      ctx.fillStyle = '#07223d';
      ctx.beginPath();
      ctx.roundRect(70, 96, 372, 18, 8);
      ctx.fill();

      // Chrome/Silver 3D "G O U P I L" lettering
      ctx.font = '800 38px Inter, Arial, sans-serif';
      ctx.fillStyle = '#043866';
      ctx.textAlign = 'center';
      ctx.fillText('G O U P I L', 258, 70);

      ctx.fillStyle = '#f8fafc';
      ctx.fillText('G O U P I L', 256, 67);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      // Front-facing parametric UV runs mirrored when viewed from +X
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = -1;
      tex.offset.x = 1;
      return tex;
  }

  function createGoupilEmblemTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      ctx.clearRect(0, 0, 256, 256);

      // Outer chrome ring
      const ringGrad = ctx.createLinearGradient(0, 0, 256, 256);
      ringGrad.addColorStop(0, '#ffffff');
      ringGrad.addColorStop(0.5, '#94a3b8');
      ringGrad.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(128, 128, 118, 0, Math.PI * 2);
      ctx.fill();

      // Inner glossy black circle
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(128, 128, 96, 0, Math.PI * 2);
      ctx.fill();

      // Stylized silver Goupil Fox/Squirrel head silhouette
      ctx.strokeStyle = '#e2e8f0';
      ctx.fillStyle = '#e2e8f0';
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      // Left ear
      ctx.moveTo(128, 185);
      ctx.lineTo(76, 120);
      ctx.lineTo(82, 62);
      ctx.lineTo(118, 95);
      // Forehead
      ctx.lineTo(138, 95);
      // Right ear
      ctx.lineTo(174, 62);
      ctx.lineTo(180, 120);
      ctx.closePath();
      ctx.stroke();

      // Eye / cheek accents
      ctx.beginPath();
      ctx.arc(108, 126, 7, 0, Math.PI * 2);
      ctx.arc(148, 126, 7, 0, Math.PI * 2);
      ctx.fill();

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      return tex;
  }

  function createLicensePlateTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 112;
      const ctx = canvas.getContext('2d');

      // Black plate holder border
      ctx.fillStyle = '#111318';
      ctx.fillRect(0, 0, 512, 112);

      // White license plate background
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(10, 10, 492, 86, 6);
      ctx.fill();

      // Left EU blue strip (CZ)
      ctx.fillStyle = '#003399';
      ctx.fillRect(10, 10, 48, 86);

      // EU stars circle hint & CZ
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(34, 34, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CZ', 34, 82);

      // CONTSYSTEM company plate lettering
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 42px Inter, Arial, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('CONTSYSTEM', 286, 56);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      // Front-facing parametric UV runs mirrored when viewed from +X
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = -1;
      tex.offset.x = 1;
      return tex;
  }

  function createDiamondPlateTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, 0, 256, 256);

      ctx.fillStyle = '#cbd5e1';
      const step = 32;
      for (let y = 0; y < 256; y += step) {
          for (let x = 0; x < 256; x += step) {
              ctx.save();
              ctx.translate(x + step / 2, y + step / 2);
              ctx.rotate(((x + y) / step) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
              ctx.beginPath();
              ctx.ellipse(0, 0, 10, 3.5, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
          }
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(8, 5);
      return tex;
  }

  // ============================================================================
  // SHARED MATERIALS PALETTE
  // ============================================================================
  mats = {};
  function initMaterials() {
      mats.cabWhite = new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.22,
          metalness: 0.08
      });
      mats.boomWhite = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.25,
          metalness: 0.1
      });
      mats.cometLogoSide = new THREE.MeshStandardMaterial({
          map: createCometLogoTexture(),
          roughness: 0.25,
          metalness: 0.1
      });
      mats.goupilBlue = new THREE.MeshStandardMaterial({
          color: 0x008be6,
          roughness: 0.22,
          metalness: 0.18
      });
      mats.goupilFrontLogo = new THREE.MeshStandardMaterial({
          map: createGoupilFrontTexture(),
          roughness: 0.24,
          metalness: 0.15
      });
      mats.goupilEmblem = new THREE.MeshStandardMaterial({
          map: createGoupilEmblemTexture(),
          roughness: 0.2,
          metalness: 0.6
      });
      mats.licensePlate = new THREE.MeshStandardMaterial({
          map: createLicensePlateTexture(),
          roughness: 0.35,
          metalness: 0.1
      });
      mats.g6Badge = new THREE.MeshStandardMaterial({
          map: createG6BadgeTexture(),
          roughness: 0.4,
          metalness: 0.1
      });
      mats.cometGreen = new THREE.MeshStandardMaterial({
          color: 0x169b32,
          roughness: 0.32,
          metalness: 0.22
      });
      mats.blackTrim = new THREE.MeshStandardMaterial({
          color: 0x181b20,
          roughness: 0.65,
          metalness: 0.15
      });
      mats.chassisBlack = new THREE.MeshStandardMaterial({
          color: 0x14171c,
          roughness: 0.5,
          metalness: 0.4
      });
      mats.tireRubber = new THREE.MeshStandardMaterial({
          color: 0x121316,
          roughness: 0.88,
          metalness: 0.05
      });
      mats.steelRim = new THREE.MeshStandardMaterial({
          color: 0x111317,
          roughness: 0.35,
          metalness: 0.65
      });
      mats.chrome = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.12,
          metalness: 0.92
      });
      mats.aluminum = new THREE.MeshStandardMaterial({
          color: 0xcbd5e1,
          roughness: 0.35,
          metalness: 0.72
      });
      mats.diamondPlate = new THREE.MeshStandardMaterial({
          map: createDiamondPlateTexture(),
          roughness: 0.45,
          metalness: 0.65
      });
      mats.glass = new THREE.MeshPhysicalMaterial({
          color: 0x1e293b,
          transparent: true,
          opacity: 0.52,
          roughness: 0.08,
          metalness: 0.1,
          reflectivity: 0.9
      });
      mats.headlightGlow = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xe0f2fe,
          emissiveIntensity: 1.2,
          roughness: 0.1
      });
      mats.taillightRed = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0x991b1b,
          emissiveIntensity: 0.6,
          roughness: 0.2
      });
      mats.beaconAmber = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.9
      });
      mats.hazardStripe = new THREE.MeshStandardMaterial({
          map: createHazardStripeTexture(),
          roughness: 0.4,
          metalness: 0.2
      });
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

      // End gland cap
      const capGeo = new THREE.CylinderGeometry(barrelRadius * 1.12, barrelRadius * 1.12, 0.04, 16);
      capGeo.rotateX(Math.PI / 2);
      capGeo.translate(0, 0, barrelLen);
      const capMesh = new THREE.Mesh(capGeo, mats.chassisBlack);
      barrelGroup.add(capMesh);

      // Chrome Piston Rod Group (aims back at barrel)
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
  // BUILD GOUPIL G6 WHEELS & AXLES
  // ============================================================================
  function createGoupilWheel() {
      const wheelGroup = new THREE.Group();
      const outerRadius = 0.325; // 650mm diameter
      const tireWidth = 0.195;

      // Main tire tread cylinder with beveled shoulders
      const tireGeo = new THREE.CylinderGeometry(outerRadius, outerRadius, tireWidth, 32);
      tireGeo.rotateX(Math.PI / 2);
      const tireMesh = new THREE.Mesh(tireGeo, mats.tireRubber);
      tireMesh.castShadow = true;
      tireMesh.receiveShadow = true;
      wheelGroup.add(tireMesh);

      // Sidewall torus rings for rounded tire profile
      const torusGeo = new THREE.TorusGeometry(outerRadius - 0.035, 0.04, 14, 32);
      const sideL = new THREE.Mesh(torusGeo, mats.tireRubber);
      sideL.position.z = tireWidth / 2 - 0.022;
      const sideR = new THREE.Mesh(torusGeo, mats.tireRubber);
      sideR.position.z = -tireWidth / 2 + 0.022;
      wheelGroup.add(sideL, sideR);

      // Black steel rim dish (as seen in photo image_0d0474.png)
      const rimGeo = new THREE.CylinderGeometry(0.205, 0.205, tireWidth + 0.008, 28);
      rimGeo.rotateX(Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, mats.steelRim);
      wheelGroup.add(rimMesh);

      // Rim ventilation holes & lug bolts on outer face
      const holeRingGroup = new THREE.Group();
      for (let i = 0; i < 10; i++) {
          const angle = (i / 10) * Math.PI * 2;
          const hole = new THREE.Mesh(
              new THREE.CylinderGeometry(0.016, 0.016, 0.02, 12).rotateX(Math.PI / 2),
              mats.chrome
          );
          hole.position.set(Math.cos(angle) * 0.135, Math.sin(angle) * 0.135, tireWidth / 2 + 0.004);
          holeRingGroup.add(hole);
      }
      for (let i = 0; i < 5; i++) {
          const angle = (i / 5) * Math.PI * 2;
          const lug = new THREE.Mesh(
              new THREE.CylinderGeometry(0.011, 0.011, 0.025, 8).rotateX(Math.PI / 2),
              mats.chrome
          );
          lug.position.set(Math.cos(angle) * 0.072, Math.sin(angle) * 0.072, tireWidth / 2 + 0.008);
          holeRingGroup.add(lug);
      }
      // Center hub cap
      const hubCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.048, 0.052, 0.035, 18).rotateX(Math.PI / 2),
          mats.chassisBlack
      );
      hubCap.position.z = tireWidth / 2 + 0.012;
      holeRingGroup.add(hubCap);

      wheelGroup.add(holeRingGroup);
      const innerRing = holeRingGroup.clone();
      innerRing.scale.z = -1;
      wheelGroup.add(innerRing);

      return wheelGroup;
  }

  // ============================================================================
  // BUILD GOUPIL G6 CABIN (HIGH-PRECISION MATCH TO REAL PHOTOS)
  // ============================================================================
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

      if (doubleSided) {
          material = material.clone();
          material.side = THREE.DoubleSide;
      }
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
  }

  // Helper: Evaluates the exact plan-view & vertical curvature of the Goupil G6 front nose
  // s in [-1, 1] (transverse across width), y in [0.30, 1.24] (height)
  function evalNoseSurfacePoint(s, y, radialOffset = 0) {
      const absS = Math.abs(s);
      const signS = s < 0 ? -1 : 1;

      // Cabin width tapers slightly upward (automotive tumblehome)
      const halfW = 0.855 - Math.max(0, y - 0.55) * 0.085;

      // Smooth corner rounding in plan view: center is gently curved, outer corners wrap smoothly back
      const z = signS * halfW * (0.82 * absS + 0.18 * Math.pow(absS, 0.65)) + signS * radialOffset * Math.pow(absS, 1.5);

      // Longitudinal profile X(y) at centerline (s = 0)
      let xCenter = 2.305;
      if (y < 0.58) {
          // Lower bumper curves forward from bottom skirt up to license plate crown
          const t = (y - 0.30) / 0.28;
          xCenter = 2.255 + 0.052 * Math.sin(t * Math.PI * 0.5);
      } else if (y < 0.88) {
          // Mid white fascia (around Goupil Fox emblem) slopes gently back
          const t = (y - 0.58) / 0.30;
          xCenter = 2.307 - 0.042 * Math.pow(t, 1.25);
      } else if (y < 1.05) {
          // Blue headlight mask zone
          const t = (y - 0.88) / 0.17;
          xCenter = 2.265 - 0.045 * t;
      } else {
          // Upper white nose bridge & hood curve back to windshield base
          const t = (y - 1.05) / 0.19;
          xCenter = 2.220 - 0.34 * Math.pow(t, 1.35);
      }

      // Plan-view sweepback from centerline to fenders (horseshoe curve from top blueprint)
      const sweepBack = 0.145 * Math.pow(absS, 2.0) + 0.215 * Math.pow(absS, 5.2);

      // Central raised trapezoidal relief on the white front bumper (between |s| < 0.42 and y < 0.87)
      let centerRelief = 0;
      if (y < 0.88) {
          const trapWidth = 0.44 - (y - 0.30) * 0.16;
          const blendS = 1.0 - THREE.MathUtils.smoothstep(absS, trapWidth - 0.06, trapWidth + 0.05);
          const blendY = 1.0 - THREE.MathUtils.smoothstep(y, 0.82, 0.88);
          centerRelief = 0.018 * blendS * blendY;
      }

      const x = xCenter - sweepBack + centerRelief + radialOffset * (1.0 - 0.4 * Math.pow(absS, 2));
      return new THREE.Vector3(x, y, z);
  }

  function buildGoupilG6Cab(parentGroup) {
      const cabGroup = new THREE.Group();
      const cabW = 1.720;

      // 1. Cabin floor & rounded black lower rocker sills (práh pod dveřmi)
      const floorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.58, 0.10, cabW - 0.08),
          mats.chassisBlack
      );
      floorMesh.position.set(1.38, 0.39, 0);
      floorMesh.castShadow = true;
      cabGroup.add(floorMesh);

      [-1, 1].forEach(side => {
          // Smooth rounded cylindrical rocker sill under doors
          const sillGeo = new THREE.CylinderGeometry(0.052, 0.052, 1.18, 16).rotateZ(Math.PI / 2);
          sillGeo.scale(1, 0.85, 0.7);
          const sill = new THREE.Mesh(sillGeo, mats.blackTrim);
          sill.position.set(1.10, 0.43, side * (cabW / 2 - 0.025));
          cabGroup.add(sill);
      });

      // 2. Rear Cab Wall with Smooth Tumblehome & Rounded Upper Corners
      const rearWallPatch = createParametricSurface(24, 16, (u, v) => {
          const s = (u - 0.5) * 2; // -1..1
          const y = 0.44 + v * 1.58; // 0.44..2.02
          // Tumblehome: narrows smoothly above beltline Y=1.20
          const tumble = y > 1.18 ? Math.pow((y - 1.18) / 0.84, 1.35) * 0.115 : 0;
          const halfZ = 0.855 - tumble;
          // Round off top corners
          const topCornerDrop = y > 1.85 ? Math.pow(Math.abs(s), 6) * (y - 1.85) * 0.45 : 0;
          const z = s * halfZ;
          const x = 0.62 - 0.018 * (1 - s * s);
          return new THREE.Vector3(x, y - topCornerDrop, z);
      }, mats.cabWhite, true);
      cabGroup.add(rearWallPatch);

      // Rear window glass & protective bars
      const rearGlass = new THREE.Mesh(
          new THREE.PlaneGeometry(1.12, 0.46).rotateY(-Math.PI / 2),
          mats.glass
      );
      rearGlass.position.set(0.595, 1.60, 0);
      cabGroup.add(rearGlass);

      for (let i = -1; i <= 1; i++) {
          const bar = new THREE.Mesh(
              new THREE.CylinderGeometry(0.012, 0.012, 1.22, 12).rotateX(Math.PI / 2),
              mats.blackTrim
          );
          bar.position.set(0.575, 1.60 + i * 0.12, 0);
          cabGroup.add(bar);
      }

      // 3. Smooth Domed White Roof Cap & Aerodynamic Roof Pod (dle fotky image_258999.jpg)
      const roofSurface = createParametricSurface(24, 24, (u, v) => {
          const s = (u - 0.5) * 2; // -1..1 across Z
          // v=0 is rear (X=0.62), v=1 is front windshield header (X=1.54)
          const x = 0.62 + v * 0.92;
          const halfZ = 0.742 - 0.015 * Math.pow(v, 2);
          const z = s * halfZ;
          // Transverse crown + smooth front forehead curve down to windshield
          const crownZ = 0.042 * (1 - Math.pow(Math.abs(s), 2.4));
          const frontDrop = v > 0.78 ? Math.pow((v - 0.78) / 0.22, 2.2) * 0.065 : 0;
          const rearDrop = v < 0.12 ? Math.pow((0.12 - v) / 0.12, 2.0) * 0.025 : 0;
          const y = 2.005 + crownZ - frontDrop - rearDrop;
          return new THREE.Vector3(x, y, z);
      }, mats.cabWhite, true);
      cabGroup.add(roofSurface);

      // Sculpted rounded white roof pod / fairing on top of roof (seen in image_258999.jpg)
      const roofPodGeo = new THREE.SphereGeometry(0.32, 24, 16);
      roofPodGeo.scale(1.15, 0.24, 0.95);
      const roofPod = new THREE.Mesh(roofPodGeo, mats.cabWhite);
      roofPod.position.set(1.05, 2.045, 0);
      roofPod.castShadow = true;
      cabGroup.add(roofPod);

      // Roof-mounted Amber Beacon on left-rear corner
      const cabBeaconBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.045, 0.03, 16),
          mats.blackTrim
      );
      cabBeaconBase.position.set(0.74, 2.04, -0.52);
      const cabBeaconDome = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.038, 0.065, 16),
          mats.beaconAmber
      );
      cabBeaconDome.position.set(0.74, 2.08, -0.52);
      cabGroup.add(cabBeaconBase, cabBeaconDome);

      // 4. Smooth Tubular Curved Black A-Pillar, Roof Arch & B-Pillar Frame
      [-1, 1].forEach(side => {
          // Continuous 3D Catmull-Rom curve from front fender up the sloped A-pillar, rounding the roof arch, to the rear B-pillar
          const frameCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(1.94, 0.90, side * 0.848),  // Base above front wheel arch
              new THREE.Vector3(1.88, 1.22, side * 0.835),  // Base of windshield / mirror mount
              new THREE.Vector3(1.71, 1.58, side * 0.790),  // Mid A-pillar (sloping & leaning inward)
              new THREE.Vector3(1.53, 1.91, side * 0.748),  // Upper windshield corner
              new THREE.Vector3(1.40, 2.00, side * 0.740),  // Smooth rounded roof arch transition
              new THREE.Vector3(1.02, 2.01, side * 0.740),  // Horizontal roof rail
              new THREE.Vector3(0.65, 1.99, side * 0.742),  // Rear roof corner
              new THREE.Vector3(0.63, 1.55, side * 0.790),  // Upper B-pillar
              new THREE.Vector3(0.63, 1.15, side * 0.850)   // Mid B-pillar beltline
          ]);
          const pillarTubeGeo = new THREE.TubeGeometry(frameCurve, 48, 0.054, 16, false);
          const pillarMesh = new THREE.Mesh(pillarTubeGeo, mats.blackTrim);
          pillarMesh.castShadow = true;
          cabGroup.add(pillarMesh);
      });

      // 5. Gently Curved Panoramic Windshield with Black Surround Gasket & Wipers
      const windshieldSurface = createParametricSurface(24, 20, (u, v) => {
          const s = (u - 0.5) * 2; // -1..1 across width
          // v=0 is bottom (Y=1.21, X=1.91), v=1 is top (Y=1.96, X=1.49)
          const y = 1.21 + v * 0.75;
          // Width tapers upward matching the inward-leaning A-pillars
          const halfZ = (0.79 - v * 0.075);
          const z = s * halfZ;
          // Gentle cylindrical curvature across the windshield (center bulges forward by 0.068m)
          const curveForward = 0.068 * (1 - Math.pow(s, 2));
          const x = (1.89 - v * 0.42) + curveForward;
          return new THREE.Vector3(x, y, z);
      }, mats.glass, true);
      cabGroup.add(windshieldSurface);

      // Smooth black windshield perimeter seal
      const wsBlackBorder = createParametricSurface(24, 16, (u, v) => {
          const s = (u - 0.5) * 2;
          const y = 1.19 + v * 0.79;
          const halfZ = (0.82 - v * 0.08);
          const z = s * halfZ;
          const curveForward = 0.066 * (1 - Math.pow(s, 2));
          const x = (1.885 - v * 0.435) + curveForward - 0.006;
          return new THREE.Vector3(x, y, z);
      }, mats.blackTrim, true);
      cabGroup.add(wsBlackBorder);

      // Green circular emission sticker (Umweltplakette) inside bottom-right windshield corner
      const greenSticker = new THREE.Mesh(
          new THREE.CircleGeometry(0.032, 20),
          new THREE.MeshBasicMaterial({ color: 0x16a34a, side: THREE.DoubleSide })
      );
      greenSticker.position.set(1.86, 1.29, 0.65);
      greenSticker.rotation.y = Math.PI / 2 - 0.18;
      greenSticker.rotation.x = 0.48;
      cabGroup.add(greenSticker);

      // Dual Curved Windshield Wipers following the curved windshield base
      [-0.26, 0.24].forEach(zWiper => {
          const wiperPivot = new THREE.Group();
          wiperPivot.position.set(1.94, 1.22, zWiper);
          const arm = new THREE.Mesh(
              new THREE.CylinderGeometry(0.01, 0.012, 0.44, 10).rotateX(Math.PI / 2),
              mats.blackTrim
          );
          arm.position.set(0.01, 0.015, -0.18);
          arm.rotation.y = -0.12;
          const blade = new THREE.Mesh(
              new THREE.BoxGeometry(0.018, 0.018, 0.52),
              mats.blackTrim
          );
          blade.position.set(0.02, 0.025, -0.24);
          blade.rotation.y = -0.06;
          wiperPivot.add(arm, blade);
          cabGroup.add(wiperPivot);
      });

      // 6. Smooth Compound-Curved White Front Nose & Upper Fender Cheeks
      // Main White Nose Body (from Y = 0.30 up to Y = 1.23, smoothly curved in plan & elevation!)
      const whiteNoseBody = createParametricSurface(44, 32, (u, v) => {
          const s = (u - 0.5) * 2; // -1..1
          const y = 0.30 + v * 0.93; // 0.30..1.23
          return evalNoseSurfacePoint(s, y, 0);
      }, mats.cabWhite, true);
      cabGroup.add(whiteNoseBody);

      // Smoothly Curved Matte-Black Service Hood (kapota pod čelním sklem)
      // Follows the exact compound curvature of the upper nose from Y=1.07 to Y=1.225
      const curvedBlackHood = createParametricSurface(32, 18, (u, v) => {
          const s = (u - 0.5) * 2; // -1..1 across hood width
          // Rounded shield contour: narrower at the front tip (v=0), wider at windshield base (v=1)
          const widthEnvelope = 0.68 + 0.16 * Math.sin(v * Math.PI * 0.5);
          const sHood = s * widthEnvelope * (1 - 0.12 * Math.pow(1 - v, 2));
          const yBase = 1.075 + v * 0.145 + 0.022 * (1 - s * s) * (1 - v);
          // Bezel drop at the perimeter so the hood sits with a realistic rounded edge on the white nose
          const edgeDist = Math.min(1 - Math.abs(s), v, 1 - v);
          const lift = 0.014 * THREE.MathUtils.smoothstep(edgeDist, 0, 0.12);
          const pt = evalNoseSurfacePoint(sHood, yBase, lift);
          pt.y += lift * 0.6;
          return pt;
      }, mats.blackTrim, true);
      cabGroup.add(curvedBlackHood);

      // Side Fender Charging Port / Access Flap on Curved Upper Fender Shoulder
      [-1, 1].forEach(side => {
          const portCenter = evalNoseSurfacePoint(side * 0.96, 1.11, 0.008);
          const portGroup = new THREE.Group();
          portGroup.position.copy(portCenter);
          portGroup.rotation.y = side * 0.12;
          portGroup.rotation.x = side * 0.18;

          // Rounded outer frame (cyan-blue on left side, black seam on right side as in photos)
          const frameShape = new THREE.Shape();
          frameShape.absarc(0, 0, 0.068, 0, Math.PI * 2, false);
          const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
              depth: 0.012,
              bevelEnabled: true,
              bevelThickness: 0.006,
              bevelSize: 0.006,
              bevelSegments: 4
          });
          frameGeo.scale(1.15, 0.95, 1);
          frameGeo.rotateY(Math.PI / 2);
          const frameMesh = new THREE.Mesh(frameGeo, side < 0 ? mats.goupilBlue : mats.blackTrim);
          portGroup.add(frameMesh);

          const innerGeo = new THREE.SphereGeometry(0.058, 20, 16);
          innerGeo.scale(0.18, 0.92, 1.12);
          const innerFlap = new THREE.Mesh(innerGeo, mats.cabWhite);
          innerFlap.position.z = side * 0.008;
          portGroup.add(innerFlap);

          cabGroup.add(portGroup);
      });

      // 7. Smooth Wrap-Around Cyan-Blue Goupil Headlight Mask ("Brýle") & LED Angel-Eye Projectors
      // Built as a continuous curved 3D shell that hugs the nose surface and dips at the outer headlight pods!
      const blueMaskSurface = createParametricSurface(48, 20, (u, v) => {
          const s = (u - 0.5) * 2; // -1..1 across the mask (up to |s| = 0.88)
          const sMask = s * 0.89;
          const absS = Math.abs(sMask);

          // Top edge of blue mask follows a smooth horizontal curve at Y ~ 1.055
          const yTop = 1.058 - 0.025 * Math.pow(absS, 3);

          // Bottom edge of blue mask: high in the center bridge (Y=0.925), dips gracefully down to Y=0.815 under the headlights (|s|~0.62), then curves back up!
          const podBell = Math.exp(-Math.pow((absS - 0.62) / 0.22, 2));
          const yBot = 0.932 - 0.118 * podBell + 0.045 * Math.pow(absS, 4);

          const y = yBot + v * (yTop - yBot);

          // Smoothly recess inward around the circular headlight wells (at s = ±0.64, v = 0.5)
          const distToLampL = Math.hypot((sMask - 0.63) * 1.15, (v - 0.48) * 0.35);
          const distToLampR = Math.hypot((sMask + 0.63) * 1.15, (v - 0.48) * 0.35);
          const lampDish = Math.max(
              Math.exp(-Math.pow(distToLampL / 0.13, 2)),
              Math.exp(-Math.pow(distToLampR / 0.13, 2))
          );

          // Soft beveled edge around the outer perimeter of the blue mask
          const edgeFade = THREE.MathUtils.smoothstep(v, 0, 0.12) *
                           THREE.MathUtils.smoothstep(1 - v, 0, 0.12) *
                           THREE.MathUtils.smoothstep(1 - Math.abs(s), 0, 0.08);

          const offset = 0.016 * edgeFade - 0.042 * lampDish;
          return evalNoseSurfacePoint(sMask, y, offset);
      }, mats.goupilBlue, true);
      cabGroup.add(blueMaskSurface);

      // Curved Center "G O U P I L" Lettering & Intake Slot Appliqué on the Blue Bridge
      const logoBridgeSurface = createParametricSurface(20, 10, (u, v) => {
          const s = (u - 0.5) * 0.72; // Center bridge region
          const y = 0.925 + v * 0.125;
          return evalNoseSurfacePoint(s, y, 0.018);
      }, mats.goupilFrontLogo, true);
      cabGroup.add(logoBridgeSurface);

      // Recessed Round Headlight Pods with Glowing White LED Halo Rings ("Angel Eyes")
      [-1, 1].forEach(side => {
          const lampPos = evalNoseSurfacePoint(side * 0.63, 0.94, -0.008);
          const lampGroup = new THREE.Group();
          lampGroup.position.copy(lampPos);
          // Aim slightly outward following the curved nose normal
          lampGroup.rotation.y = -side * 0.28;
          lampGroup.rotation.z = -0.06;

          // Deep black rounded reflector housing
          const wellGeo = new THREE.SphereGeometry(0.068, 24, 16);
          wellGeo.scale(0.55, 1, 1);
          const lampWell = new THREE.Mesh(wellGeo, mats.blackTrim);
          lampGroup.add(lampWell);

          // Glowing White LED Halo Ring ("Angel Eye")
          const haloRing = new THREE.Mesh(
              new THREE.TorusGeometry(0.048, 0.0085, 16, 32).rotateY(Math.PI / 2),
              mats.headlightGlow
          );
          haloRing.position.x = 0.032;
          lampGroup.add(haloRing);

          // Central glass projector dome inside halo ring
          const projLens = new THREE.Mesh(
              new THREE.SphereGeometry(0.033, 20, 16),
              mats.headlightGlow
          );
          projLens.scale.x = 0.55;
          projLens.position.x = 0.024;
          lampGroup.add(projLens);

          cabGroup.add(lampGroup);
      });

      // 8. Round Goupil Fox Emblem, Recessed Fog Lights, Curved License Plate & Smooth Black Bumper Corners
      // Recessed Circular Socket + Round Goupil Fox Emblem on the curved center nose
      const emblemPos = evalNoseSurfacePoint(0, 0.77, 0.012);
      const emblemBezel = new THREE.Mesh(
          new THREE.TorusGeometry(0.062, 0.010, 14, 28).rotateY(Math.PI / 2),
          mats.cabWhite
      );
      emblemBezel.position.copy(emblemPos);
      cabGroup.add(emblemBezel);

      const emblemDisc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.056, 0.056, 0.018, 28).rotateZ(Math.PI / 2),
          mats.goupilEmblem
      );
      emblemDisc.rotation.x = -Math.PI / 2;
      emblemDisc.position.copy(emblemPos);
      emblemDisc.position.x += 0.004;
      cabGroup.add(emblemDisc);

      // Recessed Round Fog / Turn-Signal Lamps in the Curved White Cheeks
      [-1, 1].forEach(side => {
          const fogPos = evalNoseSurfacePoint(side * 0.62, 0.70, -0.004);
          const fogGroup = new THREE.Group();
          fogGroup.position.copy(fogPos);
          fogGroup.rotation.y = -side * 0.28;

          const fogBezel = new THREE.Mesh(
              new THREE.TorusGeometry(0.036, 0.009, 12, 24).rotateY(Math.PI / 2),
              mats.cabWhite
          );
          const fogLens = new THREE.Mesh(
              new THREE.SphereGeometry(0.028, 16, 16),
              mats.chrome
          );
          fogLens.scale.x = 0.45;
          fogGroup.add(fogBezel, fogLens);
          cabGroup.add(fogGroup);
      });

      // Gently Curved European License Plate following the front bumper contour
      const curvedPlate = createParametricSurface(16, 6, (u, v) => {
          const s = (u - 0.5) * 0.58;
          const y = 0.475 + v * 0.112;
          return evalNoseSurfacePoint(s, y, 0.019);
      }, mats.licensePlate, true);
      cabGroup.add(curvedPlate);

      // Rounded Stadium-Shaped Lower Air Intake Slot below License Plate
      const lowerSlotSurface = createParametricSurface(16, 6, (u, v) => {
          const s = (u - 0.5) * 0.46;
          const y = 0.365 + v * 0.048;
          return evalNoseSurfacePoint(s, y, 0.019);
      }, mats.blackTrim, true);
      cabGroup.add(lowerSlotSurface);

      // Smooth Wrap-Around Black Front Bumper Corners (sculpted parametric shells blending into wheel arches!)
      [-1, 1].forEach(side => {
          const blackBumperCorner = createParametricSurface(24, 18, (u, v) => {
              // u=0 is inner vertical edge next to white center trapezoid (|s| ~ 0.38..0.44)
              // u=1 is outer edge wrapping back to the front wheel arch (|s| = 1.0)
              const yMin = 0.30 + u * 0.04;
              // Outer upper wing rises diagonally toward the wheel arch just like in photos!
              const yMax = 0.56 + Math.pow(u, 1.3) * 0.18;
              const y = yMin + v * (yMax - yMin);

              const sInner = 0.43 - (y - 0.30) * 0.15;
              const s = side * (sInner + u * (1.0 - sInner));

              // Smooth beveled edge along inner and upper boundaries
              const edgeFade = THREE.MathUtils.smoothstep(u, 0, 0.08) *
                               THREE.MathUtils.smoothstep(1 - v, 0, 0.12);
              return evalNoseSurfacePoint(s, y, 0.015 * edgeFade);
          }, mats.blackTrim, true);
          cabGroup.add(blackBumperCorner);

          // Smooth Rounded Black Front Wheel Arch Flare (swept 3D tubular fender arch)
          const archPoints = [];
          const numArchPts = 28;
          for (let i = 0; i <= numArchPts; i++) {
              const ang = -0.12 + (i / numArchPts) * (Math.PI + 0.24);
              const ax = DIMENSIONS.frontAxleX + Math.cos(ang) * 0.415;
              const ay = 0.345 + Math.sin(ang) * 0.415;
              const az = side * (0.835 - Math.sin(ang) * 0.012);
              archPoints.push(new THREE.Vector3(ax, ay, az));
          }
          const archCurve = new THREE.CatmullRomCurve3(archPoints);
          const archTubeGeo = new THREE.TubeGeometry(archCurve, 36, 0.068, 16, false);
          archTubeGeo.scale(1, 1, 0.82);
          const archMesh = new THREE.Mesh(archTubeGeo, mats.blackTrim);
          archMesh.castShadow = true;
          cabGroup.add(archMesh);
      });

      // 9. Detailed 3-Seat Cabin Interior with Rounded Dashboard & Headrests
      const dashGeo = new THREE.CylinderGeometry(0.22, 0.22, cabW - 0.22, 16).rotateX(Math.PI / 2);
      dashGeo.scale(1.1, 0.85, 1);
      const dash = new THREE.Mesh(dashGeo, mats.blackTrim);
      dash.position.set(1.76, 1.02, 0);
      cabGroup.add(dash);

      const steerCol = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.028, 0.34, 12),
          mats.blackTrim
      );
      steerCol.position.set(1.62, 1.16, 0.44);
      steerCol.rotation.z = 0.72;
      cabGroup.add(steerCol);

      const steerWheel = new THREE.Mesh(
          new THREE.TorusGeometry(0.155, 0.022, 12, 24),
          mats.blackTrim
      );
      steerWheel.position.set(1.50, 1.26, 0.44);
      steerWheel.rotation.y = Math.PI / 2;
      steerWheel.rotation.x = -0.72;
      cabGroup.add(steerWheel);

      // Three contoured seats with rounded bolsters and headrests
      [-0.46, 0.0, 0.46].forEach((zSeat, idx) => {
          const seatW = idx === 1 ? 0.35 : 0.41;
          const cushion = new THREE.Mesh(
              new THREE.CylinderGeometry(0.22, 0.22, seatW, 16).rotateX(Math.PI / 2),
              mats.blackTrim
          );
          cushion.scale.set(1.0, 0.28, 1.0);
          cushion.position.set(1.02, 0.78, zSeat);

          const backrest = new THREE.Mesh(
              new THREE.CylinderGeometry(0.30, 0.30, seatW - 0.02, 16).rotateX(Math.PI / 2),
              mats.blackTrim
          );
          backrest.scale.set(0.18, 1.0, 1.0);
          backrest.position.set(0.80, 1.12, zSeat);
          backrest.rotation.z = 0.12;

          const headrest = new THREE.Mesh(
              new THREE.SphereGeometry(0.11, 16, 12),
              mats.blackTrim
          );
          headrest.scale.set(0.42, 0.82, 0.95);
          headrest.position.set(0.75, 1.49, zSeat);
          cabGroup.add(cushion, backrest, headrest);
      });

      // 10. Left & Right Opening Cab Doors (with smooth barrel curvature, tumblehome & teardrop mirrors!)
      doorPivotL = createCabDoor(1, cabW);
      doorPivotR = createCabDoor(-1, cabW);
      cabGroup.add(doorPivotL, doorPivotR);

      parentGroup.add(cabGroup);
  }

  function createCabDoor(side, cabW) {
      // Pivot at front hinge (X = +1.86, Z = side * 0.845)
      const pivot = new THREE.Group();
      const zHinge = side * 0.845;
      pivot.position.set(1.86, 0, zHinge);

      // Helper: evaluates smooth stepped top beltline of the white lower door panel
      // dx in [-1.18, 0] (0 is front hinge, -1.18 is rear door edge)
      function getBeltlineY(dx) {
          const u = -dx / 1.18; // 0 at front, 1 at rear
          // Front dip from 1.17 down to 1.105 under mirror, then smooth upward S-curve step at rear (u ~ 0.78) up to 1.255!
          const frontDip = 0.065 * Math.exp(-Math.pow((u - 0.03) / 0.11, 2));
          const rearStep = 0.148 * THREE.MathUtils.smoothstep(u, 0.68, 0.84);
          return 1.105 + frontDip + rearStep;
      }

      // 1. Curved White Door Outer Panel (with subtle vertical barrel crown & rounded edges)
      const doorBodySurface = createParametricSurface(32, 20, (u, v) => {
          // Front edge follows the curved front wheel arch flare
          const yBot = 0.455;
          const dxRear = -1.18;
          // At bottom v=0, front starts behind wheel arch (dx = -0.11); above wheel arch v>0.4, reaches dx = -0.02
          const dxFront = -0.11 * Math.pow(Math.max(0, 1 - v * 1.65), 1.8) - 0.015;
          const dx = dxFront + u * (dxRear - dxFront);
          const yTop = getBeltlineY(dx);
          const y = yBot + v * (yTop - yBot);

          // Vertical barrel curvature (convex door skin) + beveled perimeter
          const edgeFade = THREE.MathUtils.smoothstep(u, 0, 0.05) *
                           THREE.MathUtils.smoothstep(1 - u, 0, 0.05) *
                           THREE.MathUtils.smoothstep(v, 0, 0.06) *
                           THREE.MathUtils.smoothstep(1 - v, 0, 0.06);
          const barrelCrown = 0.018 * Math.sin(v * Math.PI) + 0.008 * edgeFade;
          const zLocal = side * barrelCrown;
          return new THREE.Vector3(dx, y, zLocal);
      }, mats.cabWhite, true);
      pivot.add(doorBodySurface);

      // 2. Curved Tinted Side Door Window Glass (tilting inward at the top to match the cabin's tumblehome!)
      const doorGlassSurface = createParametricSurface(24, 16, (u, v) => {
          // Bottom v=0 follows the stepped beltline; top v=1 follows the sloped A-pillar & roof rail
          const dxBot = -0.10 - u * 0.98;
          const yBot = getBeltlineY(dxBot) - 0.01;

          const dxTop = -0.34 - u * 0.74;
          const yTop = 1.945;

          const dx = dxBot + v * (dxTop - dxBot);
          const y = yBot + v * (yTop - yBot);
          // Tumblehome inward lean: moves 0.105m inward from beltline to roof rail!
          const zLocal = -side * (v * 0.105);
          return new THREE.Vector3(dx, y, zLocal);
      }, mats.glass, true);
      pivot.add(doorGlassSurface);

      // Smooth Black Rear Door Window Pillar (curving inward with tumblehome)
      const rearWindowPillar = createParametricSurface(8, 16, (u, v) => {
          const dx = -1.04 - u * 0.14;
          const y = 1.24 + v * 0.72;
          const zLocal = -side * (v * 0.105) + side * 0.008 * Math.sin(u * Math.PI);
          return new THREE.Vector3(dx, y, zLocal);
      }, mats.blackTrim, true);
      pivot.add(rearWindowPillar);

      // 3. Smoothly Rounded Black Lower Door Cladding Panel with Chamfered Corner
      const doorCladdingSurface = createParametricSurface(24, 12, (u, v) => {
          const y = 0.50 + v * 0.265;
          // Chamfered rear-top corner matching Goupil G6 cladding
          const rearChamfer = v > 0.65 ? (v - 0.65) * 0.16 : 0;
          const dxFront = -0.11;
          const dxRear = -1.04 + rearChamfer;
          const dx = dxFront + u * (dxRear - dxFront);

          const edgeFade = THREE.MathUtils.smoothstep(u, 0, 0.07) *
                           THREE.MathUtils.smoothstep(1 - u, 0, 0.07) *
                           THREE.MathUtils.smoothstep(v, 0, 0.12) *
                           THREE.MathUtils.smoothstep(1 - v, 0, 0.12);
          const zLocal = side * (0.018 + 0.014 * edgeFade);
          return new THREE.Vector3(dx, y, zLocal);
      }, mats.blackTrim, true);
      pivot.add(doorCladdingSurface);

      // Cyan-Blue "G6" Pill Badge inset on the rear of the black door cladding
      const badgeMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.27, 0.092),
          mats.g6Badge
      );
      badgeMesh.position.set(-0.84, 0.61, side * 0.034);
      if (side < 0) badgeMesh.rotation.y = Math.PI;
      pivot.add(badgeMesh);

      // Recessed Smooth Oval Black Door Handle at the stepped rear shoulder
      const handleGeo = new THREE.SphereGeometry(0.045, 16, 14);
      handleGeo.scale(0.55, 1.65, 0.35);
      const handleOuter = new THREE.Mesh(handleGeo, mats.blackTrim);
      handleOuter.position.set(-1.05, 1.03, side * 0.022);
      pivot.add(handleOuter);

      // 4. Sleek Aerodynamic Teardrop Side Mirror with Wrap-Around Chrome/LED Strip
      const mirrorGroup = new THREE.Group();
      mirrorGroup.position.set(-0.14, 1.24, side * 0.015);

      // Smooth curved twin support arms
      [-0.022, 0.032].forEach((yArm, idx) => {
          const armGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.16, 12).rotateX(Math.PI / 2);
          armGeo.scale(1.4, 0.75, 1);
          const armMesh = new THREE.Mesh(armGeo, mats.blackTrim);
          armMesh.position.set(-idx * 0.012, yArm, side * 0.075);
          mirrorGroup.add(armMesh);
      });

      // Sculpted Teardrop Mirror Shell (built from a deformed high-res ellipsoid instead of a Box!)
      const shellGeo = new THREE.SphereGeometry(0.115, 28, 20);
      const posAttr = shellGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
          let x = posAttr.getX(i);
          let y = posAttr.getY(i);
          let z = posAttr.getZ(i);
          // Flatten rear glass face (-x), round front aerodynamic cap (+x)
          x *= (x < 0 ? 0.35 : 0.68);
          y *= 0.72;
          z *= 1.05;
          // Slight aerodynamic sweep toward outer tip
          x -= Math.abs(z) * 0.18;
          posAttr.setXYZ(i, x, y, z);
      }
      shellGeo.computeVertexNormals();
      const shell = new THREE.Mesh(shellGeo, mats.blackTrim);
      shell.position.set(-0.02, 0.035, side * 0.165);
      shell.rotation.y = -side * 0.14;
      shell.castShadow = true;
      mirrorGroup.add(shell);

      // Curved Chrome/LED Turn Signal Strip wrapping smoothly around the front of the teardrop mirror shell
      const ledCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.015, 0.048, side * 0.095),
          new THREE.Vector3(0.052, 0.048, side * 0.165),
          new THREE.Vector3(0.022, 0.048, side * 0.255)
      ]);
      const ledTube = new THREE.Mesh(
          new THREE.TubeGeometry(ledCurve, 20, 0.0085, 10, false),
          mats.headlightGlow
      );
      mirrorGroup.add(ledTube);

      pivot.add(mirrorGroup);

      return pivot;
  }

  // ============================================================================
  // BUILD CHASSIS, ALUMINUM DECK, SIDE TOOLBOXES & OUTRIGGERS
  // ============================================================================
  function buildChassisAndOutriggers(parentGroup) {
      const chassisGroup = new THREE.Group();

      // 1. Main Steel Ladder Frame Rails (from front axle +1.90m back to rear bumper -2.45m)
      [-0.42, 0.42].forEach(zRail => {
          const rail = new THREE.Mesh(
              new THREE.BoxGeometry(4.35, 0.16, 0.09),
              mats.chassisBlack
          );
          rail.position.set(-0.25, 0.44, zRail);
          rail.castShadow = true;
          chassisGroup.add(rail);
      });

      // Platform Flatbed Subframe & Aluminum Diamond-Plate Deck (X from +0.56 to -2.25)
      const deckSubframe = new THREE.Mesh(
          new THREE.BoxGeometry(2.82, 0.10, 1.72),
          mats.chassisBlack
      );
      deckSubframe.position.set(-0.85, 0.56, 0);
      deckSubframe.castShadow = true;
      chassisGroup.add(deckSubframe);

      const diamondDeck = new THREE.Mesh(
          new THREE.BoxGeometry(2.80, 0.025, 1.70),
          mats.diamondPlate
      );
      diamondDeck.position.set(-0.85, 0.62, 0);
      diamondDeck.receiveShadow = true;
      chassisGroup.add(diamondDeck);

      // 2. Brushed Aluminum / Stainless Side Toolboxes (seen between front outrigger and rear wheel)
      [-1, 1].forEach(side => {
          const boxGroup = new THREE.Group();
          const boxBody = new THREE.Mesh(
              new THREE.BoxGeometry(0.95, 0.34, 0.42),
              mats.aluminum
          );
          boxBody.castShadow = true;
          boxGroup.add(boxBody);

          // Recessed lid frame & T-handle latches
          const lid = new THREE.Mesh(
              new THREE.BoxGeometry(0.89, 0.28, 0.02),
              mats.chrome
          );
          lid.position.z = side * 0.21;
          boxGroup.add(lid);

          [-0.25, 0.25].forEach(xLatch => {
              const latch = new THREE.Mesh(
                  new THREE.BoxGeometry(0.06, 0.05, 0.03),
                  mats.blackTrim
              );
              latch.position.set(xLatch, 0.05, side * 0.215);
              boxGroup.add(latch);
          });

          boxGroup.position.set(-0.55, 0.38, side * 0.66);
          chassisGroup.add(boxGroup);

          // Molded Black Rear Wheel Fender Arch (around rear axle X = -1.725m)
          const rArchShape = new THREE.Shape();
          rArchShape.absarc(0, 0, 0.43, 0, Math.PI, false);
          rArchShape.absarc(0, 0, 0.36, Math.PI, 0, true);
          const rArchGeo = new THREE.ExtrudeGeometry(rArchShape, { depth: 0.28, bevelEnabled: false });
          const rArchMesh = new THREE.Mesh(rArchGeo, mats.blackTrim);
          rArchMesh.position.set(DIMENSIONS.rearAxleX, 0.33, side * 0.62 - (side > 0 ? 0 : 0.28));
          rArchMesh.castShadow = true;
          chassisGroup.add(rArchMesh);
      });

      // 3. Rear Underrun Bumper & Taillights (at X = -2.35m)
      const rearBumper = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.22, 1.76),
          mats.chassisBlack
      );
      rearBumper.position.set(-2.32, 0.42, 0);
      rearBumper.castShadow = true;
      chassisGroup.add(rearBumper);

      [-0.72, 0.72].forEach(zTail => {
          const tailLamp = new THREE.Mesh(
              new THREE.BoxGeometry(0.04, 0.10, 0.22),
              mats.taillightRed
          );
          tailLamp.position.set(-2.415, 0.42, zTail);
          chassisGroup.add(tailLamp);
      });

      // 4. FRONT OUTRIGGERS (at X = +0.450m, right behind cab!)
      // Blueprint spec: extends horizontally up to 2988 mm span (Z = ±1.494 m), stowed at ~1974 mm (Z = ±0.92 m)
      const frontHousing = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.16, 1.76),
          mats.chassisBlack
      );
      frontHousing.position.set(DIMENSIONS.frontOutriggerX, 0.48, 0);
      chassisGroup.add(frontHousing);

      outriggers.fl = createOutriggerAssembly(1, true);
      outriggers.fr = createOutriggerAssembly(-1, true);
      outriggers.fl.root.position.set(DIMENSIONS.frontOutriggerX, 0.48, 0);
      outriggers.fr.root.position.set(DIMENSIONS.frontOutriggerX, 0.48, 0);
      chassisGroup.add(outriggers.fl.root, outriggers.fr.root);

      // 5. REAR OUTRIGGERS (at X = -1.727m, exactly 2177 mm behind front outriggers!)
      // Blueprint spec: rear outrigger span = 1788 mm (Z = ±0.894 m)
      const rearHousing = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.15, 1.74),
          mats.chassisBlack
      );
      rearHousing.position.set(DIMENSIONS.rearOutriggerX - 0.42, 0.48, 0);
      chassisGroup.add(rearHousing);

      outriggers.rl = createOutriggerAssembly(1, false);
      outriggers.rr = createOutriggerAssembly(-1, false);
      // Place rear outriggers behind the rear wheels matching the side & top drawings
      outriggers.rl.root.position.set(-2.12, 0.48, 0);
      outriggers.rr.root.position.set(-2.12, 0.48, 0);
      chassisGroup.add(outriggers.rl.root, outriggers.rr.root);

      parentGroup.add(chassisGroup);
  }

  function createOutriggerAssembly(side, isFront) {
      const root = new THREE.Group();
      const slideGroup = new THREE.Group();
      root.add(slideGroup);

      // Base lateral Z offset when stowed:
      // Front stowed Z = 0.92m (1840mm center-to-center, 1974mm outer pad width)
      // Rear fixed Z = 0.894m (1788mm center-to-center as per blueprint!)
      const baseZ = isFront ? 0.920 : 0.894;
      slideGroup.position.z = side * baseZ;

      // Telescopic horizontal box beam (visible when front outrigger slides out to 2988 mm!)
      const beamLen = isFront ? 0.75 : 0.25;
      const hBeam = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.11, beamLen),
          mats.aluminum
      );
      hBeam.position.z = -side * (beamLen / 2);
      hBeam.castShadow = true;
      slideGroup.add(hBeam);

      // Yellow/Red hazard markings on horizontal outrigger beam
      const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.115, 0.06, beamLen * 0.8),
          mats.hazardStripe
      );
      stripe.position.z = -side * (beamLen * 0.45);
      slideGroup.add(stripe);

      // Vertical hydraulic stabilizer cylinder barrel (black with slight outward cant)
      const barrelOuter = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.42, 16),
          mats.chassisBlack
      );
      barrelOuter.position.y = -0.05;
      barrelOuter.castShadow = true;
      slideGroup.add(barrelOuter);

      // Top hydraulic valve cap (silver/blue detail seen in photo)
      const valveCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.048, 0.048, 0.08, 16),
          mats.goupilBlue
      );
      valveCap.position.y = 0.18;
      slideGroup.add(valveCap);

      // Moving vertical piston + circular footpad group
      const pistonGroup = new THREE.Group();
      pistonGroup.position.y = -0.26; // Stowed height: pad sits ~0.16m above ground

      const chromeRod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.036, 0.36, 16),
          mats.chrome
      );
      chromeRod.position.y = 0.16;
      pistonGroup.add(chromeRod);

      // Conical/Circular Heavy-Duty Footpad (exact match to photo & top view circles)
      const padCone = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.115, 0.045, 20),
          mats.chassisBlack
      );
      padCone.position.y = -0.015;
      padCone.castShadow = true;
      pistonGroup.add(padCone);

      // Ground pressure indicator ring (glows green when grounded)
      const contactRing = new THREE.Mesh(
          new THREE.RingGeometry(0.12, 0.155, 24).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0 })
      );
      contactRing.position.y = -0.036;
      pistonGroup.add(contactRing);

      slideGroup.add(pistonGroup);

      return { root, slideGroup, pistonGroup, contactRing, side, baseZ, isFront };
  }

  // ============================================================================
  // BUILD COMET AERIAL WORK PLATFORM (TURRET, PANTOGRAPH, TELESCOPIC BOOM & BASKET)
  // ============================================================================
  function buildCometAerialPlatform(parentGroup) {
      // Base Pedestal mounted on deck at X = -0.80m, Y = 0.63m
      const pedestal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, 0.24, 24),
          mats.cometGreen
      );
      pedestal.position.set(-0.80, 0.75, 0);
      pedestal.castShadow = true;
      parentGroup.add(pedestal);

      // Slewing ring bearing (black steel ring)
      const slewRing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.31, 0.31, 0.06, 28),
          mats.chassisBlack
      );
      slewRing.position.set(-0.80, 0.89, 0);
      parentGroup.add(slewRing);

      // 1. ROTATING TURRET GROUP (Zelená otočná věž COMET)
      turretGroup = new THREE.Group();
      turretGroup.position.set(-0.80, 0.92, 0);
      parentGroup.add(turretGroup);

      // Turret base plate & twin vertical cheek plates (painted Comet green)
      const turretBase = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.06, 0.48),
          mats.cometGreen
      );
      turretBase.position.y = 0.03;
      turretGroup.add(turretBase);

      [-0.17, 0.17].forEach(zCheek => {
          const cheek = new THREE.Mesh(
              new THREE.BoxGeometry(0.46, 0.88, 0.045),
              mats.cometGreen
          );
          cheek.position.set(-0.04, 0.46, zCheek);
          cheek.castShadow = true;
          turretGroup.add(cheek);
      });

      // Amber Warning Beacon on Turret
      const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 12), mats.blackTrim);
      beaconPost.position.set(-0.22, 0.94, 0.17);
      turretGroup.add(beaconPost);
      beaconLightMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.09, 16), mats.beaconAmber);
      beaconLightMesh1.position.set(-0.22, 1.02, 0.17);
      turretGroup.add(beaconLightMesh1);

      // 2. LOWER PANTOGRAPH BOOM (4-Bar Parallelogram Mechanism)
      // Pivot on turret at local (-0.08, 0.32, 0).
      // Transport (photo): nearly vertical green riser right behind the cab, compact V-fold.
      const pantographLen = 1.38;
      const stowedLowerAngle = 1.22; // ~70° — steep behind cab (matches transport photo)

      lowerBoomGroup = new THREE.Group();
      lowerBoomGroup.position.set(-0.08, 0.34, 0);
      lowerBoomGroup.rotation.z = stowedLowerAngle;
      turretGroup.add(lowerBoomGroup);

      // Main lower pantograph beam (white & green structural tube)
      const lowerArmMesh = new THREE.Mesh(
          new THREE.BoxGeometry(pantographLen, 0.16, 0.22),
          mats.boomWhite
      );
      lowerArmMesh.position.set(pantographLen / 2, 0, 0);
      lowerArmMesh.castShadow = true;
      lowerBoomGroup.add(lowerArmMesh);

      // Parallel tension link rod below main lower arm (completes the 4-bar parallelogram)
      lowerParallelLinkGroup = new THREE.Group();
      lowerParallelLinkGroup.position.set(-0.08, 0.14, 0);
      lowerParallelLinkGroup.rotation.z = stowedLowerAngle;
      turretGroup.add(lowerParallelLinkGroup);

      [-0.13, 0.13].forEach(zLink => {
          const pLink = new THREE.Mesh(
              new THREE.BoxGeometry(pantographLen, 0.055, 0.03),
              mats.cometGreen
          );
          pLink.position.set(pantographLen / 2, 0, zLink);
          pLink.castShadow = true;
          lowerParallelLinkGroup.add(pLink);
      });

      // Lower Pantograph Lift Hydraulic Cylinder (from turret base to lowerBoomGroup)
      registerHydraulicLink(
          turretGroup, new THREE.Vector3(0.14, 0.12, 0),
          lowerBoomGroup, new THREE.Vector3(0.76, -0.09, 0),
          0.052, 0.034, 0.64, mats.cometGreen
      );

      // 3. INTERMEDIATE KNUCKLE RISER (Zelený kloub za kabinou, top at Y = 2381 mm when stowed!)
      knuckleRiserGroup = new THREE.Group();
      knuckleRiserGroup.position.set(pantographLen, 0, 0);
      // Counter-rotated in update loop so it always stays vertically upright!
      knuckleRiserGroup.rotation.z = -stowedLowerAngle;
      lowerBoomGroup.add(knuckleRiserGroup);

      // Prominent green upright knuckle head behind the cab (visible above cab roof in photo & drawing!)
      const knuckleBody = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.56, 0.28),
          mats.cometGreen
      );
      knuckleBody.position.set(0, 0.04, 0);
      knuckleBody.castShadow = true;
      knuckleRiserGroup.add(knuckleBody);

      // Rounded top green hood of the knuckle (reaching exact 2.381m height when stowed)
      const knuckleCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.16, 0.28, 18).rotateX(Math.PI / 2),
          mats.cometGreen
      );
      knuckleCap.position.set(0, 0.26, 0);
      knuckleRiserGroup.add(knuckleCap);

      // 4. UPPER MAIN BOOM WITH "COMET" LOGO (Hlavní teleskopické rameno)
      // Boom mesh extends along local −X. Positive rot.z folds tip down toward the rear bed.
      // Transport photo: white COMET boom folds down from high knuckle to low rear basket.
      const stowedUpperAngle = 1.18; // ~68° down-rear — basket low over rear axle
      upperBoomGroup = new THREE.Group();
      upperBoomGroup.position.set(-0.04, 0.22, 0);
      upperBoomGroup.rotation.z = stowedUpperAngle;
      knuckleRiserGroup.add(upperBoomGroup);

      // Main outer boom box (extends along -X in its local space so rotation.z > 0 lifts it up!)
      const mainBoomLen = 1.92;
      const mainBoomMaterials = [
          mats.boomWhite,      // +X
          mats.boomWhite,      // -X
          mats.boomWhite,      // Top
          mats.boomWhite,      // Bottom
          mats.cometLogoSide,  // Right side (+Z) with COMET logo!
          mats.cometLogoSide   // Left side (-Z) with COMET logo!
      ];
      const mainBoomMesh = new THREE.Mesh(
          new THREE.BoxGeometry(mainBoomLen, 0.23, 0.22),
          mainBoomMaterials
      );
      mainBoomMesh.position.set(-mainBoomLen / 2 + 0.12, 0, 0);
      mainBoomMesh.castShadow = true;
      upperBoomGroup.add(mainBoomMesh);

      // Green Nose Collar at the end of the outer boom
      const boomCollar = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.25, 0.24),
          mats.cometGreen
      );
      boomCollar.position.set(-mainBoomLen + 0.14, 0, 0);
      upperBoomGroup.add(boomCollar);

      // Upper Boom Lift Hydraulic Cylinder (between knuckleRiser and upperBoomGroup)
      registerHydraulicLink(
          knuckleRiserGroup, new THREE.Vector3(-0.08, -0.22, 0),
          upperBoomGroup, new THREE.Vector3(-0.82, -0.13, 0),
          0.052, 0.034, 0.68, mats.cometGreen
      );

      // 5. TELESCOPIC BOOM SECTIONS (2-stage inner extension)
      teleBoom1Group = new THREE.Group();
      teleBoom1Group.position.set(-0.10, 0, 0);
      upperBoomGroup.add(teleBoom1Group);

      const tele1Len = 1.75;
      const tele1Mesh = new THREE.Mesh(
          new THREE.BoxGeometry(tele1Len, 0.175, 0.165),
          mats.boomWhite
      );
      tele1Mesh.position.set(-tele1Len / 2, 0, 0);
      tele1Mesh.castShadow = true;
      teleBoom1Group.add(tele1Mesh);

      teleBoom2Group = new THREE.Group();
      teleBoom2Group.position.set(-0.10, 0, 0);
      teleBoom1Group.add(teleBoom2Group);

      const tele2Len = 1.65;
      const tele2Mesh = new THREE.Mesh(
          new THREE.BoxGeometry(tele2Len, 0.135, 0.125),
          mats.cometGreen
      );
      tele2Mesh.position.set(-tele2Len / 2, 0, 0);
      tele2Mesh.castShadow = true;
      teleBoom2Group.add(tele2Mesh);

      // 6. VERTICAL BOOM TIP / JIB CARRIER & WORK BASKET (Auto-leveled to horizon!)
      // Transport photo: short drop bracket — basket sits low at rear, not high on a tall mast.
      jibCarrierGroup = new THREE.Group();
      jibCarrierGroup.position.set(-tele2Len + 0.35, 0, 0);
      teleBoom2Group.add(jibCarrierGroup);

      // Compact green/white drop from boom tip down to basket rail height
      const verticalMast = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.72, 0.16),
          mats.cometGreen
      );
      verticalMast.position.set(-0.04, -0.12, 0);
      verticalMast.castShadow = true;
      jibCarrierGroup.add(verticalMast);

      const mastShroud = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.58, 0.18),
          mats.boomWhite
      );
      mastShroud.position.set(0.05, -0.08, 0);
      mastShroud.rotation.z = -0.12;
      jibCarrierGroup.add(mastShroud);

      // Basket hangs below boom tip (floor ~ bed height when stowed)
      basketRotateGroup = new THREE.Group();
      basketRotateGroup.position.set(-0.18, -0.55, 0);
      jibCarrierGroup.add(basketRotateGroup);

      buildWorkBasket(basketRotateGroup);
  }

  function buildWorkBasket(parentGroup) {
      // Exact match to tubular aluminum basket in photo image_0d0474.png & top view image_0d0458.png:
      // Basket dimensions: Width (Z) = 1.16 m, Length (X) = 0.72 m, Height (Y) = 1.10 m
      const bLen = 0.70;
      const bWid = 1.14;
      const bHei = 1.10;
      const basketCenterX = -0.38;

      const basketGroup = new THREE.Group();
      basketGroup.position.set(basketCenterX, 0, 0);
      parentGroup.add(basketGroup);

      // 1. Basket Floor & Red/White Hazard Kickboard Base (with rounded corners)
      const floorPlate = new THREE.Mesh(
          new THREE.BoxGeometry(bLen, 0.04, bWid),
          mats.diamondPlate
      );
      floorPlate.position.y = 0.02;
      floorPlate.castShadow = true;
      basketGroup.add(floorPlate);

      // Red/White striped perimeter baseboard (very distinct in photo image_0d0474.png!)
      const kickboardFront = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, bWid), mats.hazardStripe);
      kickboardFront.position.set(bLen / 2, 0.10, 0);
      const kickboardBack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, bWid), mats.hazardStripe);
      kickboardBack.position.set(-bLen / 2, 0.10, 0);
      const kickboardLeft = new THREE.Mesh(new THREE.BoxGeometry(bLen, 0.16, 0.03), mats.hazardStripe);
      kickboardLeft.position.set(0, 0.10, bWid / 2);
      const kickboardRight = new THREE.Mesh(new THREE.BoxGeometry(bLen, 0.16, 0.03), mats.hazardStripe);
      kickboardRight.position.set(0, 0.10, -bWid / 2);
      basketGroup.add(kickboardFront, kickboardBack, kickboardLeft, kickboardRight);

      // 2. Tubular Aluminum Guard Rails (Mid rail at Y = 0.58m, Top rail at Y = 1.10m + 8 vertical posts)
      const tubeR = 0.018;
      [0.58, bHei].forEach(yRail => {
          // Left & Right rails
          [-bWid / 2, bWid / 2].forEach(zPos => {
              const railX = new THREE.Mesh(
                  new THREE.CylinderGeometry(tubeR, tubeR, bLen, 12).rotateZ(Math.PI / 2),
                  mats.aluminum
              );
              railX.position.set(0, yRail, zPos);
              railX.castShadow = true;
              basketGroup.add(railX);
          });
          // Front & Rear rails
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

      // Vertical Aluminum Posts
      const postCoords = [
          [-bLen / 2, -bWid / 2], [bLen / 2, -bWid / 2],
          [-bLen / 2, bWid / 2], [bLen / 2, bWid / 2],
          [-bLen / 2, 0], [bLen / 2, 0]
      ];
      postCoords.forEach(([px, pz]) => {
          const post = new THREE.Mesh(
              new THREE.CylinderGeometry(tubeR, tubeR, bHei, 12),
              mats.aluminum
          );
          post.position.set(px, bHei / 2, pz);
          post.castShadow = true;
          basketGroup.add(post);
      });

      // 3. Operator Upper Control Box (mounted on front rail with joystick & E-stop button)
      const ctrlBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.18, 0.32),
          mats.aluminum
      );
      ctrlBox.position.set(bLen / 2 + 0.08, 0.98, 0.24);
      ctrlBox.rotation.z = 0.35;
      basketGroup.add(ctrlBox);

      // Red E-stop button & two black joysticks
      const eStop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 12), mats.taillightRed);
      eStop.position.set(bLen / 2 + 0.06, 1.08, 0.15);
      const joy1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.07, 10), mats.blackTrim);
      joy1.position.set(bLen / 2 + 0.06, 1.10, 0.24);
      const joy2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.07, 10), mats.blackTrim);
      joy2.position.set(bLen / 2 + 0.06, 1.10, 0.32);
      basketGroup.add(eStop, joy1, joy2);

      // Second amber warning beacon under basket
      beaconLightMesh2 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 0.07, 14),
          mats.beaconAmber
      );
      beaconLightMesh2.position.set(-bLen / 2, -0.04, 0);
      basketGroup.add(beaconLightMesh2);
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
    const zSide = 1.85;
    addDimLine(
        new THREE.Vector3(DIMENSIONS.frontAxleX, 0.03, zSide),
        new THREE.Vector3(DIMENSIONS.rearAxleX, 0.03, zSide),
        new THREE.Vector3(DIMENSIONS.frontAxleX, 0.03, 1.0),
        new THREE.Vector3(DIMENSIONS.rearAxleX, 0.03, 1.0),
        '3450'
    );
    addDimLine(
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, zSide),
        new THREE.Vector3(DIMENSIONS.frontAxleX, 0.03, zSide),
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, 1.0),
        null,
        '586'
    );
    addDimLine(
        new THREE.Vector3(DIMENSIONS.rearAxleX, 0.03, zSide),
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, zSide),
        null,
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, 0.8),
        '1092'
    );
    addDimLine(
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, zSide + 0.48),
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, zSide + 0.48),
        new THREE.Vector3(DIMENSIONS.frontBumperX, 0.03, zSide),
        new THREE.Vector3(DIMENSIONS.rearEndX, 0.03, zSide),
        '5127'
    );
    addDimLine(
        new THREE.Vector3(-3.25, 0, 0),
        new THREE.Vector3(-3.25, DIMENSIONS.stowedHeight, 0),
        new THREE.Vector3(-2.60, 0, 0),
        new THREE.Vector3(0.25, DIMENSIONS.stowedHeight, 0),
        '2381'
    );
    addDimLine(
        new THREE.Vector3(2.75, 0.03, -DIMENSIONS.cabWidth / 2),
        new THREE.Vector3(2.75, 0.03, DIMENSIONS.cabWidth / 2),
        new THREE.Vector3(2.25, 0.03, -DIMENSIONS.cabWidth / 2),
        new THREE.Vector3(2.25, 0.03, DIMENSIONS.cabWidth / 2),
        '1974'
    );
    addDimLine(
        new THREE.Vector3(DIMENSIONS.frontOutriggerX, 0.03, -1.95),
        new THREE.Vector3(-1.727, 0.03, -1.95),
        new THREE.Vector3(DIMENSIONS.frontOutriggerX, 0.03, -1.494),
        new THREE.Vector3(-2.12, 0.03, -0.894),
        '2177'
    );
    addDimLine(
        new THREE.Vector3(-3.45, 0.03, -DIMENSIONS.rearOutriggerSpan / 2),
        new THREE.Vector3(-3.45, 0.03, DIMENSIONS.rearOutriggerSpan / 2),
        new THREE.Vector3(-2.12, 0.03, -DIMENSIONS.rearOutriggerSpan / 2),
        new THREE.Vector3(-2.12, 0.03, DIMENSIONS.rearOutriggerSpan / 2),
        '1788'
    );
    addDimLine(
        new THREE.Vector3(-3.95, 0.03, -DIMENSIONS.frontOutriggerMax / 2),
        new THREE.Vector3(-3.95, 0.03, DIMENSIONS.frontOutriggerMax / 2),
        new THREE.Vector3(DIMENSIONS.frontOutriggerX, 0.03, -DIMENSIONS.frontOutriggerMax / 2),
        new THREE.Vector3(DIMENSIONS.frontOutriggerX, 0.03, DIMENSIONS.frontOutriggerMax / 2),
        '2988'
    );
    dimensionGroup.visible = false;
  dimensionGroup.traverse((obj) => {
    obj.raycast = () => {};
  });
  }

  function setPoseTargets(pose) {
    state.target.frontBeamExt = (pose.frontBeam ?? pose.legs ?? 0) * 100;
    state.target.frontJackDown = (pose.frontJack ?? pose.legs ?? 0) * 100;
    state.target.rearJackDown = (pose.rearJack ?? pose.legs ?? 0) * 100;
    state.target.turretDeg = pose.turretDeg ?? 0;
    state.target.lowerBoom = (pose.lowerBoom ?? pose.lift ?? 0) * 100;
    state.target.upperBoom = (pose.upperBoom ?? pose.lift ?? 0) * 100;
    state.target.telescope = (pose.telescope ?? 0) * 100;
    state.target.basketRotDeg = pose.basketRotDeg ?? 0;
    state.target.steeringDeg = pose.steeringDeg ?? 0;
    state.target.doorsOpen = pose.doorsOpen ?? 0;
    state.showDimensions = !!pose.showDimensions;
    if (dimensionGroup) dimensionGroup.visible = state.showDimensions;
  }

  initMaterials();
  vehicleRoot = new THREE.Group();
  vehicleRoot.name = "goupil-cad";
  beaconPointLight = new THREE.PointLight(0xf59e0b, 1.2, 6);
  beaconPointLight.position.set(-1.0, 2.5, 0);
  vehicleRoot.add(beaconPointLight);
  // Root Vehicle Assembly
  // 4 Wheels (stay on ground Y = 0.325m while chassis lifts slightly on outriggers)
  const wheelTrackHalf = 0.775; // Outer tire width matches ~1.75m
  frontWheelPivotL = new THREE.Group();
  frontWheelPivotL.position.set(DIMENSIONS.frontAxleX, 0.325, wheelTrackHalf);
  frontWheelPivotL.add(createGoupilWheel());
  
  frontWheelPivotR = new THREE.Group();
  frontWheelPivotR.position.set(DIMENSIONS.frontAxleX, 0.325, -wheelTrackHalf);
  const fwR = createGoupilWheel();
  fwR.rotation.y = Math.PI;
  frontWheelPivotR.add(fwR);
  
  const rearWheelL = createGoupilWheel();
  rearWheelL.position.set(DIMENSIONS.rearAxleX, 0.325, wheelTrackHalf);
  const rearWheelR = createGoupilWheel();
  rearWheelR.position.set(DIMENSIONS.rearAxleX, 0.325, -wheelTrackHalf);
  rearWheelR.rotation.y = Math.PI;
  
  // Front & Rear Axle Tubes
  const fAxle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, wheelTrackHalf * 2, 16).rotateX(Math.PI / 2),
      mats.chassisBlack
  );
  fAxle.position.set(DIMENSIONS.frontAxleX, 0.325, 0);
  const rAxle = fAxle.clone();
  rAxle.position.set(DIMENSIONS.rearAxleX, 0.325, 0);
  
  vehicleRoot.add(frontWheelPivotL, frontWheelPivotR, rearWheelL, rearWheelR, fAxle, rAxle);
  
  // Suspended Chassis + Cab + Platform Group (lifts when hydraulic outriggers push against the ground!)
  chassisSuspendGroup = new THREE.Group();
  vehicleRoot.add(chassisSuspendGroup);
  
  buildGoupilG6Cab(chassisSuspendGroup);
  buildChassisAndOutriggers(chassisSuspendGroup);
  buildCometAerialPlatform(chassisSuspendGroup);
  buildCadDimensions();

  function updateKinematics(dt) {
      const lerpFactor = Math.min(1, dt * 6.5);

      for (const key in state.target) {
          state.current[key] += (state.target[key] - state.current[key]) * lerpFactor;
      }

      // 1. Steering & Doors
      const steerRad = THREE.MathUtils.degToRad(state.current.steeringDeg);
      frontWheelPivotL.rotation.y = steerRad;
      frontWheelPivotR.rotation.y = steerRad;

      // Hinge vpředu, dveře jdou dozadu (−X) → kladná rotace L / záporná R = ven z kabiny
      const doorRad = THREE.MathUtils.degToRad(state.current.doorsOpen * 62);
      doorPivotL.rotation.y = doorRad;
      doorPivotR.rotation.y = -doorRad;

      // 2. Outriggers (Front horizontal beam extension 1974 -> 2988 mm + Vertical jacks)
      const beamFrac = state.current.frontBeamExt / 100;
      // Stowed center-to-center = 1.840m (1974mm outer width), max center-to-center = 2.988m
      const frontZ = 0.920 + beamFrac * (1.494 - 0.920);
      outriggers.fl.slideGroup.position.z = frontZ;
      outriggers.fr.slideGroup.position.z = -frontZ;

      const fJackFrac = state.current.frontJackDown / 100;
      const rJackFrac = state.current.rearJackDown / 100;

      // When jackFrac > 0.65, pads touch ground and lift chassis slightly (up to 0.055m)
      const avgGrounded = Math.min(fJackFrac, rJackFrac);
      const chassisLift = Math.max(0, (avgGrounded - 0.65) / 0.35) * 0.055;
      chassisSuspendGroup.position.y = chassisLift;

      // Vertical piston travel so pad touches ground Y=0 and stays planted as chassis lifts
      const maxStroke = 0.18 + chassisLift;
      outriggers.fl.pistonGroup.position.y = -0.26 - fJackFrac * maxStroke;
      outriggers.fr.pistonGroup.position.y = -0.26 - fJackFrac * maxStroke;
      outriggers.rl.pistonGroup.position.y = -0.26 - rJackFrac * maxStroke;
      outriggers.rr.pistonGroup.position.y = -0.26 - rJackFrac * maxStroke;

      // Ground contact green glow rings
      outriggers.fl.contactRing.material.opacity = fJackFrac > 0.68 ? 0.75 : 0;
      outriggers.fr.contactRing.material.opacity = fJackFrac > 0.68 ? 0.75 : 0;
      outriggers.rl.contactRing.material.opacity = rJackFrac > 0.68 ? 0.75 : 0;
      outriggers.rr.contactRing.material.opacity = rJackFrac > 0.68 ? 0.75 : 0;

      // 3. Aerial Platform Kinematics
      // Turret rotation around Y
      turretGroup.rotation.y = THREE.MathUtils.degToRad(state.current.turretDeg);

      // Lower Pantograph: transport ≈ 1.22 rad (steep behind cab); deploy opens slightly higher
      const stowedLowerAngle = 1.22;
      const currentLowerAngle = stowedLowerAngle + (state.current.lowerBoom / 100) * 0.32;
      lowerBoomGroup.rotation.z = currentLowerAngle;
      lowerParallelLinkGroup.rotation.z = currentLowerAngle;

      // Parallelogram rule: intermediate knuckle riser stays vertically level (0 rad world Z)
      knuckleRiserGroup.rotation.z = -currentLowerAngle;

      // Upper Main Boom: transport folds DOWN to rear (+1.18); deploy RAISES tip toward sky (−0.55)
      const stowedUpperAngle = 1.18;
      const currentUpperAngle = stowedUpperAngle - (state.current.upperBoom / 100) * 1.73;
      upperBoomGroup.rotation.z = currentUpperAngle;

      // Telescopic boom extension (2 synchronized stages, up to 2.70m total extension)
      const teleFrac = state.current.telescope / 100;
      teleBoom1Group.position.x = -0.10 - teleFrac * 1.35;
      teleBoom2Group.position.x = -0.10 - teleFrac * 1.35;

      // Automatic Basket Leveling: keep jibCarrierGroup vertically upright (-currentUpperAngle)
      jibCarrierGroup.rotation.z = -currentUpperAngle;

      // Basket rotation around vertical Y axis
      basketRotateGroup.rotation.y = THREE.MathUtils.degToRad(state.current.basketRotDeg);

      // Update all hydraulic cylinder pistons
      vehicleRoot.updateMatrixWorld(true);
      updateAllHydraulicCylinders();

      // 4. Warning Beacons Flash
      if (state.beaconsActive && mats.beaconAmber) {
          const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14);
          mats.beaconAmber.emissiveIntensity = 0.4 + pulse * 2.2;
          if (beaconPointLight) beaconPointLight.intensity = pulse * 1.4;
      } else if (mats.beaconAmber) {
          mats.beaconAmber.emissiveIntensity = 0;
          if (beaconPointLight) beaconPointLight.intensity = 0;
      }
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
      frontBeam: () => outriggers.fl && outriggers.fl.slideGroup,
      frontJack: () => outriggers.fl && outriggers.fl.pistonGroup,
      rearJack: () => outriggers.rl && outriggers.rl.pistonGroup,
      turret: () => turretGroup,
      lowerBoom: () => lowerBoomGroup,
      upperBoom: () => upperBoomGroup,
      telescope: () => teleBoom2Group,
      basket: () => basketRotateGroup,
      steering: () => frontWheelPivotL,
      doorL: () => doorPivotL,
      doorR: () => doorPivotR,
    },
  };
}
