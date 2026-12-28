import { BoxCollider } from './physics';
import { WorldZone } from './types';

export const WORLD_RADIUS = 96;

/**
 * Software WebGL detector based strictly on GPU renderer string (never UA).
 */
export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/**
 * Interactive world zones linked by the asphalt avenue & loop road.
 * Spawn is at (0, 24) facing heading=Math.PI (-Z) toward the Garage, Market & HQ Tower skyline!
 */
export const WORLD_ZONES: WorldZone[] = [
  {
    id: 'garage',
    name: 'Гараж и Тюнинг',
    shortLabel: 'ГАРАЖ',
    x: -14.8,
    z: 2,
    radius: 8.5,
    color: '#f59e0b',
    keyHint: 'E',
  },
  {
    id: 'car_market',
    name: 'Авторынок',
    shortLabel: 'АВТОРЫНОК',
    x: 20,
    z: -4,
    radius: 14.5,
    color: '#22c55e',
    keyHint: 'E',
  },
  {
    id: 'electronics',
    name: 'Техника и Комплектующие',
    shortLabel: 'ГАДЖЕТЫ',
    x: -22,
    z: -30,
    radius: 10,
    color: '#38bdf8',
    keyHint: 'E',
  },
  {
    id: 'real_estate',
    name: 'Район Недвижимости',
    shortLabel: 'ДОМА',
    x: 24,
    z: -36,
    radius: 12,
    color: '#a78bfa',
    keyHint: 'E',
  },
  {
    id: 'hq',
    name: 'Офис и Бизнес-центр',
    shortLabel: 'БИЗНЕС',
    x: 0,
    z: -54,
    radius: 11,
    color: '#fb7185',
    keyHint: 'E',
  },
];

export interface MarketStallPos {
  x: number;
  z: number;
  heading: number;
}

// 6 physical parking stalls inside the Auto Market for live 3D cars on sale
export const MARKET_STALLS: MarketStallPos[] = [
  { x: 14.5, z: -12, heading: -Math.PI * 0.25 },
  { x: 20.5, z: -12, heading: -Math.PI * 0.25 },
  { x: 26.5, z: -12, heading: -Math.PI * 0.25 },
  { x: 14.5, z: 3, heading: Math.PI * 0.75 },
  { x: 20.5, z: 3, heading: Math.PI * 0.75 },
  { x: 26.5, z: 3, heading: Math.PI * 0.75 },
];

// Garage showroom turntable coordinates (used when inspecting/tuning owned car inside garage)
export const GARAGE_TURNTABLE_POS = { x: -24, z: 2, y: 0.08 };

// AABB colliders for solid buildings (roads and parking pads stay wide open!)
export const WORLD_COLLIDERS: BoxCollider[] = [
  // Garage building (left/west side behind its open front apron at x=-18, z=2)
  { minX: -36, maxX: -27, minZ: -6, maxZ: 10, label: 'garage_back' },
  { minX: -36, maxX: -20, minZ: -8, maxZ: -5.5, label: 'garage_north_wall' },
  { minX: -36, maxX: -20, minZ: 9.5, maxZ: 12, label: 'garage_south_wall' },
  // Car Market office booth (north-east edge)
  { minX: 30.5, maxX: 38.5, minZ: -10, maxZ: 2, label: 'market_office' },
  // Electronics / Gadget hub building
  { minX: -38, maxX: -28, minZ: -38, maxZ: -22, label: 'electronics_shop' },
  // Real Estate houses (east-north district)
  { minX: 34, maxX: 46, minZ: -46, maxZ: -34, label: 'house_1' },
  { minX: 18, maxX: 29, minZ: -54, maxZ: -44, label: 'house_2' },
  { minX: 38, maxX: 50, minZ: -29, maxZ: -19, label: 'house_3' },
  // Business HQ Tower (central landmark straight ahead on spawn!)
  { minX: -9, maxX: 9, minZ: -74, maxZ: -61, label: 'hq_tower' },
  // Gas/wash station west-south
  { minX: -46, maxX: -34, minZ: 24, maxZ: 34, label: 'wash_building' },
];

export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist < 68) return 0;
  // Gentle rolling perimeter hills outside town
  const t = Math.min(1, (dist - 68) / 48);
  const smooth = t * t * (3 - 2 * t);
  const hills =
    Math.sin(x * 0.045) * 4.5 +
    Math.cos(z * 0.04) * 4.0 +
    Math.sin((x + z) * 0.025) * 5.0 +
    5.5;
  return Math.max(0, hills * smooth);
}
