import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export interface ProceduralTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  signGarage: THREE.CanvasTexture;
  signMarket: THREE.CanvasTexture;
  signGadget: THREE.CanvasTexture;
  signEstate: THREE.CanvasTexture;
  signHq: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(tex: THREE.CanvasTexture, srgb: boolean, anisotropy: number, rx = 1, ry = 1) {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createSignTexture(title: string, subtitle: string, bg: string, accent: string, anisotropy: number) {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  // Subtle metallic frame border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  // Diagonal hazard stripe accent on left
  ctx.fillStyle = accent;
  ctx.fillRect(14, 14, 22, 132);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px Montserrat, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 270, 64, 420);

  ctx.fillStyle = accent;
  ctx.font = 'bold 24px Inter, Arial, sans-serif';
  ctx.fillText(subtitle, 270, 118, 410);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // Asphalt tile
  const [aCanvas, aCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#383d45';
  aCtx.fillRect(0, 0, 256, 256);
  const [aBumpCanvas, aBumpCtx] = makeCanvas(256, 256);
  aBumpCtx.fillStyle = '#808080';
  aBumpCtx.fillRect(0, 0, 256, 256);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const shade = 44 + Math.floor(rand() * 34);
    aCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    aCtx.fillRect(x, y, 2, 2);
    const b = 90 + Math.floor(rand() * 90);
    aBumpCtx.fillStyle = `rgb(${b},${b},${b})`;
    aBumpCtx.fillRect(x, y, 2, 2);
  }
  const asphaltMap = finalizeTexture(new THREE.CanvasTexture(aCanvas), true, aniso, 16, 16);
  const asphaltBump = finalizeTexture(new THREE.CanvasTexture(aBumpCanvas), false, aniso, 16, 16);

  // Grass / sunlit earth tile
  const [gCanvas, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#637d4e';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 82 + Math.floor(rand() * 30);
    const g = 108 + Math.floor(rand() * 36);
    const b = 62 + Math.floor(rand() * 22);
    gCtx.fillStyle = `rgb(${r},${g},${b})`;
    gCtx.fillRect(x, y, 3, 3);
  }
  const grassMap = finalizeTexture(new THREE.CanvasTexture(gCanvas), true, aniso, 22, 22);

  // Concrete / garage bay floor
  const [cCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#8d9299';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle = 'rgba(40,44,50,0.28)';
  cCtx.lineWidth = 4;
  cCtx.strokeRect(2, 2, 124, 124);
  cCtx.strokeRect(130, 2, 124, 124);
  cCtx.strokeRect(2, 130, 124, 124);
  cCtx.strokeRect(130, 130, 124, 124);
  for (let i = 0; i < 1600; i++) {
    const v = 128 + Math.floor(rand() * 36);
    cCtx.fillStyle = `rgba(${v},${v},${v},0.4)`;
    cCtx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  const concreteMap = finalizeTexture(new THREE.CanvasTexture(cCanvas), true, aniso, 6, 6);

  // Soft radial contact shadow disc
  const [sCanvas, sCtx] = makeCanvas(128, 128);
  const grad = sCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10,12,16,0.72)');
  grad.addColorStop(0.55, 'rgba(10,12,16,0.34)');
  grad.addColorStop(1, 'rgba(10,12,16,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(sCanvas);
  shadowDisc.colorSpace = THREE.SRGBColorSpace;
  shadowDisc.needsUpdate = true;

  const signGarage = createSignTexture('ГАРАЖ', 'РЕМОНТ · ТЮНИНГ', '#181c22', '#f59e0b', aniso);
  const signMarket = createSignTexture('АВТОРЫНОК', 'ОСМОТР · ТОРГ', '#172024', '#22c55e', aniso);
  const signGadget = createSignTexture('ТЕХНИКА', 'ГАДЖЕТЫ · ПК', '#16202e', '#38bdf8', aniso);
  const signEstate = createSignTexture('НЕДВИЖИМОСТЬ', 'ПОКУПКА · АРЕНДА', '#201a2e', '#a78bfa', aniso);
  const signHq = createSignTexture('ПЕРЕКУП ХОЛДИНГ', 'ШТАТ · БИЗНЕС', '#27171c', '#fb7185', aniso);

  return {
    asphaltMap,
    asphaltBump,
    grassMap,
    concreteMap,
    shadowDisc,
    signGarage,
    signMarket,
    signGadget,
    signEstate,
    signHq,
    dispose() {
      asphaltMap.dispose();
      asphaltBump.dispose();
      grassMap.dispose();
      concreteMap.dispose();
      shadowDisc.dispose();
      signGarage.dispose();
      signMarket.dispose();
      signGadget.dispose();
      signEstate.dispose();
      signHq.dispose();
    },
  };
}
