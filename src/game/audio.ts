/**
 * Procedural Web Audio synthesizer for Перекуп 3D (zero external audio files).
 * Covers engine RPM hum, tire drift screech, collisions, cash deals, inspections, and garage tools.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private tireNoiseNode: AudioBufferSourceNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private muted = false;
  private started = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(muted ? 0 : 0.04, this.ctx.currentTime, 0.06);
    }
    if (this.tireGain && this.ctx && muted) {
      this.tireGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.started = true;

      // Engine continuous synth
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;

      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = 'triangle';
      this.engineSubOsc.frequency.value = 28;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 240;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc.connect(this.engineFilter);
      this.engineSubOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineSubOsc.start();

      // Tire screech noise buffer
      const bufSize = this.ctx.sampleRate * 1.5;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

      this.tireNoiseNode = this.ctx.createBufferSource();
      this.tireNoiseNode.buffer = noiseBuf;
      this.tireNoiseNode.loop = true;

      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1350;
      this.tireFilter.Q.value = 3.2;

      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;

      this.tireNoiseNode.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.ctx.destination);
      this.tireNoiseNode.start();
    } catch {
      // Ignore Web Audio restrictions cleanly
    }
  }

  public updateVehicle(rpm: number, throttle: number, drifting: boolean, active: boolean) {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineFilter || !this.engineGain || !this.tireGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const normRpm = Math.max(0, Math.min(1, (rpm - 800) / 6200));
    const baseFreq = 46 + normRpm * 128;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(190 + normRpm * 620 + throttle * 180, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.022 + throttle * 0.032 + normRpm * 0.018, now, 0.08);

    this.tireGain.gain.setTargetAtTime(drifting ? 0.035 : 0, now, 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playCash() {
    this.unlock();
    this.tone(784, 0.11, 'triangle', 0.09);
    setTimeout(() => this.tone(1046, 0.22, 'triangle', 0.1), 80);
    setTimeout(() => this.tone(1318, 0.3, 'sine', 0.08), 160);
  }

  public playClick() {
    this.unlock();
    this.tone(420, 0.055, 'sine', 0.045, 520);
  }

  public playInspect() {
    this.unlock();
    this.tone(620, 0.09, 'sine', 0.06, 880);
    setTimeout(() => this.tone(940, 0.12, 'triangle', 0.05), 90);
  }

  public playWrench() {
    this.unlock();
    this.tone(240, 0.09, 'sawtooth', 0.05, 160);
    setTimeout(() => this.tone(480, 0.12, 'triangle', 0.06, 600), 110);
  }

  public playImpact(intensity: number) {
    if (this.muted || !this.ctx) return;
    const v = Math.min(0.14, 0.04 + intensity * 0.1);
    this.tone(110 + intensity * 40, 0.18, 'triangle', v, 38);
  }

  public playError() {
    this.unlock();
    this.tone(220, 0.14, 'sawtooth', 0.05, 160);
  }

  public playLevelUp() {
    this.unlock();
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.24, 'triangle', 0.085), i * 85);
    });
  }

  public dispose() {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.tireNoiseNode?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
