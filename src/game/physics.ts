import { VehiclePhysicsState } from './types';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. +1 (right)
  handbrake: boolean;
}

export interface VehicleSpec {
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  grip: number; // lateral traction coeff
  length: number;
  width: number;
  wheelBase: number;
  engineStage: number;
  brakeStage: number;
  lowered: boolean;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export function createInitialVehicleState(x = 0, z = 18, heading = Math.PI): VehiclePhysicsState {
  return {
    x,
    y: 0,
    z,
    heading,
    vx: 0,
    vz: 0,
    speed: 0,
    lateralSpeed: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    pitchVel: 0,
    rollVel: 0,
    bounceY: 0,
    bounceVel: 0,
    wheelSpin: 0,
    rpm: 900,
    gear: 1,
    drifting: false,
    handbraking: false,
    grounded: true,
    impactIntensity: 0,
    throttleInput: 0,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Pure, deterministic physics step for the player's car.
 * Uses bicycle-like lateral slip/grip model, weight transfer pitch/roll spring suspension,
 * gear/RPM curve, and circle-vs-AABB collision response.
 */
export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  input: VehicleInput,
  spec: VehicleSpec,
  rawDt: number,
  colliders: BoxCollider[],
  worldRadius = 96,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt === 0) return;

  const engineMult = 1 + spec.engineStage * 0.14;
  const maxSpeed = spec.maxSpeed * (1 + spec.engineStage * 0.09);
  const maxReverse = 11.5;
  const accelForce = spec.accel * engineMult;
  const brakeForce = (22 + spec.brakeStage * 4.5);
  const handbrakeDecel = 14.5;

  const forwardX = Math.sin(state.heading);
  const forwardZ = Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);

  // Decompose world velocity into local forward & lateral components
  let vFwd = state.vx * forwardX + state.vz * forwardZ;
  let vLat = state.vx * rightX + state.vz * rightZ;

  // Steering angle smooth interpolation with speed-sensitive max angle (Ackermann feel)
  const speedRatio = clamp(Math.abs(vFwd) / 30, 0, 1);
  const maxSteer = 0.56 - speedRatio * 0.28; // tighter at low speed, stable at high speed
  const targetSteer = -input.steer * maxSteer;
  state.steerAngle += (targetSteer - state.steerAngle) * (1 - Math.exp(-10 * dt));

  state.throttleInput = input.throttle;
  state.handbraking = input.handbrake;

  // Engine drive / braking / reverse logic
  let longAccel = 0;
  if (input.throttle > 0.05) {
    if (vFwd < -0.8) {
      longAccel = brakeForce * input.throttle;
    } else {
      const speedFactor = clamp(1 - (vFwd / maxSpeed) * (vFwd / maxSpeed) * 0.85, 0.12, 1);
      longAccel = accelForce * input.throttle * speedFactor;
    }
  }

  if (input.brake > 0.05) {
    if (vFwd > 0.6) {
      longAccel -= brakeForce * input.brake;
    } else if (vFwd > -maxReverse) {
      longAccel -= accelForce * 0.65 * input.brake;
    }
  }

  if (input.handbrake) {
    if (Math.abs(vFwd) > 0.3) {
      longAccel -= Math.sign(vFwd) * handbrakeDecel;
    } else {
      vFwd = 0;
    }
  }

  // Aerodynamic drag + rolling resistance
  const aeroDrag = 0.0085 * vFwd * Math.abs(vFwd);
  const rollingRes = Math.sign(vFwd) * (Math.abs(vFwd) > 0.05 ? 1.15 : 0);
  vFwd += (longAccel - aeroDrag - rollingRes) * dt;
  if (Math.abs(input.throttle) < 0.05 && Math.abs(input.brake) < 0.05 && Math.abs(vFwd) < 0.18) {
    vFwd = 0;
  }
  vFwd = clamp(vFwd, -maxReverse, maxSpeed);

  // Turning angular rate from wheelbase geometry + gentle drift kick
  const effectiveGrip = input.handbrake
    ? spec.grip * 0.34
    : spec.grip * (1 + spec.brakeStage * 0.05);

  const driftBias = input.handbrake && Math.abs(vFwd) > 5 ? 1.48 : 1.0;
  if (Math.abs(vFwd) > 0.2) {
    const turnDir = vFwd >= 0 ? 1 : -1;
    const speedFactorTurn = clamp(Math.abs(vFwd) / 3.8, 0.22, 1);
    const omega =
      (Math.tan(state.steerAngle) / Math.max(1.8, spec.wheelBase)) *
      Math.abs(vFwd) *
      0.92 *
      speedFactorTurn *
      driftBias *
      turnDir;
    const clampedOmega = clamp(omega, -2.6, 2.6);
    state.heading += clampedOmega * dt;

    // Centrifugal lateral slip transfer when cornering hard
    vLat += clampedOmega * vFwd * (input.handbrake ? 0.56 : 0.24) * dt;
  }

  // Lateral tire friction pulls lateral velocity back to 0
  const latDecay = Math.exp(-effectiveGrip * dt);
  vLat *= latDecay;
  if (Math.abs(vLat) < 0.02) vLat = 0;

  // Drift detection
  state.drifting =
    Math.abs(vFwd) > 6.5 && (Math.abs(vLat) > 2.1 || (input.handbrake && Math.abs(state.steerAngle) > 0.12));

  // Recompute world velocity from new heading
  const nfx = Math.sin(state.heading);
  const nfz = Math.cos(state.heading);
  const nrx = Math.cos(state.heading);
  const nrz = -Math.sin(state.heading);

  state.vx = nfx * vFwd + nrx * vLat;
  state.vz = nfz * vFwd + nrz * vLat;
  state.speed = vFwd;
  state.lateralSpeed = vLat;

  // Integrate position
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Keep inside outdoor playable radius with soft natural pushback
  const distSq = state.x * state.x + state.z * state.z;
  const maxR = worldRadius;
  state.impactIntensity = Math.max(0, state.impactIntensity - dt * 3.5);
  if (distSq > maxR * maxR) {
    const dist = Math.sqrt(distSq);
    const nx = state.x / dist;
    const nz = state.z / dist;
    state.x = nx * maxR;
    state.z = nz * maxR;
    const vn = state.vx * nx + state.vz * nz;
    if (vn > 0) {
      state.impactIntensity = Math.max(state.impactIntensity, clamp(vn / 18, 0.15, 1));
      state.vx -= 1.35 * vn * nx;
      state.vz -= 1.35 * vn * nz;
      state.vx *= 0.65;
      state.vz *= 0.65;
      state.speed = state.vx * nfx + state.vz * nfz;
    }
  }

  // Circle vs AABB collision response against buildings & fences
  const radius = Math.max(1.15, spec.width * 0.56);
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const closestX = clamp(state.x, c.minX, c.maxX);
    const closestZ = clamp(state.z, c.minZ, c.maxZ);
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < radius * radius) {
      let nx = 0;
      let nz = 0;
      let pen = 0;
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        nx = dx / d;
        nz = dz / d;
        pen = radius - d;
      } else {
        // Inside AABB fallback: push out via nearest edge
        const toLeft = state.x - c.minX;
        const toRight = c.maxX - state.x;
        const toTop = state.z - c.minZ;
        const toBottom = c.maxZ - state.z;
        const m = Math.min(toLeft, toRight, toTop, toBottom);
        if (m === toLeft) { nx = -1; pen = toLeft + radius; }
        else if (m === toRight) { nx = 1; pen = toRight + radius; }
        else if (m === toTop) { nz = -1; pen = toTop + radius; }
        else { nz = 1; pen = toBottom + radius; }
      }
      state.x += nx * pen;
      state.z += nz * pen;

      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        const impact = clamp(Math.abs(vn) / 16, 0, 1);
        if (impact > 0.14) {
          state.impactIntensity = Math.max(state.impactIntensity, impact);
          state.bounceVel += impact * 1.4;
        }
        state.vx -= 1.32 * vn * nx;
        state.vz -= 1.32 * vn * nz;
        state.vx *= 0.72;
        state.vz *= 0.72;
        state.speed = state.vx * nfx + state.vz * nfz;
      }
    }
  }

  // Wheel rotation
  state.wheelSpin += (state.speed / 0.34) * dt;

  // Suspension pitch (squat under accel, dive under brake) & body roll (cornering weight transfer)
  const targetPitch = clamp(-longAccel * 0.0038, -0.085, 0.075);
  const targetRoll = clamp(-state.lateralSpeed * 0.016 - state.steerAngle * state.speed * 0.005, -0.11, 0.11);

  const stiffness = spec.lowered ? 120 : 75;
  const damping = spec.lowered ? 13 : 9.5;
  state.pitchVel += ((targetPitch - state.pitch) * stiffness - state.pitchVel * damping) * dt;
  state.pitch += state.pitchVel * dt;
  state.rollVel += ((targetRoll - state.roll) * stiffness - state.rollVel * damping) * dt;
  state.roll += state.rollVel * dt;

  // Subtle vertical road bounce (feels alive, reacts to speed humps/bumps)
  const roadRipple =
    Math.abs(state.speed) > 1.5
      ? Math.sin(state.x * 0.45 + state.z * 0.35) * 0.018 * clamp(Math.abs(state.speed) / 18, 0, 1)
      : 0;
  state.bounceVel += ((roadRipple - state.bounceY) * 140 - state.bounceVel * 14) * dt;
  state.bounceY = clamp(state.bounceY + state.bounceVel * dt, -0.09, 0.14);

  // Automatic 6-speed gearbox & RPM curve
  const speedKmh = Math.abs(state.speed) * 3.6;
  if (state.speed < -0.5) {
    state.gear = -1;
    state.rpm = clamp(1200 + speedKmh * 130, 1000, 6200);
  } else {
    const shiftSpeeds = [0, 34, 62, 92, 126, 160, 240];
    let g = 1;
    for (let i = 1; i <= 6; i++) {
      if (speedKmh > shiftSpeeds[i]) g = Math.min(6, i + 1);
    }
    state.gear = g;
    const prevS = shiftSpeeds[g - 1];
    const nextS = shiftSpeeds[g];
    const band = clamp((speedKmh - prevS) / Math.max(10, nextS - prevS), 0, 1);
    const targetRpm = 1100 + band * 5400 + (input.throttle > 0.2 ? 450 : 0);
    state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-8 * dt));
    if (speedKmh < 1 && input.throttle < 0.05) {
      state.rpm += (880 - state.rpm) * (1 - Math.exp(-5 * dt));
    }
  }
}
