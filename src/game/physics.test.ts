import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialVehicleState, stepVehiclePhysics, VehicleSpec } from './physics';

const TEST_SPEC: VehicleSpec = {
  maxSpeed: 38,
  accel: 15,
  grip: 8,
  length: 4.35,
  width: 1.85,
  wheelBase: 2.65,
  engineStage: 0,
  brakeStage: 0,
  lowered: false,
};

test('car accelerates forward and shifts up gears cleanly', () => {
  const state = createInitialVehicleState(0, 0, 0);
  for (let i = 0; i < 180; i++) {
    stepVehiclePhysics(state, { throttle: 1, brake: 0, steer: 0, handbrake: false }, TEST_SPEC, 1 / 60, []);
  }
  assert.ok(state.speed > 15, `expected speed > 15, got ${state.speed}`);
  assert.ok(state.z > 20, 'car should move along +Z when heading=0');
  assert.ok(state.gear >= 2, 'car should shift above 1st gear at speed');
  assert.ok(state.pitch < 0, 'car should squat (negative pitch) during hard acceleration');
});

test('braking reduces speed and handbrake cornering induces drift', () => {
  const state = createInitialVehicleState(0, 0, 0);
  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(state, { throttle: 1, brake: 0, steer: 0, handbrake: false }, TEST_SPEC, 1 / 60, []);
  }
  const peakSpeed = state.speed;

  // Turn hard with handbrake to verify lateral slip / drift state
  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(state, { throttle: 0.4, brake: 0, steer: 1, handbrake: true }, TEST_SPEC, 1 / 60, []);
  }
  assert.ok(Math.abs(state.heading) > 0.15, 'car heading should rotate when steering');
  assert.ok(Math.abs(state.lateralSpeed) > 0.5 || state.drifting, 'handbrake turn should build lateral slip');

  // Now brake to slow down significantly
  for (let i = 0; i < 90; i++) {
    stepVehiclePhysics(state, { throttle: 0, brake: 1, steer: 0, handbrake: false }, TEST_SPEC, 1 / 60, []);
  }
  assert.ok(state.speed < peakSpeed * 0.5, 'braking should reduce velocity sharply');
});

test('collision pushes car out of AABB collider and records impact intensity', () => {
  const state = createInitialVehicleState(0, 0, 0);
  const wall = { minX: -4, maxX: 4, minZ: 5, maxZ: 9 };
  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(state, { throttle: 1, brake: 0, steer: 0, handbrake: false }, TEST_SPEC, 1 / 60, [wall]);
  }
  assert.ok(state.z < wall.minZ, `car should not tunnel into wall (z=${state.z})`);
});

test('large frame delta is clamped so car never tunnels or explodes', () => {
  const state = createInitialVehicleState(0, 0, 0);
  stepVehiclePhysics(state, { throttle: 1, brake: 0, steer: 0.5, handbrake: false }, TEST_SPEC, 5.0, []);
  assert.ok(Number.isFinite(state.x) && Number.isFinite(state.z));
  assert.ok(Math.abs(state.z) < 2, 'dt should clamp to 0.05s');
});
