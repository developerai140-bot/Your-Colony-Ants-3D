import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { CAR_MODELS } from './catalog';
import { buildCarModel, buildWorldEnvironment, BuiltWorld, CarRig } from './models';
import { createInitialVehicleState, stepVehiclePhysics, VehicleInput } from './physics';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  CarListing,
  GameScreenState,
  GraphicsQuality,
  HudSnapshot,
  VehiclePhysicsState,
  ZoneId,
} from './types';
import {
  detectSoftwareGl,
  GARAGE_TURNTABLE_POS,
  groundHeightAt,
  MARKET_STALLS,
  WORLD_COLLIDERS,
  WORLD_RADIUS,
  WORLD_ZONES,
} from './world';

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onInteractZone: (zoneId: ZoneId, nearbyCarId: string | null) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onDayTick: () => void;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: number;
}

const PARTICLE_COUNT = 64;
const DAY_DURATION_SEC = 75; // 1 game day every ~75s of active play

// Reusable scratch objects (zero allocations inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _col = new THREE.Color();

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private textures: ProceduralTextures;
  private world: BuiltWorld;
  private sound = new SoundEngine();

  private playerRig: CarRig;
  private activeCarData: CarListing;
  private marketRigs: { id: string; rig: CarRig }[] = [];
  private vehicleState: VehiclePhysicsState;

  private particlesMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  private keysHeld = new Set<string>();
  private touchInput: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

  private screenState: GameScreenState = 'title';
  private garageMode = false;
  private garageOrbitAngle = 0.65;
  private garageDragging = false;
  private garageLastPointerX = 0;
  private modalOpen = false;
  private cameraPreset: 'chase' | 'far' | 'hood' = 'chase';
  private quality: GraphicsQuality = 'auto';
  public readonly isSoftwareGl: boolean;

  private frameId = 0;
  private lastTime = 0;
  private hudTimer = 0;
  private elapsedSec = 0;
  private dayTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private trauma = 0;
  private disposed = false;
  private exhaustTimer = 0;

  private camPos = new THREE.Vector3(10, 6, 36);
  private camLook = new THREE.Vector3(0, 1.2, 16);

  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, initialCar: CarListing, marketCars: CarListing[], callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.activeCarData = initialCar;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Scene with warm late-afternoon golden sky & matching horizon fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce2f5);
    this.scene.fog = new THREE.Fog(0xd8e8f5, 58, 165);

    this.camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.3,
      260,
    );

    // Studio PBR reflections via RoomEnvironment on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm sunlight key light + cool sky/ground HemisphereLight fill
    const hemi = new THREE.HemisphereLight(0xbde0ff, 0x6b604f, 0.95);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.15);
    this.sunLight.position.set(42, 62, 28);
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 160;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Procedural textures & environment
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildWorldEnvironment(this.textures);
    this.scene.add(this.world.group);

    // Player car spawned on open Central Avenue facing HQ Tower & Garage/Market intersection!
    this.vehicleState = createInitialVehicleState(0, 24, Math.PI);
    this.playerRig = buildCarModel(initialCar, this.textures.shadowDisc, false);
    this.playerRig.root.position.set(this.vehicleState.x, 0, this.vehicleState.z);
    this.playerRig.root.rotation.y = this.vehicleState.heading;
    this.scene.add(this.playerRig.root);

    // Market cars parked on stalls
    this.syncMarketCars(marketCars);

    // Pooled InstancedMesh particles (smoke / sparks / exhaust)
    const pGeo = new THREE.SphereGeometry(0.28, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
    this.particlesMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.particlesMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        color: 0xffffff,
      });
      _mat4.makeTranslation(0, -50, 0);
      this.particlesMesh.setMatrixAt(i, _mat4);
      this.particlesMesh.setColorAt(i, _col.setHex(0xffffff));
    }
    this.particlesMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particlesMesh);

    this.applyGraphicsQuality('auto');
    this.handleResize();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  public getSound(): SoundEngine {
    return this.sound;
  }

  public setMuted(muted: boolean) {
    this.sound.setMuted(muted);
  }

  public setScreenState(state: GameScreenState) {
    const prev = this.screenState;
    this.screenState = state;
    if (state === 'playing' && prev === 'title') {
      // Smoothly place chase camera behind car on start
      this.sound.unlock();
      this.keysHeld.clear();
      this.resetCameraBehindCar();
    }
    if (state !== 'playing') {
      this.sound.updateVehicle(900, 0, false, false);
    }
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open) {
      this.keysHeld.clear();
      this.touchInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    }
  }

  public setGarageMode(enabled: boolean) {
    this.garageMode = enabled;
    if (enabled) {
      this.keysHeld.clear();
      this.garageOrbitAngle = 0.42;
      const cx = GARAGE_TURNTABLE_POS.x;
      const cz = GARAGE_TURNTABLE_POS.z;
      this.playerRig.root.position.set(cx, GARAGE_TURNTABLE_POS.y, cz);
      this.playerRig.root.rotation.y = Math.PI * 0.25;
      this.playerRig.bodyPivot.rotation.set(0, 0, 0);
      this.playerRig.bodyPivot.position.y = this.activeCarData.tuning.lowered ? -0.09 : 0;
      this.playerRig.wheelPivots[0].rotation.y = 0.22;
      this.playerRig.wheelPivots[1].rotation.y = 0.22;
      // Snap camera straight onto the open east front of the garage turntable so it never pans across the road
      const r = 6.6;
      this.camPos.set(cx + Math.cos(this.garageOrbitAngle) * r, 2.2, cz + Math.sin(this.garageOrbitAngle) * r);
      this.camLook.set(cx, 0.85, cz);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else {
      // Restore car cleanly on garage driveway facing east toward Central Avenue
      this.vehicleState.x = -15.5;
      this.vehicleState.z = 2;
      this.vehicleState.heading = Math.PI / 2;
      this.vehicleState.vx = 0;
      this.vehicleState.vz = 0;
      this.vehicleState.speed = 0;
      this.vehicleState.lateralSpeed = 0;
      this.resetCameraBehindCar();
    }
  }

  public setCameraPreset(preset: 'chase' | 'far' | 'hood') {
    this.cameraPreset = preset;
  }

  public cycleCameraPreset(): 'chase' | 'far' | 'hood' {
    const order: ('chase' | 'far' | 'hood')[] = ['chase', 'far', 'hood'];
    this.cameraPreset = order[(order.indexOf(this.cameraPreset) + 1) % order.length];
    return this.cameraPreset;
  }

  public applyGraphicsQuality(q: GraphicsQuality) {
    this.quality = q;
    const eff = q === 'auto' ? (this.isSoftwareGl ? 'low' : 'high') : q;
    if (eff === 'low') {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.0));
      this.renderer.shadowMap.enabled = false;
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.near = 46;
        this.scene.fog.far = 135;
      }
      this.camera.far = 175;
    } else if (eff === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.near = 56;
        this.scene.fog.far = 158;
      }
      this.camera.far = 220;
    } else {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2.0));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.near = 62;
        this.scene.fog.far = 185;
      }
      this.camera.far = 260;
    }
    this.camera.updateProjectionMatrix();
    this.handleResize();
  }

  public setTouchInput(input: Partial<VehicleInput>) {
    this.touchInput = { ...this.touchInput, ...input };
  }

  public resetToSpawn() {
    this.vehicleState.x = 0;
    this.vehicleState.z = 24;
    this.vehicleState.heading = Math.PI;
    this.vehicleState.vx = 0;
    this.vehicleState.vz = 0;
    this.vehicleState.speed = 0;
    this.vehicleState.lateralSpeed = 0;
    this.vehicleState.steerAngle = 0;
    this.vehicleState.pitch = 0;
    this.vehicleState.roll = 0;
    this.resetCameraBehindCar();
  }

  public teleportToZone(zoneId: ZoneId) {
    const z = WORLD_ZONES.find((wz) => wz.id === zoneId);
    if (!z) return;
    this.vehicleState.vx = 0;
    this.vehicleState.vz = 0;
    this.vehicleState.speed = 0;
    this.vehicleState.lateralSpeed = 0;
    if (zoneId === 'garage') {
      this.vehicleState.x = -15.5;
      this.vehicleState.z = 2;
      this.vehicleState.heading = Math.PI / 2;
    } else if (zoneId === 'car_market') {
      this.vehicleState.x = 12;
      this.vehicleState.z = -3;
      this.vehicleState.heading = Math.PI / 2;
    } else if (zoneId === 'electronics') {
      this.vehicleState.x = -18;
      this.vehicleState.z = -30;
      this.vehicleState.heading = -Math.PI / 2;
    } else if (zoneId === 'real_estate') {
      this.vehicleState.x = 18;
      this.vehicleState.z = -34;
      this.vehicleState.heading = Math.PI / 2;
    } else if (zoneId === 'hq') {
      this.vehicleState.x = 0;
      this.vehicleState.z = -48;
      this.vehicleState.heading = Math.PI;
    }
    this.resetCameraBehindCar();
  }

  public syncActiveCar(car: CarListing) {
    const modelChanged = car.modelId !== this.activeCarData.modelId;
    this.activeCarData = car;
    if (modelChanged) {
      const pos = this.playerRig.root.position.clone();
      const rotY = this.playerRig.root.rotation.y;
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = buildCarModel(car, this.textures.shadowDisc, false);
      this.playerRig.root.position.copy(pos);
      this.playerRig.root.rotation.y = rotY;
      this.scene.add(this.playerRig.root);
    } else {
      this.playerRig.applyTuning(car.tuning);
      const b = car.damages.find((d) => d.id === 'body')?.severity ?? 0;
      const e = car.damages.find((d) => d.id === 'engine')?.severity ?? 0;
      this.playerRig.applyDamageState(b, e);
    }
  }

  public syncMarketCars(marketCars: CarListing[]) {
    for (const m of this.marketRigs) {
      this.scene.remove(m.rig.root);
      m.rig.dispose();
    }
    this.marketRigs = [];

    marketCars.slice(0, MARKET_STALLS.length).forEach((car, idx) => {
      const stall = MARKET_STALLS[idx];
      const rig = buildCarModel(car, this.textures.shadowDisc, true);
      rig.root.position.set(stall.x, 0.08, stall.z);
      rig.root.rotation.y = stall.heading;
      this.scene.add(rig.root);
      this.marketRigs.push({ id: car.id, rig });
    });
  }

  private resetCameraBehindCar() {
    const fx = Math.sin(this.vehicleState.heading);
    const fz = Math.cos(this.vehicleState.heading);
    this.camPos.set(this.vehicleState.x - fx * 9.5, 4.1, this.vehicleState.z - fz * 9.5);
    this.camLook.set(this.vehicleState.x + fx * 6, 1.4, this.vehicleState.z + fz * 6);
  }

  private handleResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (this.screenState === 'playing' && !this.modalOpen) e.preventDefault();
    }
    if (!this.keysHeld.has(code)) {
      // Edge-triggered one-shots
      if (code === 'Escape' || code === 'KeyP') {
        if (!this.modalOpen && (this.screenState === 'playing' || this.screenState === 'paused')) {
          this.callbacks.onTogglePause();
        }
      } else if (code === 'KeyM') {
        this.callbacks.onToggleMute();
      } else if (code === 'KeyC' && this.screenState === 'playing' && !this.modalOpen) {
        this.cycleCameraPreset();
      } else if (code === 'KeyE' && this.screenState === 'playing' && !this.modalOpen && !this.garageMode) {
        const { zone, carId } = this.findNearestZoneAndCar();
        if (zone) this.callbacks.onInteractZone(zone.id, carId);
      }
    }
    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onWindowBlur = () => {
    this.keysHeld.clear();
    this.touchInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    this.garageDragging = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.touchInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.garageMode) {
      this.garageDragging = true;
      this.garageLastPointerX = e.clientX;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.garageMode && this.garageDragging) {
      const dx = e.clientX - this.garageLastPointerX;
      this.garageLastPointerX = e.clientX;
      this.garageOrbitAngle -= dx * 0.008;
    }
  };

  private onPointerUp = () => {
    this.garageDragging = false;
  };

  private spawnParticle(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: number) {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.life = life;
    p.maxLife = life;
    p.color = color;
  }

  private findNearestZoneAndCar(): { zone: (typeof WORLD_ZONES)[number] | null; carId: string | null } {
    let bestZone = null;
    let bestDist = Infinity;
    for (const z of WORLD_ZONES) {
      const d = Math.hypot(this.vehicleState.x - z.x, this.vehicleState.z - z.z);
      if (d <= z.radius && d < bestDist) {
        bestDist = d;
        bestZone = z;
      }
    }
    let carId: string | null = null;
    if (bestZone?.id === 'car_market') {
      let bestCarDist = 7.5;
      MARKET_STALLS.forEach((st, idx) => {
        const m = this.marketRigs[idx];
        if (!m) return;
        const d = Math.hypot(this.vehicleState.x - st.x, this.vehicleState.z - st.z);
        if (d < bestCarDist) {
          bestCarDist = d;
          carId = m.id;
        }
      });
    }
    return { zone: bestZone, carId };
  }

  private getCurrentInput(): VehicleInput {
    if (this.screenState !== 'playing' || this.modalOpen || this.garageMode) {
      return { throttle: 0, brake: 0, steer: 0, handbrake: false };
    }
    let throttle = this.touchInput.throttle;
    let brake = this.touchInput.brake;
    let steer = this.touchInput.steer;
    let handbrake = this.touchInput.handbrake;

    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) throttle = Math.max(throttle, 1);
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) brake = Math.max(brake, 1);
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) steer -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) steer += 1;
    if (this.keysHeld.has('Space')) handbrake = true;

    return {
      throttle: Math.min(1, throttle),
      brake: Math.min(1, brake),
      steer: Math.max(-1, Math.min(1, steer)),
      handbrake,
    };
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 85);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedSec += dt;

    // FPS tracking
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Rotate market sale beacons gently
    for (let i = 0; i < this.marketRigs.length; i++) {
      const b = this.marketRigs[i].rig.saleBeacon;
      if (b) {
        b.rotation.y += dt * 1.9;
        b.position.y = Math.sin(this.elapsedSec * 2.5 + i) * 0.14;
      }
    }

    // Active play updates
    const input = this.getCurrentInput();
    const modelSpec = CAR_MODELS.find((m) => m.modelId === this.activeCarData.modelId) ?? CAR_MODELS[0];

    if (this.screenState === 'playing' && !this.garageMode) {
      // Advance day cycle only during open play
      if (!this.modalOpen) {
        this.dayTimer += dt;
        if (this.dayTimer >= DAY_DURATION_SEC) {
          this.dayTimer -= DAY_DURATION_SEC;
          this.callbacks.onDayTick();
        }
      }

      stepVehiclePhysics(
        this.vehicleState,
        input,
        {
          maxSpeed: modelSpec.maxSpeed,
          accel: modelSpec.accel,
          grip: modelSpec.grip,
          length: modelSpec.length,
          width: modelSpec.width,
          wheelBase: modelSpec.wheelBase,
          engineStage: this.activeCarData.tuning.engineStage,
          brakeStage: this.activeCarData.tuning.brakeStage,
          lowered: this.activeCarData.tuning.lowered,
        },
        dt,
        WORLD_COLLIDERS,
        WORLD_RADIUS,
      );

      // Update player car 3D rig
      const gy = groundHeightAt(this.vehicleState.x, this.vehicleState.z);
      this.playerRig.root.position.set(this.vehicleState.x, gy + 0.04, this.vehicleState.z);
      this.playerRig.root.rotation.y = this.vehicleState.heading;
      this.playerRig.bodyPivot.rotation.set(this.vehicleState.pitch, 0, this.vehicleState.roll);
      this.playerRig.bodyPivot.position.y =
        (this.activeCarData.tuning.lowered ? -0.09 : 0) + this.vehicleState.bounceY;

      // Wheel steering & rolling spin
      this.playerRig.wheelPivots[0].rotation.y = this.vehicleState.steerAngle;
      this.playerRig.wheelPivots[1].rotation.y = this.vehicleState.steerAngle;
      for (let i = 0; i < 4; i++) {
        this.playerRig.wheelSpinMeshes[i].rotation.x = this.vehicleState.wheelSpin;
      }

      // Dynamic brake light brightness
      this.playerRig.brakeLightMat.emissiveIntensity =
        input.brake > 0.1 || input.handbrake ? 2.4 : 0.55;

      // Impact audio & camera shake
      if (this.vehicleState.impactIntensity > 0.22) {
        this.trauma = Math.min(1, this.trauma + this.vehicleState.impactIntensity * 0.65);
        this.sound.playImpact(this.vehicleState.impactIntensity);
        this.vehicleState.impactIntensity = 0.05;
      }

      // Exhaust & drift smoke particles
      this.exhaustTimer += dt;
      const engDmg = this.activeCarData.damages.find((d) => d.id === 'engine')?.severity ?? 0;
      const fx = Math.sin(this.vehicleState.heading);
      const fz = Math.cos(this.vehicleState.heading);
      const rx = Math.cos(this.vehicleState.heading);
      const rz = -Math.sin(this.vehicleState.heading);

      if (this.vehicleState.drifting && this.exhaustTimer > 0.04) {
        this.exhaustTimer = 0;
        const backX = this.vehicleState.x - fx * 1.45;
        const backZ = this.vehicleState.z - fz * 1.45;
        this.spawnParticle(backX + rx * 0.85, 0.2, backZ + rz * 0.85, (Math.random() - 0.5) * 1.2, 0.7, (Math.random() - 0.5) * 1.2, 1.35, 0.65, 0xe5e7eb);
        this.spawnParticle(backX - rx * 0.85, 0.2, backZ - rz * 0.85, (Math.random() - 0.5) * 1.2, 0.7, (Math.random() - 0.5) * 1.2, 1.35, 0.65, 0xe5e7eb);
      } else if (engDmg > 0.45 && this.exhaustTimer > 0.14) {
        this.exhaustTimer = 0;
        this.spawnParticle(
          this.vehicleState.x + fx * 1.4,
          1.05,
          this.vehicleState.z + fz * 1.4,
          (Math.random() - 0.5) * 0.5,
          1.2,
          (Math.random() - 0.5) * 0.5,
          0.85,
          0.9,
          0x64748b,
        );
      } else if (input.throttle > 0.3 && this.exhaustTimer > 0.11) {
        this.exhaustTimer = 0;
        this.spawnParticle(
          this.vehicleState.x - fx * 2.2,
          0.32,
          this.vehicleState.z - fz * 2.2,
          -fx * 1.5,
          0.4,
          -fz * 1.5,
          0.45,
          0.4,
          0xd1d5db,
        );
      }

      // Engine sound
      this.sound.updateVehicle(
        this.vehicleState.rpm,
        input.throttle,
        this.vehicleState.drifting,
        !this.modalOpen,
      );

      // Update chase / far / hood camera
      const speedKmh = Math.abs(this.vehicleState.speed) * 3.6;
      const targetFov = 58 + Math.min(13, speedKmh * 0.09);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();

      if (this.cameraPreset === 'hood') {
        _v1.set(this.vehicleState.x + fx * 0.5, 1.52, this.vehicleState.z + fz * 0.5);
        _v2.set(this.vehicleState.x + fx * 16, 1.25, this.vehicleState.z + fz * 16);
        this.camPos.lerp(_v1, 1 - Math.exp(-14 * dt));
        this.camLook.lerp(_v2, 1 - Math.exp(-14 * dt));
      } else {
        const dist = this.cameraPreset === 'far' ? 12.2 : 8.6;
        const height = this.cameraPreset === 'far' ? 5.6 : 3.65;
        const lookAhead = 4.2 + Math.min(6, Math.abs(this.vehicleState.speed) * 0.2);
        _v1.set(
          this.vehicleState.x - fx * dist - this.vehicleState.vx * 0.08,
          height,
          this.vehicleState.z - fz * dist - this.vehicleState.vz * 0.08,
        );
        _v2.set(
          this.vehicleState.x + fx * lookAhead,
          1.28,
          this.vehicleState.z + fz * lookAhead,
        );
        this.camPos.lerp(_v1, 1 - Math.exp(-6.5 * dt));
        this.camLook.lerp(_v2, 1 - Math.exp(-8.5 * dt));
      }

      // Trauma shake decay
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      const shake = this.trauma * this.trauma * 0.38;
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * shake,
        this.camPos.y + (Math.random() - 0.5) * shake,
        this.camPos.z + (Math.random() - 0.5) * shake,
      );
      this.camera.lookAt(this.camLook);

      // Follow shadow frustum near player for crisp shadows everywhere
      this.sunLight.position.set(this.vehicleState.x + 36, 56, this.vehicleState.z + 24);
      this.sunLight.target.position.set(this.vehicleState.x, 0, this.vehicleState.z);
    } else if (this.garageMode) {
      // Smooth turntable showcase inside the open garage bay (staying on the open east front arc)
      if (!this.garageDragging) {
        this.garageOrbitAngle = 0.25 + Math.sin(this.elapsedSec * 0.35) * 0.65;
      }
      const r = 6.5;
      const cx = GARAGE_TURNTABLE_POS.x;
      const cz = GARAGE_TURNTABLE_POS.z;
      const clampedAngle = Math.max(-0.95, Math.min(0.95, this.garageOrbitAngle));
      _v1.set(cx + Math.cos(clampedAngle) * r, 2.15, cz + Math.sin(clampedAngle) * r);
      _v2.set(cx, 0.85, cz);
      this.camPos.lerp(_v1, 1 - Math.exp(-8 * dt));
      this.camLook.lerp(_v2, 1 - Math.exp(-8 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.sound.updateVehicle(900, 0, false, false);
    } else if (this.screenState === 'title') {
      // Hero showcase camera framing the glossy car in the right-center with Garage, Auto Market & HQ Tower ahead
      const sway = Math.sin(this.elapsedSec * 0.3) * 0.65;
      const cx = this.vehicleState.x;
      const cz = this.vehicleState.z;
      _v1.set(cx - 4.4 + sway * 0.4, 2.35 + Math.sin(this.elapsedSec * 0.35) * 0.08, cz + 6.8);
      _v2.set(cx - 1.75, 1.35, cz - 8.5);
      this.camera.position.copy(_v1);
      this.camera.lookAt(this.camLook.lerp(_v2, 0.2));
      this.camera.lookAt(_v2);
      this.playerRig.wheelPivots[0].rotation.y = -0.22;
      this.playerRig.wheelPivots[1].rotation.y = -0.22;
    }

    // Update pooled particles in-place (zero allocations)
    let dirty = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeTranslation(0, -50, 0);
        this.particlesMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const frac = 1 - p.life / p.maxLife;
      const sc = p.size * (0.45 + frac * 1.25);
      _v1.set(p.x, p.y, p.z);
      _scale.setScalar(sc);
      _mat4.compose(_v1, _quat, _scale);
      this.particlesMesh.setMatrixAt(i, _mat4);
      _col.setHex(p.color);
      this.particlesMesh.setColorAt(i, _col);
    }
    if (dirty) {
      this.particlesMesh.instanceMatrix.needsUpdate = true;
      if (this.particlesMesh.instanceColor) this.particlesMesh.instanceColor.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled HUD snapshot update (~9Hz) so React never reconciles at 60Hz
    this.hudTimer += dt;
    if (this.hudTimer >= 0.11) {
      this.hudTimer = 0;
      const { zone, carId } = this.findNearestZoneAndCar();
      this.callbacks.onHudUpdate({
        speedKmh: Math.round(Math.abs(this.vehicleState.speed) * 3.6),
        gear: this.vehicleState.gear,
        rpm: Math.round(this.vehicleState.rpm),
        drifting: this.vehicleState.drifting,
        playerX: this.vehicleState.x,
        playerZ: this.vehicleState.z,
        playerHeading: this.vehicleState.heading,
        nearbyZone: zone,
        nearbyCarId: carId,
        fps: this.currentFps,
        isSoftwareGl: this.isSoftwareGl,
        dayProgress: Math.min(1, this.dayTimer / DAY_DURATION_SEC),
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.playerRig.dispose();
    this.marketRigs.forEach((m) => m.rig.dispose());
    this.world.dispose();
    this.textures.dispose();
    this.particlesMesh.geometry.dispose();
    (this.particlesMesh.material as THREE.Material).dispose();
    this.sound.dispose();
    this.renderer.dispose();
  }
}
