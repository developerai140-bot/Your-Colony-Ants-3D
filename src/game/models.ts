import * as THREE from 'three';
import { CAR_MODELS } from './catalog';
import { ProceduralTextures } from './textures';
import { CarBodyType, CarListing, CarTuning } from './types';
import { groundHeightAt, WORLD_ZONES } from './world';

export interface CarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheelPivots: THREE.Group[]; // [FL, FR, RL, RR] (front ones steer on Y)
  wheelSpinMeshes: THREE.Object3D[]; // spin on X
  paintMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  spoilerGroup: THREE.Group;
  damageOverlays: THREE.Mesh[];
  saleBeacon?: THREE.Group;
  applyTuning: (tuning: CarTuning) => void;
  applyDamageState: (bodySeverity: number, engineSeverity: number) => void;
  dispose: () => void;
}

const WHEEL_RADIUS = 0.34;

export function buildCarModel(
  car: Pick<CarListing, 'modelId' | 'bodyType' | 'tuning' | 'damages'>,
  shadowTex: THREE.CanvasTexture,
  isOnSale = false,
): CarRig {
  const spec = CAR_MODELS.find((m) => m.modelId === car.modelId) ?? CAR_MODELS[0];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bodyW = spec.width;
  const bodyL = spec.length;
  const halfW = bodyW * 0.5;
  const halfL = bodyL * 0.5;
  const wbHalf = spec.wheelBase * 0.5;

  const groundClear = car.bodyType === 'suv' ? 0.42 : car.bodyType === 'supercar' ? 0.24 : 0.3;

  // Materials with clear roughness/metalness contrast
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(car.tuning.color),
    roughness: car.tuning.finish === 'matte' ? 0.68 : car.tuning.finish === 'metallic' ? 0.22 : 0.16,
    metalness: car.tuning.finish === 'matte' ? 0.18 : car.tuning.finish === 'metallic' ? 0.72 : 0.42,
    clearcoat: car.tuning.finish === 'matte' ? 0.05 : 1.0,
    clearcoatRoughness: 0.1,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f26,
    roughness: 0.72,
    metalness: 0.2,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde6,
    roughness: 0.18,
    metalness: 0.92,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: car.tuning.tint ? 0x0f151d : 0x2d4356,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: car.tuning.tint ? 0.88 : 0.68,
    clearcoat: 1.0,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe9a8,
    emissiveIntensity: 1.15,
    roughness: 0.15,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x17191d,
    roughness: 0.9,
    metalness: 0.05,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.24,
    metalness: 0.88,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.32,
    metalness: 0.6,
  });

  const disposables: { dispose: () => void }[] = [
    paintMat, trimMat, chromeMat, glassMat, headLightMat, brakeLightMat, tireMat, rimMat, caliperMat,
  ];

  // Primary silhouette: sculpted lower beltline hull (hood + fenders + doors + trunk)
  const totalBodyH = spec.height - groundClear;
  const beltH = car.bodyType === 'suv' ? totalBodyH * 0.56 : car.bodyType === 'supercar' ? totalBodyH * 0.54 : totalBodyH * 0.55;
  const profile = createLowerBeltProfile(car.bodyType, bodyL, beltH);
  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: bodyW * 0.9,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  };
  const hullGeo = new THREE.ExtrudeGeometry(profile, extrudeSettings);
  hullGeo.center();
  // Rotate so shape +X (front nose) points along +Z in Three.js world space
  hullGeo.rotateY(-Math.PI / 2);
  disposables.push(hullGeo);

  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  hullMesh.position.set(0, groundClear + beltH * 0.52, 0);
  bodyPivot.add(hullMesh);

  // Dark rocker skirts / lower splitter accent
  const skirtGeo = new THREE.BoxGeometry(bodyW * 1.01, 0.13, bodyL * 0.96);
  disposables.push(skirtGeo);
  const skirt = new THREE.Mesh(skirtGeo, trimMat);
  skirt.position.set(0, groundClear + 0.06, 0);
  skirt.castShadow = true;
  bodyPivot.add(skirt);

  // Secondary upper greenhouse: sleek dark glass cabin + painted roof cap + A/C pillars
  const cabLen =
    car.bodyType === 'suv'
      ? bodyL * 0.62
      : car.bodyType === 'hatchback'
        ? bodyL * 0.56
        : car.bodyType === 'supercar'
          ? bodyL * 0.42
          : bodyL * 0.48;
  const cabH = car.bodyType === 'supercar' ? 0.34 : car.bodyType === 'suv' ? 0.54 : 0.44;
  const cabZ =
    car.bodyType === 'suv'
      ? -bodyL * 0.08
      : car.bodyType === 'hatchback'
        ? -bodyL * 0.12
        : -bodyL * 0.06;
  const cabBaseY = groundClear + beltH * 0.96;

  // Glossy dark greenhouse block (clearly visible from front, side, and rear!)
  const glassCabMat = new THREE.MeshPhysicalMaterial({
    color: car.tuning.tint ? 0x090d14 : 0x1e2e3d,
    roughness: 0.08,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  disposables.push(glassCabMat);

  const glassGeo = new THREE.BoxGeometry(bodyW * 0.84, cabH, cabLen * 0.94);
  disposables.push(glassGeo);
  const glassMesh = new THREE.Mesh(glassGeo, glassCabMat);
  glassMesh.position.set(0, cabBaseY + cabH * 0.48, cabZ);
  glassMesh.castShadow = true;
  bodyPivot.add(glassMesh);

  // Sloped front windshield glass pane
  const windGeo = new THREE.BoxGeometry(bodyW * 0.82, cabH * 1.15, 0.06);
  disposables.push(windGeo);
  const windshield = new THREE.Mesh(windGeo, glassCabMat);
  windshield.position.set(0, cabBaseY + cabH * 0.46, cabZ + cabLen * 0.5);
  windshield.rotation.x = -0.46;
  bodyPivot.add(windshield);

  // Sloped rear window pane (clearly readable from chase camera!)
  const rearWin = new THREE.Mesh(windGeo, glassCabMat);
  rearWin.position.set(0, cabBaseY + cabH * 0.46, cabZ - cabLen * 0.5);
  rearWin.rotation.x = car.bodyType === 'hatchback' || car.bodyType === 'suv' ? 0.18 : 0.48;
  bodyPivot.add(rearWin);

  // Painted roof panel capping the greenhouse
  const roofGeo = new THREE.BoxGeometry(bodyW * 0.83, 0.075, cabLen * 0.78);
  disposables.push(roofGeo);
  const roofCap = new THREE.Mesh(roofGeo, paintMat);
  roofCap.position.set(0, cabBaseY + cabH + 0.01, cabZ - (car.bodyType === 'supercar' ? 0.08 : 0.02));
  roofCap.castShadow = true;
  bodyPivot.add(roofCap);

  // Subtle side B-pillars for realism
  const bPillarGeo = new THREE.BoxGeometry(bodyW * 0.855, cabH * 0.94, 0.08);
  disposables.push(bPillarGeo);
  const bPillar = new THREE.Mesh(bPillarGeo, trimMat);
  bPillar.position.set(0, cabBaseY + cabH * 0.48, cabZ + 0.02);
  bodyPivot.add(bPillar);

  const hullH = totalBodyH;

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.1, 0.12);
  disposables.push(mirrorGeo);
  const mLeft = new THREE.Mesh(mirrorGeo, paintMat);
  mLeft.position.set(halfW + 0.02, groundClear + beltH * 0.98, cabZ + cabLen * 0.38);
  const mRight = mLeft.clone();
  mRight.position.x = -mLeft.position.x;
  bodyPivot.add(mLeft, mRight);

  // Front grille & bumper intake
  const grilleGeo = new THREE.BoxGeometry(bodyW * 0.52, 0.18, 0.08);
  disposables.push(grilleGeo);
  const grille = new THREE.Mesh(grilleGeo, trimMat);
  grille.position.set(0, groundClear + 0.24, halfL + 0.03);
  bodyPivot.add(grille);

  const grilleBarGeo = new THREE.BoxGeometry(bodyW * 0.48, 0.025, 0.09);
  disposables.push(grilleBarGeo);
  const grilleBar = new THREE.Mesh(grilleBarGeo, chromeMat);
  grilleBar.position.set(0, groundClear + 0.27, halfL + 0.035);
  bodyPivot.add(grilleBar);

  // Headlights (front = +Z)
  const hlGeo = new THREE.BoxGeometry(bodyW * 0.22, 0.11, 0.09);
  disposables.push(hlGeo);
  const hlL = new THREE.Mesh(hlGeo, headLightMat);
  hlL.position.set(halfW * 0.66, groundClear + 0.32, halfL + 0.03);
  const hlR = hlL.clone();
  hlR.position.x = -hlL.position.x;
  bodyPivot.add(hlL, hlR);

  // Taillights (rear = -Z)
  const tlGeo = new THREE.BoxGeometry(bodyW * 0.28, 0.1, 0.08);
  disposables.push(tlGeo);
  const tlL = new THREE.Mesh(tlGeo, brakeLightMat);
  tlL.position.set(halfW * 0.6, groundClear + 0.36, -halfL - 0.03);
  const tlR = tlL.clone();
  tlR.position.x = -tlL.position.x;
  bodyPivot.add(tlL, tlR);

  // Twin chrome exhaust tips
  const exGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12);
  exGeo.rotateX(Math.PI / 2);
  disposables.push(exGeo);
  const exL = new THREE.Mesh(exGeo, chromeMat);
  exL.position.set(0.32, groundClear + 0.08, -halfL - 0.05);
  const exR = exL.clone();
  exR.position.x = -0.32;
  bodyPivot.add(exL, exR);

  // Optional rear tuning spoiler sitting cleanly on the rear decklid
  const spoilerGroup = new THREE.Group();
  const wingGeo = new THREE.BoxGeometry(bodyW * 0.94, 0.05, 0.24);
  const strutGeo = new THREE.BoxGeometry(0.055, 0.2, 0.14);
  disposables.push(wingGeo, strutGeo);
  const deckY = groundClear + beltH * 0.95;
  const wing = new THREE.Mesh(wingGeo, trimMat);
  wing.position.set(0, deckY + 0.22, -halfL + 0.26);
  wing.castShadow = true;
  const sL = new THREE.Mesh(strutGeo, trimMat);
  sL.position.set(bodyW * 0.28, deckY + 0.12, -halfL + 0.26);
  const sR = sL.clone();
  sR.position.x = -sL.position.x;
  spoilerGroup.add(wing, sL, sR);
  spoilerGroup.visible = car.tuning.spoiler;
  bodyPivot.add(spoilerGroup);

  // Damage visual scuffs/patches (visible when body/engine severity is high)
  const damageOverlays: THREE.Mesh[] = [];
  const rustMat = new THREE.MeshStandardMaterial({
    color: 0x5c361f,
    roughness: 0.94,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(rustMat);
  const dentGeo = new THREE.BoxGeometry(0.55, 0.16, 0.45);
  disposables.push(dentGeo);
  const dent1 = new THREE.Mesh(dentGeo, rustMat);
  dent1.position.set(halfW * 0.72, groundClear + 0.26, halfL * 0.42);
  dent1.visible = false;
  const dent2 = new THREE.Mesh(dentGeo, rustMat);
  dent2.position.set(-halfW * 0.7, groundClear + 0.28, -halfL * 0.35);
  dent2.visible = false;
  bodyPivot.add(dent1, dent2);
  damageOverlays.push(dent1, dent2);

  // License plates front & back
  const plateGeo = new THREE.BoxGeometry(0.52, 0.12, 0.03);
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  disposables.push(plateGeo, plateMat);
  const pF = new THREE.Mesh(plateGeo, plateMat);
  pF.position.set(0, groundClear + 0.14, halfL + 0.05);
  const pR = pF.clone();
  pR.position.z = -halfL - 0.05;
  bodyPivot.add(pF, pR);

  // 4 detailed composite wheels (tire + rim + spokes + brake caliper)
  const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.26, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(WHEEL_RADIUS * 0.66, WHEEL_RADIUS * 0.66, 0.275, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.285, WHEEL_RADIUS * 1.15, 0.055);
  const calGeo = new THREE.BoxGeometry(0.14, 0.14, 0.16);
  disposables.push(wheelGeo, rimGeo, spokeGeo, calGeo);

  const wheelCoords: [number, number][] = [
    [halfW - 0.06, wbHalf],
    [-halfW + 0.06, wbHalf],
    [halfW - 0.06, -wbHalf],
    [-halfW + 0.06, -wbHalf],
  ];

  const wheelPivots: THREE.Group[] = [];
  const wheelSpinMeshes: THREE.Object3D[] = [];

  for (let i = 0; i < 4; i++) {
    const [wx, wz] = wheelCoords[i];
    const pivot = new THREE.Group();
    pivot.position.set(wx, WHEEL_RADIUS, wz);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const spoke1 = new THREE.Mesh(spokeGeo, rimMat);
    const spoke2 = new THREE.Mesh(spokeGeo, rimMat);
    spoke2.rotation.x = Math.PI / 3;
    const spoke3 = new THREE.Mesh(spokeGeo, rimMat);
    spoke3.rotation.x = -Math.PI / 3;
    spinGroup.add(tire, rim, spoke1, spoke2, spoke3);

    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.set(0, 0.05, i < 2 ? -0.14 : 0.14);

    pivot.add(spinGroup, caliper);
    root.add(pivot);
    wheelPivots.push(pivot);
    wheelSpinMeshes.push(spinGroup);
  }

  // Contact shadow disc grounded just above floor
  const shadowGeo = new THREE.PlaneGeometry(bodyW * 1.48, bodyL * 1.24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  disposables.push(shadowGeo, shadowMat);
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Floating sale marker beacon for cars parked in the Auto Market
  let saleBeacon: THREE.Group | undefined;
  if (isOnSale) {
    saleBeacon = new THREE.Group();
    const diamondGeo = new THREE.OctahedronGeometry(0.28, 0);
    const diamondMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    disposables.push(diamondGeo, diamondMat);
    const d = new THREE.Mesh(diamondGeo, diamondMat);
    d.position.y = spec.height + 1.05;
    saleBeacon.add(d);
    root.add(saleBeacon);
  }

  const applyTuning = (tuning: CarTuning) => {
    paintMat.color.set(tuning.color);
    paintMat.roughness =
      tuning.finish === 'matte'
        ? 0.72
        : tuning.finish === 'metallic'
          ? 0.2 + (100 - tuning.cleanliness) * 0.003
          : 0.15 + (100 - tuning.cleanliness) * 0.0035;
    paintMat.metalness = tuning.finish === 'matte' ? 0.16 : tuning.finish === 'metallic' ? 0.75 : 0.42;
    paintMat.clearcoat = tuning.finish === 'matte' ? 0.05 : Math.max(0.25, tuning.cleanliness / 100);
    paintMat.needsUpdate = true;

    glassMat.color.set(tuning.tint ? 0x0b1017 : 0x2d4356);
    glassMat.opacity = tuning.tint ? 0.9 : 0.65;
    glassCabMat.color.set(tuning.tint ? 0x070a0f : 0x29445b);
    glassCabMat.metalness = tuning.tint ? 0.55 : 0.35;

    spoilerGroup.visible = tuning.spoiler;
    bodyPivot.position.y = tuning.lowered ? -0.09 : 0;

    if (tuning.rimStyle === 'gold') {
      rimMat.color.set(0xeab308);
      rimMat.roughness = 0.22;
      rimMat.metalness = 0.92;
    } else if (tuning.rimStyle === 'dark') {
      rimMat.color.set(0x27272a);
      rimMat.roughness = 0.32;
      rimMat.metalness = 0.8;
    } else if (tuning.rimStyle === 'sport') {
      rimMat.color.set(0xe2e8f0);
      rimMat.roughness = 0.16;
      rimMat.metalness = 0.95;
    } else {
      rimMat.color.set(0xcbd5e1);
      rimMat.roughness = 0.3;
      rimMat.metalness = 0.82;
    }
  };

  const applyDamageState = (bodySeverity: number, _engineSeverity: number) => {
    damageOverlays[0].visible = bodySeverity > 0.22;
    damageOverlays[1].visible = bodySeverity > 0.45;
  };

  applyTuning(car.tuning);
  const bodyDmg = car.damages.find((d) => d.id === 'body')?.severity ?? 0;
  const engDmg = car.damages.find((d) => d.id === 'engine')?.severity ?? 0;
  applyDamageState(bodyDmg, engDmg);

  return {
    root,
    bodyPivot,
    wheelPivots,
    wheelSpinMeshes,
    paintMat,
    glassMat,
    rimMat,
    brakeLightMat,
    spoilerGroup,
    damageOverlays,
    saleBeacon,
    applyTuning,
    applyDamageState,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function createLowerBeltProfile(type: CarBodyType, length: number, beltHeight: number): THREE.Shape {
  const s = new THREE.Shape();
  const hl = length * 0.5;
  if (type === 'supercar') {
    s.moveTo(-hl, 0);
    s.lineTo(hl, 0);
    s.lineTo(hl, beltHeight * 0.52);
    s.lineTo(hl * 0.55, beltHeight * 0.88);
    s.lineTo(-hl * 0.85, beltHeight);
    s.lineTo(-hl, beltHeight * 0.78);
    s.closePath();
  } else if (type === 'suv') {
    s.moveTo(-hl, 0);
    s.lineTo(hl, 0);
    s.lineTo(hl, beltHeight * 0.86);
    s.lineTo(hl * 0.45, beltHeight);
    s.lineTo(-hl, beltHeight);
    s.closePath();
  } else {
    s.moveTo(-hl, 0);
    s.lineTo(hl, 0);
    s.lineTo(hl, beltHeight * 0.78);
    s.lineTo(hl * 0.45, beltHeight * 0.96);
    s.lineTo(-hl * 0.92, beltHeight);
    s.lineTo(-hl, beltHeight * 0.86);
    s.closePath();
  }
  return s;
}

export interface BuiltWorld {
  group: THREE.Group;
  zoneRings: THREE.Mesh[];
  dispose: () => void;
}

/**
 * Builds the sunlit open-world town with roads, landmarks, buildings, InstancedMesh trees, and rolling horizon hills.
 */
export function buildWorldEnvironment(textures: ProceduralTextures): BuiltWorld {
  const group = new THREE.Group();
  const zoneRings: THREE.Mesh[] = [];
  const disposables: { dispose: () => void }[] = [];

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // 1. Extended rolling outdoor terrain (260x260m so there is never an abrupt edge void)
  const terrainGeo = track(new THREE.PlaneGeometry(280, 280, 44, 44));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.grassMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // 2. Asphalt road network (+0.03 above terrain to guarantee zero Z-fighting)
  const asphaltMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.025,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );

  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.concreteMap,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  const dashMat = track(new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.7 }));
  const yellowLineMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 }));

  const addRoad = (w: number, l: number, x: number, z: number, y = 0.04) => {
    const g = track(new THREE.BoxGeometry(w, 0.06, l));
    const m = new THREE.Mesh(g, asphaltMat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    group.add(m);
  };

  // Central Avenue (North-South, spawn at x=0, z=24 facing -Z toward HQ!)
  addRoad(13, 108, 0, -4);
  // East-West Cross Street linking Garage (-18) & Auto Market (+20)
  addRoad(86, 12, 0, 2);
  // North Cross Street linking Electronics (-22), HQ (0), & Real Estate (+24)
  addRoad(86, 11, 0, -34);
  // Outer south turnaround boulevard / drift pad
  addRoad(86, 12, 0, 38);
  // West & East connector loops
  addRoad(11, 80, -38, 2);
  addRoad(11, 80, 38, 2);

  // Dashed lane markings on Central Avenue
  const dashGeo = track(new THREE.BoxGeometry(0.28, 0.02, 2.8));
  for (let z = -48; z <= 32; z += 6) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.position.set(0, 0.08, z);
    group.add(d);
  }
  const hDashGeo = track(new THREE.BoxGeometry(2.8, 0.02, 0.28));
  for (let x = -30; x <= 30; x += 6) {
    if (Math.abs(x) < 7) continue;
    const d1 = new THREE.Mesh(hDashGeo, dashMat);
    d1.position.set(x, 0.08, 2);
    const d2 = new THREE.Mesh(hDashGeo, dashMat);
    d2.position.set(x, 0.08, -34);
    group.add(d1, d2);
  }

  // Concrete plazas / aprons at key landmarks (+0.05 Y)
  const addPad = (w: number, l: number, x: number, z: number) => {
    const g = track(new THREE.BoxGeometry(w, 0.08, l));
    const m = new THREE.Mesh(g, concreteMat);
    m.position.set(x, 0.045, z);
    m.receiveShadow = true;
    group.add(m);
  };
  addPad(26, 20, -24, 2); // Garage apron
  addPad(28, 26, 21, -4); // Auto Market lot
  addPad(18, 18, -26, -30); // Electronics plaza
  addPad(26, 20, 0, -56); // HQ plaza

  // 3. GARAGE & TUNING BUILDING (Composite multi-part structure with open front bay!)
  const garageGroup = new THREE.Group();
  const darkMetal = track(new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.55, metalness: 0.55 }));
  const brickMat = track(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85, metalness: 0.05 }));
  const amberMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.25 }));

  const gBack = new THREE.Mesh(track(new THREE.BoxGeometry(9, 6.4, 16)), brickMat);
  gBack.position.set(-31.5, 3.2, 2);
  gBack.castShadow = true;
  gBack.receiveShadow = true;
  const gNorth = new THREE.Mesh(track(new THREE.BoxGeometry(16, 6.4, 2.2)), brickMat);
  gNorth.position.set(-28, 3.2, -6.6);
  gNorth.castShadow = true;
  const gSouth = new THREE.Mesh(track(new THREE.BoxGeometry(16, 6.4, 2.2)), brickMat);
  gSouth.position.set(-28, 3.2, 10.6);
  gSouth.castShadow = true;
  const gRoof = new THREE.Mesh(track(new THREE.BoxGeometry(17.5, 0.9, 20.5)), darkMetal);
  gRoof.position.set(-28, 6.85, 2);
  gRoof.castShadow = true;
  const gAwning = new THREE.Mesh(track(new THREE.BoxGeometry(4.5, 0.5, 19.6)), amberMat);
  gAwning.position.set(-18.8, 5.4, 2);
  gAwning.castShadow = true;
  // Garage illuminated floor circle (turntable)
  const turntable = new THREE.Mesh(
    track(new THREE.CylinderGeometry(3.8, 4.0, 0.12, 28)),
    darkMetal,
  );
  turntable.position.set(-24, 0.06, 2);
  turntable.receiveShadow = true;
  const turntableRing = new THREE.Mesh(
    track(new THREE.RingGeometry(3.65, 3.9, 28)),
    yellowLineMat,
  );
  turntableRing.rotation.x = -Math.PI / 2;
  turntableRing.position.set(-24, 0.13, 2);

  // Garage roof sign facing east (+X)
  const gSignMat = track(new THREE.MeshBasicMaterial({ map: textures.signGarage }));
  const gSign = new THREE.Mesh(track(new THREE.PlaneGeometry(11, 3.4)), gSignMat);
  gSign.position.set(-19.1, 8.6, 2);
  gSign.rotation.y = Math.PI / 2;

  garageGroup.add(gBack, gNorth, gSouth, gRoof, gAwning, turntable, turntableRing, gSign);
  group.add(garageGroup);

  // 4. AUTO MARKET (Open canopy + painted parking stalls + booth)
  const marketBooth = new THREE.Mesh(
    track(new THREE.BoxGeometry(7.2, 4.2, 11.2)),
    track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 })),
  );
  marketBooth.position.set(34.5, 2.1, -4);
  marketBooth.castShadow = true;
  const mBand = new THREE.Mesh(
    track(new THREE.BoxGeometry(7.5, 0.7, 11.5)),
    track(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 })),
  );
  mBand.position.set(34.5, 4.0, -4);
  const mSignMat = track(new THREE.MeshBasicMaterial({ map: textures.signMarket }));
  const mSign = new THREE.Mesh(track(new THREE.PlaneGeometry(11, 3.2)), mSignMat);
  mSign.position.set(30.6, 6.2, -4);
  mSign.rotation.y = -Math.PI / 2;

  // Overhead canopy poles spanning the stalls
  const poleGeo = track(new THREE.CylinderGeometry(0.18, 0.2, 4.8, 10));
  for (const [px, pz] of [
    [11, -15],
    [29, -15],
    [11, 6],
    [29, 6],
  ]) {
    const pole = new THREE.Mesh(poleGeo, darkMetal);
    pole.position.set(px, 2.4, pz);
    pole.castShadow = true;
    group.add(pole);
  }
  const archBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(19, 0.45, 0.6)),
    track(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })),
  );
  archBeam.position.set(20, 4.9, 6);
  const archBeam2 = archBeam.clone();
  archBeam2.position.z = -15;
  group.add(marketBooth, mBand, mSign, archBeam, archBeam2);

  // Painted parking stall borders
  const stallMat = track(new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.7 }));
  for (const sx of [14.5, 20.5, 26.5]) {
    for (const sz of [-12, 3]) {
      const l1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.02, 4.8)), stallMat);
      l1.position.set(sx - 1.9, 0.1, sz);
      const l2 = l1.clone();
      l2.position.x = sx + 1.9;
      group.add(l1, l2);
    }
  }

  // 5. ELECTRONICS & PC PARTS STORE (Modern blue glass storefront)
  const eBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(10, 6.2, 16)),
    track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.3 })),
  );
  eBody.position.set(-33, 3.1, -30);
  eBody.castShadow = true;
  const eGlass = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.3, 3.4, 12.5)),
    track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.15 })),
  );
  eGlass.position.set(-27.9, 2.2, -30);
  const eSignMat = track(new THREE.MeshBasicMaterial({ map: textures.signGadget }));
  const eSign = new THREE.Mesh(track(new THREE.PlaneGeometry(11, 3.2)), eSignMat);
  eSign.position.set(-27.8, 7.6, -30);
  eSign.rotation.y = Math.PI / 2;
  group.add(eBody, eGlass, eSign);

  // 6. REAL ESTATE DISTRICT (3 distinct composite houses with pitched roofs!)
  const addHouse = (x: number, z: number, w: number, h: number, d: number, wallColor: number, roofColor: number) => {
    const hg = new THREE.Group();
    const walls = new THREE.Mesh(
      track(new THREE.BoxGeometry(w, h, d)),
      track(new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 })),
    );
    walls.position.y = h * 0.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    const roofGeo = track(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.8, 4));
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(
      roofGeo,
      track(new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.78 })),
    );
    roof.position.y = h + 1.9;
    roof.castShadow = true;

    const winMat = track(new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.18, metalness: 0.5 }));
    const win1 = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 1.5, 0.2)), winMat);
    win1.position.set(-w * 0.22, h * 0.58, d * 0.5 + 0.05);
    const win2 = win1.clone();
    win2.position.x = w * 0.22;
    const door = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.3, 2.2, 0.2)),
      track(new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 })),
    );
    door.position.set(0, 1.1, d * 0.5 + 0.05);
    hg.add(walls, roof, win1, win2, door);
    hg.position.set(x, 0, z);
    group.add(hg);
  };
  addHouse(40, -40, 11.5, 6.2, 11, 0xf3e8d2, 0x9a3412);
  addHouse(23.5, -49, 10.5, 7.6, 9.5, 0xe2e8f0, 0x334155);
  addHouse(44, -24, 11.5, 5.2, 9.5, 0xfde68a, 0x4b5563);

  const reSignMat = track(new THREE.MeshBasicMaterial({ map: textures.signEstate }));
  const reSign = new THREE.Mesh(track(new THREE.PlaneGeometry(9.6, 2.9)), reSignMat);
  reSign.position.set(24, 5.2, -31);
  const rePost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.18, 4.5, 8)), darkMetal);
  rePost.position.set(24, 2.25, -31.1);
  group.add(reSign, rePost);

  // 7. BUSINESS HQ TOWER (Tall central landmark visible straight ahead on spawn!)
  const hqGroup = new THREE.Group();
  const hqBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(18, 22, 13)),
    track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 })),
  );
  hqBase.position.set(0, 11, -67.5);
  hqBase.castShadow = true;
  const hqTop = new THREE.Mesh(
    track(new THREE.BoxGeometry(12, 9, 9.5)),
    track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.72 })),
  );
  hqTop.position.set(0, 26.5, -67.5);
  hqTop.castShadow = true;
  const hqAccent = new THREE.Mesh(
    track(new THREE.BoxGeometry(18.6, 0.85, 13.6)),
    track(new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 0.5 })),
  );
  hqAccent.position.set(0, 22.1, -67.5);
  // Glass window bands on HQ facade
  const hqWinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.12,
      metalness: 0.85,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.22,
    }),
  );
  for (let row = 0; row < 4; row++) {
    const band = new THREE.Mesh(track(new THREE.BoxGeometry(15.6, 2.1, 0.2)), hqWinMat);
    band.position.set(0, 5.2 + row * 4.2, -60.9);
    hqGroup.add(band);
  }
  const hqSignMat = track(new THREE.MeshBasicMaterial({ map: textures.signHq }));
  const hqSign = new THREE.Mesh(track(new THREE.PlaneGeometry(14, 4.1)), hqSignMat);
  hqSign.position.set(0, 26.5, -62.6);
  const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.35, 8, 8)), chromeOrMetal(track));
  spire.position.set(0, 35, -67.5);
  hqGroup.add(hqBase, hqTop, hqAccent, hqSign, spire);
  group.add(hqGroup);

  // Small Wash/Detailing booth south-west for richness
  const washBuilding = new THREE.Mesh(
    track(new THREE.BoxGeometry(12, 4.4, 10)),
    track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 })),
  );
  washBuilding.position.set(-40, 2.2, 29);
  washBuilding.castShadow = true;
  const washStripe = new THREE.Mesh(
    track(new THREE.BoxGeometry(12.3, 0.8, 10.3)),
    track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 })),
  );
  washStripe.position.set(-40, 3.9, 29);
  group.add(washBuilding, washStripe);

  // 8. Interactive Zone Ground Rings (subtle glowing rings players can drive right into)
  for (const zone of WORLD_ZONES) {
    const ringGeo = track(new THREE.RingGeometry(zone.radius * 0.44, zone.radius * 0.49, 40));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(zone.color),
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(zone.x, 0.14, zone.z);
    ring.userData.baseRadius = zone.radius;
    group.add(ring);
    zoneRings.push(ring);
  }

  // 9. InstancedMesh Pine & Deciduous Trees framing roads & perimeter hills (low draw calls!)
  const treeCoords: { x: number; z: number; scale: number; tint: number }[] = [];
  let seed = 4201;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 110; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = i < 75 ? 64 + rand() * 52 : 14 + rand() * 48;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Skip roads, town pads, and spawn corridor
    if (dist < 64) {
      if (Math.abs(x) < 11 && z > -76 && z < 48) continue;
      if (Math.abs(z - 2) < 14 && Math.abs(x) < 42) continue;
      if (Math.abs(z + 34) < 12 && Math.abs(x) < 44) continue;
      if (Math.abs(z - 38) < 12 && Math.abs(x) < 44) continue;
      if (x > 8 && x < 42 && z > -20 && z < 12) continue; // Auto market
      if (x < -12 && x > -40 && z > -12 && z < 14) continue; // Garage
      if (x < -20 && x > -42 && z > -42 && z < -18) continue; // Electronics
      if (x > 16 && x < 54 && z > -58 && z < -16) continue; // Real estate
      if (Math.abs(x) < 16 && z < -48 && z > -78) continue; // HQ
      if (x < -30 && x > -48 && z > 20 && z < 38) continue; // Wash
    }
    treeCoords.push({
      x,
      z,
      scale: 0.85 + rand() * 0.45,
      tint: rand(),
    });
  }

  const trunkGeo = track(new THREE.CylinderGeometry(0.24, 0.36, 2.6, 7));
  trunkGeo.translate(0, 1.3, 0);
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 }));
  const canopyGeo = track(new THREE.ConeGeometry(2.1, 5.2, 7));
  canopyGeo.translate(0, 4.4, 0);
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  treeCoords.forEach((t, idx) => {
    const gy = groundHeightAt(t.x, t.z);
    dummy.position.set(t.x, gy, t.z);
    dummy.rotation.set(0, t.tint * Math.PI * 2, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    canopies.setMatrixAt(idx, dummy.matrix);
    c.setHSL(0.26 + (t.tint - 0.5) * 0.06, 0.36 + t.tint * 0.14, 0.25 + t.tint * 0.1);
    canopies.setColorAt(idx, c);
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  // 10. InstancedMesh Street Lamps along Central Avenue
  const lampPos: [number, number][] = [];
  for (let z = -44; z <= 32; z += 19) {
    lampPos.push([-7.6, z], [7.6, z]);
  }
  const lPoleGeo = track(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 6));
  lPoleGeo.translate(0, 3.1, 0);
  const lHeadGeo = track(new THREE.BoxGeometry(0.65, 0.22, 0.45));
  lHeadGeo.translate(0, 6.25, 0);
  const lHeadMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.6 }),
  );
  const lampPoles = new THREE.InstancedMesh(lPoleGeo, darkMetal, lampPos.length);
  const lampHeads = new THREE.InstancedMesh(lHeadGeo, lHeadMat, lampPos.length);
  lampPos.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 0, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(i, dummy.matrix);
    lampHeads.setMatrixAt(i, dummy.matrix);
  });
  lampPoles.computeBoundingSphere();
  lampHeads.computeBoundingSphere();
  group.add(lampPoles, lampHeads);

  return {
    group,
    zoneRings,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function chromeOrMetal(track: <T extends { dispose: () => void }>(obj: T) => T) {
  return track(new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.9 }));
}
