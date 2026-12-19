import {audio, haptic} from './audio';
import {EmberCat3D} from './cat3d';
import {
  CAT_BREEDS,
  CatBreedId,
  CHECKPOINT_FRACTIONS,
  DIFFICULTIES,
  DifficultyConfig,
  DifficultyId,
  GameState,
  HudSnapshot,
  ObstacleKind,
  ROUNDS,
  RoundConfig,
  TimePhaseLabel,
  WeaponKind,
  WEAPONS,
} from './types';

export const LOGICAL_W = 960;
export const LOGICAL_H = 540;
const GY = 440;
const KX = 165;
const LW = 1920;
const VPX = 640;
const VPY = GY - 320;
const BK = GY - 56;
const SERIF = '"Cormorant Garamond", Georgia, serif';

const R = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return {r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255};
}

function lerpColor(a: RGB, b: RGB, t: number): RGB {
  return {
    r: Math.round(lerp(a.r, b.r, t)),
    g: Math.round(lerp(a.g, b.g, t)),
    b: Math.round(lerp(a.b, b.b, t)),
  };
}

function rgbStr(c: RGB, alpha?: number): string {
  return alpha === undefined
    ? `rgb(${c.r},${c.g},${c.b})`
    : `rgba(${c.r},${c.g},${c.b},${alpha})`;
}

function rgbHex(c: RGB): number {
  return (c.r << 16) | (c.g << 8) | c.b;
}

function mkCanvas(w: number, h: number, fn: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d')!);
  return c;
}

interface Obstacle {
  k: ObstacleKind;
  x: number;
  w: number;
  h: number;
  anim: number;
  speedBonus: number;
  eyeColor?: string;
}

interface Coin {
  x: number;
  y: number;
  p: number;
  v: number;
}

interface PowerUp {
  k: 'heart' | 'shield' | 'magnet' | WeaponKind;
  x: number;
  y: number;
}

interface BoltProjectile {
  x: number;
  y: number;
  vx: number;
  life: number;
}

interface ClawWaveEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

interface Prop {
  k: 'lamp' | 'sign' | 'bus' | 'fire';
  x: number;
}

interface Bird {
  x: number;
  y: number;
  v: number;
  p: number;
  scale: number;
  isLarge: boolean;
}

interface BgCreature {
  k: 'walker' | 'crawler' | 'stalker' | 'beast';
  x: number;
  speed: number;
  phase: number;
  scale: number;
  depth: number; // 0 far, 1 near
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  l: number;
  m: number;
  c: string;
  r: number;
}

interface CheckpointMarker {
  index: number;
  goalMeters: number;
  x: number;
  reached: boolean;
  igniteFlash: number;
}

interface AshDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  p: number;
}

const OBSTACLE_DIMS: Record<ObstacleKind, {w: number; h: number}> = {
  crate: {w: 56, h: 56},
  barrel: {w: 40, h: 64},
  car: {w: 176, h: 78},
  wire: {w: 108, h: 36},
  pipe: {w: 132, h: 0},
  pit: {w: 128, h: 0},
  cone: {w: 34, h: 44},
  tire: {w: 54, h: 62},
  dumpster: {w: 128, h: 82},
  barricade: {w: 108, h: 58},
  shutter: {w: 130, h: 0},
  crow: {w: 48, h: 30},
  shrieker: {w: 58, h: 34},
  drone: {w: 96, h: 0},
  zombie: {w: 42, h: 72},
  ghoul: {w: 58, h: 40},
  raider: {w: 46, h: 76},
  scarecrow: {w: 54, h: 82},
  hound: {w: 64, h: 42},
};

export class EmberGameEngine {
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly fgCanvas: HTMLCanvasElement;
  private readonly fgCtx: CanvasRenderingContext2D;
  private readonly cat3d: EmberCat3D | null;
  private readonly webglFallback: boolean;
  private readonly onHudUpdate: (snap: HudSnapshot) => void;

  private farLayer!: HTMLCanvasElement;
  private midLayer!: HTMLCanvasElement;
  private treeLayer!: HTMLCanvasElement;
  private fgLayer!: HTMLCanvasElement;
  private fogLayer!: HTMLCanvasElement;
  private readonly vigLayer: HTMLCanvasElement;

  private T: RoundConfig = ROUNDS[0];
  private difficultyId: DifficultyId = 'normal';
  private catBreedId: CatBreedId = 'ember';
  private showcaseMode = false;

  private state: GameState = 'menu';
  private stateBeforePause: GameState = 'play';
  private round = 0;
  private tmr = 0;
  private t = 0;
  private speed = 420;
  private dist = 0;
  private tot = 0;
  private coins = 0;
  private lives = 3;
  private best = 0;
  private ky = GY;
  private vy = 0;
  private onG = true;
  private jumps = 0;
  private down = false;
  private slideT = 0;
  private coy = 0;
  private buf = 0;
  private sq = 0;
  private mag = 0;
  private shield = false;
  private inv = 0;
  private hitFlash = 0;
  private flash = 0;
  private nextFlash = 9;
  private shake = 0;
  private attackImpulse = 0;
  private celebrateImpulse = 0;
  private dashTimer = 0;
  private weapon: WeaponKind | null = 'bolt';
  private weaponAmmo = 2;
  private weaponCooldown = 0;

  private obs: Obstacle[] = [];
  private cns: Coin[] = [];
  private pu: PowerUp[] = [];
  private bolts: BoltProjectile[] = [];
  private waves: ClawWaveEffect[] = [];
  private props: Prop[] = [];
  private birds: Bird[] = [];
  private bgCreatures: BgCreature[] = [];
  private parts: Particle[] = [];
  private checkpoints: CheckpointMarker[] = [];
  private readonly ash: AshDrop[];
  private readonly stars: Star[];

  private spawnIn = 380;
  private waveIn = 2600;
  private propIn = 280;
  private birdIn = 3;
  private creatureIn = 1.2;
  private off = [0, 0, 0, 0, 0, 0];

  // Checkpoints state
  private lastCheckpointIndex = -1;
  private lastCheckpointDist = 0; // in dist units (dist/10 = meters)
  private checkpointToast: string | null = null;
  private checkpointToastTmr = 0;
  private hasUsedFreeResume = false;
  private pendingRespawnTimer = 0;

  private frameId = 0;
  private lastNow = performance.now();
  private lastHudPush = 0;
  private disposed = false;

  // Swipe gesture tracking for Android touch
  private pointerStartY = 0;
  private pointerStartX = 0;
  private pointerActive = false;

  constructor(
    bgCanvas: HTMLCanvasElement,
    threeMount: HTMLElement,
    fgCanvas: HTMLCanvasElement,
    onHudUpdate: (snap: HudSnapshot) => void
  ) {
    this.bgCanvas = bgCanvas;
    this.bgCtx = bgCanvas.getContext('2d')!;
    this.fgCanvas = fgCanvas;
    this.fgCtx = fgCanvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;

    // Polyfill roundRect safely
    if (!CanvasRenderingContext2D.prototype.roundRect) {
      CanvasRenderingContext2D.prototype.roundRect = function (x: number, y: number, w: number, h: number) {
        this.rect(x, y, w, h);
      };
    }

    try {
      this.best = +(localStorage.getItem('ember-best-v3') || 0) || 0;
      const savedDiff = localStorage.getItem('ember-diff') as DifficultyId | null;
      if (savedDiff && DIFFICULTIES.some((d) => d.id === savedDiff)) {
        this.difficultyId = savedDiff;
      }
      const savedBreed = localStorage.getItem('ember-breed') as CatBreedId | null;
      if (savedBreed && CAT_BREEDS.some((b) => b.id === savedBreed)) {
        this.catBreedId = savedBreed;
      }
    } catch {
      // ignore storage errors
    }

    let catInstance: EmberCat3D | null = null;
    try {
      catInstance = new EmberCat3D(threeMount);
      catInstance.applyBreed(this.catBreedId);
    } catch {
      catInstance = null;
    }
    this.cat3d = catInstance;
    this.webglFallback = !catInstance;

    this.vigLayer = mkCanvas(LOGICAL_W, LOGICAL_H, (x) => {
      const v = x.createRadialGradient(
        LOGICAL_W / 2,
        LOGICAL_H / 2,
        LOGICAL_H * 0.4,
        LOGICAL_W / 2,
        LOGICAL_H / 2,
        LOGICAL_H * 0.96
      );
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.62)');
      x.fillStyle = v;
      x.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    });

    this.ash = Array.from({length: 72}, () => ({
      x: R(0, LOGICAL_W),
      y: R(0, LOGICAL_H),
      vx: R(-30, -10),
      vy: R(15, 50),
      r: R(0.6, 2.2),
    }));

    this.stars = Array.from({length: 68}, () => ({
      x: R(0, LOGICAL_W),
      y: R(10, GY - 110),
      r: R(0.6, 1.8),
      p: R(0, Math.PI * 2),
    }));

    this.buildRoundLayers(0);
    this.seedInitialAmbient();
    this.resize(bgCanvas.clientWidth || LOGICAL_W, bgCanvas.clientHeight || LOGICAL_H);
    this.pushHud(true);

    this.lastNow = performance.now();
    this.tick(this.lastNow);
  }

  private getDifficulty(): DifficultyConfig {
    return DIFFICULTIES.find((d) => d.id === this.difficultyId) || DIFFICULTIES[1];
  }

  public setDifficulty(id: DifficultyId): void {
    this.difficultyId = id;
    try {
      localStorage.setItem('ember-diff', id);
    } catch {
      // ignore
    }
    audio.select();
    haptic(8);
    this.pushHud(true);
  }

  public setCatBreed(id: CatBreedId): void {
    this.catBreedId = id;
    this.cat3d?.applyBreed(id);
    try {
      localStorage.setItem('ember-breed', id);
    } catch {
      // ignore
    }
    audio.select();
    haptic(8);
    this.pushHud(true);
  }

  public setShowcaseMode(enabled: boolean): void {
    this.showcaseMode = enabled;
  }

  public toggleMute(): void {
    audio.toggleMute();
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.state === 'paused') {
      this.resume();
    } else if (this.state === 'play' || this.state === 'intro' || this.state === 'respawn') {
      this.pause();
    }
  }

  public pause(): void {
    if (this.state === 'play' || this.state === 'intro' || this.state === 'respawn') {
      this.stateBeforePause = this.state;
      this.state = 'paused';
      audio.select();
      this.pushHud(true);
    }
  }

  public resume(): void {
    if (this.state === 'paused') {
      this.state = this.stateBeforePause;
      this.lastNow = performance.now();
      audio.select();
      this.pushHud(true);
    }
  }

  public returnToMenu(): void {
    this.state = 'menu';
    this.showcaseMode = false;
    this.obs = [];
    this.cns = [];
    this.pu = [];
    this.bolts = [];
    this.waves = [];
    this.checkpoints = [];
    this.checkpointToast = null;
    this.dashTimer = 0;
    this.attackImpulse = 0;
    this.celebrateImpulse = 0;
    this.ky = GY;
    this.vy = 0;
    this.onG = true;
    this.slideT = 0;
    this.down = false;
    this.buildRoundLayers(0);
    this.seedInitialAmbient();
    this.pushHud(true);
  }

  public resize(cssW: number, cssH: number): void {
    if (this.disposed) return;
    this.cat3d?.resize(cssW, cssH);
  }

  private buildRoundLayers(r: number): void {
    this.T = ROUNDS[r];
    const skyline = (
      base: number,
      minH: number,
      maxH: number,
      c1: string,
      c2: string,
      win: string | null
    ) =>
      mkCanvas(LW, LOGICAL_H, (x) => {
        let px = 0;
        while (px < LW) {
          let bw = R(60, 140);
          if (LW - px < bw + 60) bw = LW - px;
          const bh = R(minH, maxH);
          const top = base - bh;
          x.beginPath();
          x.moveTo(px, base);
          x.lineTo(px, top + R(0, 30));
          for (let k = 1; k <= 5; k++) {
            x.lineTo(px + (bw * k) / 5, top + (k % 2 ? R(0, 45) : R(0, 15)));
          }
          x.lineTo(px + bw, base);
          x.closePath();
          const gr = x.createLinearGradient(0, top, 0, base);
          gr.addColorStop(0, c1);
          gr.addColorStop(1, c2);
          x.fillStyle = gr;
          x.fill();
          if (win) {
            for (let yy = top + 38; yy < base - 26; yy += 26) {
              for (let xx = px + 10; xx < px + bw - 14; xx += 22) {
                if (Math.random() < 0.48) continue;
                x.fillStyle = Math.random() < 0.11 ? win : 'rgba(5,2,3,0.62)';
                x.fillRect(xx, yy, 9, 13);
              }
            }
          }
          if (px + bw >= LW) break;
          px += bw - R(0, 10);
        }
      });

    this.farLayer = skyline(GY - 20, 140, 295, this.T.far[0], this.T.far[1], null);
    this.midLayer = skyline(GY, 120, 255, this.T.mid[0], this.T.mid[1], this.T.win);

    this.treeLayer = mkCanvas(LW, LOGICAL_H, (x) => {
      const br = (px: number, py: number, a: number, l: number, w: number, d: number) => {
        if (d <= 0 || l < 5) return;
        const nx = px + Math.cos(a) * l;
        const ny = py + Math.sin(a) * l;
        x.lineWidth = w;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(nx, ny);
        x.stroke();
        br(nx, ny, a - R(0.3, 0.7), l * R(0.65, 0.8), w * 0.7, d - 1);
        br(nx, ny, a + R(0.3, 0.7), l * R(0.65, 0.8), w * 0.7, d - 1);
      };
      x.strokeStyle = this.T.tree;
      x.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        br(R(40, LW - 40), GY + 6, -Math.PI / 2 + R(-0.15, 0.15), R(58, 92), R(8, 13), 7);
      }
    });

    this.fgLayer = mkCanvas(LW, LOGICAL_H, (x) => {
      x.fillStyle = this.T.tree;
      x.strokeStyle = this.T.tree;
      x.lineWidth = 2;
      for (const px of [300, 1000, 1650]) {
        x.fillRect(px, 0, 20, LOGICAL_H);
        x.fillRect(px - 50, 70, 120, 10);
        x.fillRect(px - 36, 120, 92, 7);
        x.beginPath();
        x.moveTo(px - 50, 76);
        x.quadraticCurveTo(px - 400, 125, px - 700, 70);
        x.stroke();
      }
      x.beginPath();
      x.moveTo(0, LOGICAL_H);
      let rx = 0;
      while (rx < LW) {
        x.lineTo(rx, LOGICAL_H - R(8, 32));
        rx += R(14, 40);
      }
      x.lineTo(LW, LOGICAL_H);
      x.closePath();
      x.fill();
    });

    this.fogLayer = mkCanvas(LW, 165, (x) => {
      for (let i = 0; i < 22; i++) {
        const px = R(0, LW);
        const py = R(30, 130);
        const r = R(90, 220);
        for (const o of [0, -LW, LW]) {
          const gr = x.createRadialGradient(px + o, py, 0, px + o, py, r);
          gr.addColorStop(0, `rgba(${this.T.fog},0.16)`);
          gr.addColorStop(1, `rgba(${this.T.fog},0)`);
          x.fillStyle = gr;
          x.fillRect(px + o - r, py - r, r * 2, r * 2);
        }
      }
    });
  }

  private seedInitialAmbient(): void {
    this.birds = [];
    for (let i = 0; i < 5; i++) {
      this.birds.push({
        x: R(160, 920),
        y: R(56, 165),
        v: R(95, 165),
        p: R(0, Math.PI * 2),
        scale: R(0.8, 1.35),
        isLarge: Math.random() < 0.35,
      });
    }
    this.bgCreatures = [];
    const kinds: BgCreature['k'][] = ['walker', 'crawler', 'stalker', 'beast'];
    for (let i = 0; i < 5; i++) {
      this.bgCreatures.push({
        k: kinds[i % kinds.length],
        x: R(120, 980),
        speed: R(18, 42),
        phase: R(0, Math.PI * 2),
        scale: R(0.75, 1.15),
        depth: R(0.2, 0.9),
      });
    }
  }

  private initCheckpoints(): void {
    this.checkpoints = CHECKPOINT_FRACTIONS.map((frac, index) => ({
      index,
      goalMeters: Math.round(this.T.goal * frac),
      x: 99999,
      reached: false,
      igniteFlash: 0,
    }));
  }

  private beginRound(): void {
    const safeRound = Math.max(0, Math.min(ROUNDS.length - 1, this.round));
    this.round = safeRound;
    this.buildRoundLayers(safeRound);
    this.state = 'intro';
    this.showcaseMode = false;
    this.tmr = 2.1;
    this.dist = 0;
    this.lastCheckpointIndex = -1;
    this.lastCheckpointDist = 0;
    this.checkpointToast = null;
    this.checkpointToastTmr = 0;
    this.initCheckpoints();
    this.obs = [];
    this.cns = [];
    this.parts = [];
    this.pu = [];
    this.bolts = [];
    this.waves = [];
    this.props = [];
    this.seedInitialAmbient();
    this.slideT = 0;
    this.mag = 0;
    this.dashTimer = 0;
    this.weaponCooldown = 0;
    this.waveIn = 2400;
    this.ky = GY;
    this.vy = 0;
    this.onG = true;
    this.jumps = 0;
    this.spawnIn = 520;
    this.pushHud(true);
  }

  public startNewRun(): void {
    audio.unlock();
    audio.select();
    haptic(15);
    const diff = this.getDifficulty();
    this.shield = false;
    this.round = 0;
    this.tot = 0;
    this.coins = 0;
    this.lives = diff.lives;
    this.inv = 0;
    this.hitFlash = 0;
    this.dashTimer = 0;
    this.attackImpulse = 0;
    this.celebrateImpulse = 0;
    this.weapon = 'bolt';
    this.weaponAmmo = diff.id === 'easy' || diff.id === 'normal' ? 2 : 1;
    this.weaponCooldown = 0;
    this.hasUsedFreeResume = false;
    this.beginRound();
  }

  public useWeapon(): void {
    audio.unlock();
    if (this.state !== 'play') return;
    if (!this.weapon || this.weaponAmmo <= 0 || this.weaponCooldown > 0) return;

    const w = this.weapon;
    this.weaponAmmo = Math.max(0, this.weaponAmmo - 1);
    this.attackImpulse = 1.0;

    if (w === 'bolt') {
      this.weaponCooldown = 0.28;
      this.bolts.push({
        x: KX + 36,
        y: this.ky - 30,
        vx: 920,
        life: 1.5,
      });
      this.shake = Math.max(this.shake, 0.28);
      audio.fireBolt();
      haptic(16);
      this.spawnBurst(KX + 32, this.ky - 30, 10, '255,155,60');
    } else if (w === 'howl') {
      this.weaponCooldown = 0.45;
      this.waves.push({
        x: KX + 26,
        y: this.ky - 28,
        radius: 18,
        maxRadius: 340,
        life: 0.45,
        maxLife: 0.45,
      });
      this.shake = Math.max(this.shake, 0.55);
      audio.clawWave();
      haptic([18, 16, 18]);
      this.spawnBurst(KX + 24, this.ky - 28, 16, '255,225,120');
      // Immediately shatter hurdles in front within wave reach
      this.shatterObstaclesInRange(KX - 10, KX + 340, '255,220,120');
    } else {
      this.weaponCooldown = 0.55;
      this.dashTimer = 0.9;
      this.inv = Math.max(this.inv, 1.1);
      this.shake = Math.max(this.shake, 0.42);
      audio.ashDash();
      haptic([24, 24, 20]);
      this.spawnBurst(KX, this.ky - 26, 20, '125,225,255');
    }

    if (this.weaponAmmo <= 0) {
      this.weapon = null;
    }
    this.pushHud(true);
  }

  private shatterObstaclesInRange(minX: number, maxX: number, rgb: string): number {
    let count = 0;
    for (let i = this.obs.length - 1; i >= 0; i--) {
      const o = this.obs[i];
      if (o.k === 'pit') continue;
      const cx = o.x + o.w / 2;
      if (cx >= minX && cx <= maxX) {
        this.spawnBurst(cx, GY - Math.max(26, o.h * 0.5), 16, rgb);
        this.obs.splice(i, 1);
        this.coins += 3;
        count++;
      }
    }
    if (count > 0) {
      audio.destroyObstacle();
      this.shake = Math.max(this.shake, 0.45);
    }
    return count;
  }

  public resumeFromCheckpoint(): void {
    audio.unlock();
    const diff = this.getDifficulty();
    const cost = this.getResumeCost();
    if (this.hasUsedFreeResume) {
      if (this.coins < cost) return;
      this.coins -= cost;
    } else {
      this.hasUsedFreeResume = true;
    }
    this.lives = Math.max(2, diff.lives);
    this.shield = true;
    this.doCheckpointRespawn();
    this.state = 'play';
    audio.checkpoint();
    haptic([20, 40, 20]);
    this.pushHud(true);
  }

  private getResumeCost(): number {
    return 25;
  }

  private doCheckpointRespawn(): void {
    this.dist = this.lastCheckpointDist;
    this.obs = [];
    this.cns = [];
    this.pu = [];
    this.slideT = 0;
    this.down = false;
    this.ky = GY;
    this.vy = 0;
    this.onG = true;
    this.jumps = 0;
    this.inv = 2.4;
    this.hitFlash = 0;
    this.spawnIn = 480;
    this.checkpointToast =
      this.lastCheckpointIndex >= 0
        ? `Checkpoint ${this.lastCheckpointIndex + 1} restored`
        : 'Round start restored';
    this.checkpointToastTmr = 2.2;
  }

  public triggerJump(): void {
    audio.unlock();
    if (this.state === 'intro') {
      this.state = 'play';
      this.tmr = 0;
      this.pushHud(true);
      return;
    }
    if (this.state !== 'play') return;
    if (this.onG || this.coy > 0) {
      this.vy = -900;
      this.onG = false;
      this.coy = 0;
      this.sq = -0.32;
      this.slideT = 0;
      this.jumps = 1;
      audio.jump(false);
      haptic(10);
      this.spawnDust(7);
    } else if (this.jumps < 2) {
      this.vy = -790;
      this.jumps = 2;
      this.sq = -0.22;
      audio.jump(true);
      haptic(14);
      this.spawnBurst(KX, this.ky - 16, 8, '255,210,130');
    } else {
      this.buf = 0.14;
    }
  }

  public releaseJump(): void {
    if (this.vy < -350) {
      this.vy *= 0.5;
    }
  }

  public triggerSlide(): void {
    audio.unlock();
    this.down = true;
    if (this.state !== 'play') return;
    if (this.onG) {
      if (this.slideT <= 0) {
        this.slideT = 0.72;
        audio.slide();
        haptic(8);
      }
    } else {
      this.vy = Math.max(this.vy, 1320);
      haptic(10);
    }
  }

  public releaseSlide(): void {
    this.down = false;
  }

  public handlePointerDown(clientX: number, clientY: number, rect: DOMRect): void {
    if (this.state !== 'play' && this.state !== 'intro') return;
    this.pointerActive = true;
    this.pointerStartX = clientX;
    this.pointerStartY = clientY;
    const relY = (clientY - rect.top) / rect.height;
    const relX = (clientX - rect.left) / rect.width;
    if (relY > 0.68 && relX < 0.45 && this.state === 'play') {
      this.triggerSlide();
    } else {
      this.triggerJump();
    }
  }

  public handlePointerMove(clientX: number, clientY: number): void {
    if (!this.pointerActive || this.state !== 'play') return;
    const dy = clientY - this.pointerStartY;
    const dx = clientX - this.pointerStartX;
    if (dy > 42 && Math.abs(dy) > Math.abs(dx)) {
      this.pointerStartY = clientY;
      this.triggerSlide();
    } else if (dy < -42 && Math.abs(dy) > Math.abs(dx)) {
      this.pointerStartY = clientY;
      this.triggerJump();
    }
  }

  public handlePointerUp(): void {
    this.pointerActive = false;
    this.releaseSlide();
    this.releaseJump();
  }

  private spawnDust(n: number): void {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: KX - 8 + R(-10, 10),
        y: GY,
        vx: R(-130, -20),
        vy: R(-95, -10),
        l: R(0.28, 0.58),
        m: 0.58,
        c: '170,125,95',
        r: R(2, 4.2),
      });
    }
  }

  private spawnBurst(x: number, y: number, n: number, colorRgb: string): void {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x,
        y,
        vx: R(-130, 130),
        vy: R(-160, 40),
        l: R(0.35, 0.65),
        m: 0.65,
        c: colorRgb,
        r: R(1.8, 3.8),
      });
    }
  }

  private hurtBox(o: Obstacle): [number, number] {
    switch (o.k) {
      case 'pipe':
        return [0, GY - 58];
      case 'shutter':
        return [0, GY - 32];
      case 'drone':
        return [GY - 135, GY - 46];
      case 'crow':
        return [GY - 66, GY - 28];
      case 'shrieker':
        return [GY - 78, GY - 34];
      default:
        return [GY - o.h + 8, GY];
    }
  }

  private spawnObstacle(): void {
    const diff = this.getDifficulty();
    const ks = this.T.types;
    // Slight preference for character hurdles & crows so the world feels alive
    const k = ks[Math.floor(Math.random() * ks.length)];
    const d = OBSTACLE_DIMS[k];
    const x = LOGICAL_W + 90;

    let speedBonus = 0;
    if (k === 'crow') {
      speedBonus = 145 * diff.speedMult;
      if (Math.random() < 0.35) audio.crowCaw();
    } else if (k === 'shrieker') {
      speedBonus = 185 * diff.speedMult;
    } else if (k === 'hound') {
      speedBonus = 120 * diff.speedMult;
    } else if (k === 'zombie') {
      speedBonus = 36 * diff.speedMult;
    } else if (k === 'ghoul') {
      speedBonus = 54 * diff.speedMult;
    } else if (k === 'drone') {
      speedBonus = 75 * diff.speedMult;
    }

    this.obs.push({
      k,
      x,
      w: d.w,
      h: d.h,
      anim: R(0, Math.PI * 2),
      speedBonus,
      eyeColor:
        k === 'zombie'
          ? '#a8ff78'
          : k === 'ghoul'
            ? '#ffcf56'
            : k === 'raider'
              ? '#ff7a3c'
              : '#ff4a3a',
    });

    const cx = x + d.w / 2;
    if (k === 'pipe' || k === 'shutter' || k === 'drone') {
      for (let i = 0; i < 5; i++) {
        this.cns.push({
          x: cx - 60 + i * 30,
          y: GY - (k === 'shutter' ? 14 : 24),
          p: R(0, 6),
          v: 1,
        });
      }
    } else if (k === 'crow' || k === 'shrieker') {
      // Optional low coin line enticing slide under
      if (Math.random() < 0.5) {
        for (let i = 0; i < 3; i++) {
          this.cns.push({x: cx - 32 + i * 32, y: GY - 15, p: R(0, 6), v: 1});
        }
      }
    } else if (k === 'pit' || k === 'car' || Math.random() < 0.62) {
      for (let i = 0; i < 7; i++) {
        const a = i / 6;
        this.cns.push({
          x: cx - 90 + a * 180,
          y: GY - d.h - 46 - Math.sin(a * Math.PI) * 68,
          p: R(0, 6),
          v: i === 3 && Math.random() < 0.42 ? 5 : 1,
        });
      }
    }

    if (Math.random() < 0.34) {
      const sx = x + d.w + 150;
      for (let i = 0; i < 4; i++) {
        this.cns.push({x: sx + i * 34, y: GY - 26, p: R(0, 6), v: 1});
      }
    }

    if (
      Math.random() < diff.doubleChance &&
      !['pipe', 'shutter', 'crow', 'shrieker', 'drone', 'pit'].includes(k)
    ) {
      const pool: ObstacleKind[] = ['ghoul', 'crate', 'cone', 'zombie', 'tire', 'crow'];
      const k2 = pool[(Math.random() * pool.length) | 0];
      const d2 = OBSTACLE_DIMS[k2];
      this.obs.push({
        k: k2,
        x: x + d.w + R(220, 290),
        w: d2.w,
        h: d2.h,
        anim: R(0, Math.PI * 2),
        speedBonus: k2 === 'crow' ? 120 : k2 === 'ghoul' ? 40 : 0,
      });
    }

    if (Math.random() < diff.powerupChance + 0.08) {
      // Balanced mix of survival powerups and limited-ammo weapons
      const pks: PowerUp['k'][] = [
        'bolt',
        'howl',
        'dash',
        'shield',
        'magnet',
        'heart',
        'bolt',
      ];
      this.pu.push({
        k: pks[(Math.random() * pks.length) | 0],
        x: x + d.w + 140,
        y: GY - 76,
      });
    }

    this.spawnIn =
      (R(410, 590) * (1 - this.round * 0.04) * diff.spawnGapMult +
        this.speed * 0.28 +
        d.w) *
      1;
  }

  // Smooth Time-of-Day cycle computation
  private computeTimeOfDay(): {
    label: TimePhaseLabel;
    nightFactor: number; // 0 = dawn/dusk brightest, 1 = deep midnight
    sky: [RGB, RGB, RGB, RGB];
    sunColor: RGB;
    sunX: number;
    sunY: number;
    isMoon: boolean;
    moonAlpha: number;
    starAlpha: number;
    windowAlpha: number;
    keyHex: number;
    rimHex: number;
    hemiSkyHex: number;
    hemiGroundHex: number;
  } {
    const progress =
      this.state === 'menu'
        ? (Math.sin(this.t * 0.00018) * 0.5 + 0.5) * 0.55
        : clamp01(this.dist / 10 / this.T.goal);

    // 4 phases over the round: Dawn (0) -> Round Dusk (0.33) -> Twilight (0.68) -> Midnight (1.0)
    const duskSky = this.T.sky.map(hexToRgb) as [RGB, RGB, RGB, RGB];
    const dawnSky: [RGB, RGB, RGB, RGB] = [
      hexToRgb('#120c18'),
      hexToRgb('#4a2030'),
      hexToRgb('#b85c3e'),
      hexToRgb('#f0a25a'),
    ];
    const twilightSky: [RGB, RGB, RGB, RGB] = [
      hexToRgb('#090512'),
      hexToRgb('#28102e'),
      hexToRgb('#7a2240'),
      hexToRgb('#c85a4a'),
    ];
    const midnightSky: [RGB, RGB, RGB, RGB] = [
      hexToRgb('#03040a'),
      hexToRgb('#0b1428'),
      hexToRgb('#182a48'),
      hexToRgb('#2d4364'),
    ];

    let sky: [RGB, RGB, RGB, RGB];
    let nightFactor = 0;
    let label: TimePhaseLabel = 'Dusk';

    if (progress < 0.25) {
      const f = progress / 0.25;
      sky = [
        lerpColor(dawnSky[0], duskSky[0], f),
        lerpColor(dawnSky[1], duskSky[1], f),
        lerpColor(dawnSky[2], duskSky[2], f),
        lerpColor(dawnSky[3], duskSky[3], f),
      ];
      nightFactor = lerp(0.15, 0.05, f);
      label = f < 0.5 ? 'Dawn' : 'Dusk';
    } else if (progress < 0.6) {
      const f = (progress - 0.25) / 0.35;
      sky = [
        lerpColor(duskSky[0], twilightSky[0], f),
        lerpColor(duskSky[1], twilightSky[1], f),
        lerpColor(duskSky[2], twilightSky[2], f),
        lerpColor(duskSky[3], twilightSky[3], f),
      ];
      nightFactor = lerp(0.05, 0.62, f);
      label = f < 0.45 ? 'Dusk' : 'Twilight';
    } else {
      const f = (progress - 0.6) / 0.4;
      sky = [
        lerpColor(twilightSky[0], midnightSky[0], f),
        lerpColor(twilightSky[1], midnightSky[1], f),
        lerpColor(twilightSky[2], midnightSky[2], f),
        lerpColor(twilightSky[3], midnightSky[3], f),
      ];
      nightFactor = lerp(0.62, 1, f);
      label = f < 0.35 ? 'Twilight' : 'Midnight';
    }

    const baseSun = this.T.sun.split(',').map((s) => parseInt(s.trim(), 10));
    const sunRgb: RGB = {r: baseSun[0], g: baseSun[1], b: baseSun[2]};
    const moonRgb: RGB = {r: 215, g: 228, b: 255};
    const isMoon = progress > 0.58;
    const sunColor = lerpColor(sunRgb, moonRgb, clamp01((progress - 0.5) * 2.5));

    // Arc across the horizon sky
    const sunX = lerp(740, 260, progress);
    const sunY = 265 - Math.sin(progress * Math.PI) * 145;

    const moonAlpha = clamp01((progress - 0.5) * 2.5);
    const starAlpha = clamp01((progress - 0.45) * 1.9);
    const windowAlpha = lerp(0.75, 1.0, nightFactor);

    const keyColor = lerpColor(sunRgb, {r: 175, g: 205, b: 245}, nightFactor * 0.72);
    const rimColor = lerpColor(sky[2], {r: 140, g: 190, b: 255}, nightFactor * 0.6);
    const hemiSky = lerpColor(sky[3], {r: 80, g: 110, b: 165}, nightFactor * 0.6);
    const hemiGround = lerpColor(hexToRgb(this.T.gr[0]), {r: 18, g: 20, b: 32}, nightFactor * 0.5);

    return {
      label,
      nightFactor,
      sky,
      sunColor,
      sunX,
      sunY,
      isMoon,
      moonAlpha,
      starAlpha,
      windowAlpha,
      keyHex: rgbHex(keyColor),
      rimHex: rgbHex(rimColor),
      hemiSkyHex: rgbHex(hemiSky),
      hemiGroundHex: rgbHex(hemiGround),
    };
  }

  private hurt(fell = false): void {
    if (this.shield && !fell) {
      this.shield = false;
      this.inv = 1.4;
      this.shake = 0.6;
      this.hitFlash = 0.4;
      audio.shieldBreak();
      haptic([18, 28, 18]);
      this.spawnBurst(KX, this.ky - 28, 16, '130,205,255');
      this.pushHud(true);
      return;
    }

    this.lives--;
    this.shake = 1;
    this.hitFlash = 1;
    this.inv = 2.0;
    audio.hurt();
    haptic([40, 30, 50]);
    this.spawnBurst(KX, this.ky - 28, 18, '255,90,70');

    if (this.lives <= 0) {
      this.state = 'over';
      this.endRun();
      this.pushHud(true);
      return;
    }

    // Rewind cleanly to the last reached checkpoint on losing a life!
    this.state = 'respawn';
    this.pendingRespawnTimer = 0.95;
    this.checkpointToast =
      this.lastCheckpointIndex >= 0
        ? `Returning to Checkpoint ${this.lastCheckpointIndex + 1}…`
        : 'Returning to round start…';
    this.checkpointToastTmr = 1.4;
    this.pushHud(true);
  }

  private endRun(): void {
    const sc = this.tot + (this.state === 'over' ? Math.floor(this.dist / 10) : 0);
    if (sc > this.best) {
      this.best = sc;
      try {
        localStorage.setItem('ember-best-v3', String(this.best));
      } catch {
        // ignore
      }
    }
  }

  private update(dt: number): void {
    if (this.state === 'paused') return;

    const diff = this.getDifficulty();
    this.t += dt * 1000;
    let sp = 110;

    if (this.checkpointToastTmr > 0) {
      this.checkpointToastTmr -= dt;
      if (this.checkpointToastTmr <= 0) {
        this.checkpointToast = null;
      }
    }

    if (this.state === 'respawn') {
      sp = 0;
      this.pendingRespawnTimer -= dt;
      if (this.pendingRespawnTimer <= 0) {
        this.doCheckpointRespawn();
        this.state = 'play';
        this.pushHud(true);
      }
    }

    if (this.state === 'intro' || this.state === 'clear') {
      sp = 330;
      this.tmr -= dt;
      if (this.tmr <= 0) {
        if (this.state === 'intro') {
          this.state = 'play';
          this.pushHud(true);
        } else {
          this.round++;
          if (this.round >= ROUNDS.length) {
            this.state = 'win';
            this.endRun();
            this.pushHud(true);
          } else {
            this.beginRound();
          }
        }
      }
    }

    if (this.state === 'play') {
      this.speed = Math.min(
        1180,
        (460 + this.round * 46) * diff.speedMult + this.dist * 0.012 * diff.rampMult
      );
      sp = this.speed;
      this.dist += this.speed * dt;
      const distMeters = this.dist / 10;

      // Check checkpoints approaching and passing
      for (const cp of this.checkpoints) {
        if (!cp.reached) {
          const metersAhead = cp.goalMeters - distMeters;
          const worldOffset = metersAhead * 10;
          cp.x = KX + worldOffset;
          if (distMeters >= cp.goalMeters) {
            cp.reached = true;
            cp.igniteFlash = 1.0;
            this.lastCheckpointIndex = cp.index;
            this.lastCheckpointDist = cp.goalMeters * 10;
            this.checkpointToast = `Checkpoint ${cp.index + 1} reached`;
            this.checkpointToastTmr = 2.4;
            this.celebrateImpulse = 1.0;
            audio.checkpoint();
            haptic([15, 25, 15]);
            this.spawnBurst(KX, GY - 90, 22, '255,215,110');
            this.pushHud(true);
          }
        } else {
          cp.x -= this.speed * dt;
          cp.igniteFlash = Math.max(0, cp.igniteFlash - dt * 1.4);
        }
      }

      if (distMeters >= this.T.goal) {
        this.state = 'clear';
        this.tmr = 2.8;
        this.tot += this.T.goal;
        this.lives = Math.min(5, this.lives + 1);
        this.celebrateImpulse = 1.0;
        this.obs = [];
        this.cns = [];
        this.pu = [];
        this.bolts = [];
        this.waves = [];
        audio.roundClear();
        haptic([25, 40, 25]);
        this.pushHud(true);
        return;
      }

      this.spawnIn -= this.speed * dt;
      if (this.spawnIn <= 0) this.spawnObstacle();

      this.waveIn -= this.speed * dt;
      if (this.waveIn <= 0) {
        this.waveIn = R(2900, 4400);
        for (let i = 0; i < 16; i++) {
          this.cns.push({
            x: LOGICAL_W + 100 + i * 38,
            y: GY - 52 - Math.sin((i / 15) * Math.PI) * 110,
            p: i * 0.3,
            v: i % 6 === 5 ? 5 : 1,
          });
        }
      }

      for (const o of this.obs) {
        o.x -= (this.speed + o.speedBonus) * dt;
        o.anim += dt * (o.k === 'hound' ? 14 : o.k === 'zombie' ? 5.5 : 8);
      }
      for (const c of this.cns) c.x -= this.speed * dt;
      for (const p of this.pu) p.x -= this.speed * dt;

      this.obs = this.obs.filter((o) => o.x + o.w > -80);
      this.cns = this.cns.filter((c) => c.x > -40);
      this.pu = this.pu.filter((p) => p.x > -40);

      let overPit = false;
      for (const o of this.obs) {
        if (o.k === 'pit' && KX > o.x + 14 && KX < o.x + o.w - 14) overPit = true;
      }

      this.coy = Math.max(0, this.coy - dt);
      this.buf = Math.max(0, this.buf - dt);
      this.sq *= Math.pow(0.002, dt);
      this.vy += 2700 * dt;
      this.ky += this.vy * dt;

      if (this.ky >= GY && !overPit && this.vy >= 0) {
        if (!this.onG) {
          this.spawnDust(8);
          this.sq = 0.3;
          if (this.down) this.slideT = 0.72;
        }
        this.ky = GY;
        this.vy = 0;
        this.onG = true;
        this.jumps = 0;
        this.coy = 0.09;
        if (this.buf > 0) {
          this.buf = 0;
          this.triggerJump();
        }
      } else if (this.ky >= GY && overPit) {
        this.onG = false;
        if (this.jumps === 0) this.jumps = 1;
      }

      if (this.ky > GY + 80) {
        this.hurt(true);
        return;
      }

      this.slideT = Math.max(0, this.slideT - dt);
      if (this.slideT > 0 && this.onG && Math.random() < 0.6) {
        this.parts.push({
          x: KX - 20,
          y: GY,
          vx: R(-200, -60),
          vy: R(-80, -20),
          l: 0.3,
          m: 0.3,
          c: '255,190,100',
          r: 2,
        });
      }

      const hh = this.slideT > 0 ? 24 : this.down && this.onG ? 30 : 50;
      const bx = KX - 16;
      const bw = 32;
      const bt = this.ky - hh;

      if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        this.dist += 240 * dt;
        if (Math.random() < 0.85) {
          this.parts.push({
            x: KX - 20,
            y: this.ky - 26 + R(-14, 14),
            vx: R(-300, -140),
            vy: R(-30, 30),
            l: 0.25,
            m: 0.25,
            c: '125,225,255',
            r: R(2, 4.5),
          });
        }
        // Smash through obstacles while dashing!
        this.shatterObstaclesInRange(KX - 10, KX + 56, '125,225,255');
      }

      // Update active Ember Bolt projectiles
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        const b = this.bolts[i];
        b.x += b.vx * dt;
        b.life -= dt;
        if (Math.random() < 0.7) {
          this.parts.push({
            x: b.x - 10,
            y: b.y + R(-6, 6),
            vx: R(-90, -20),
            vy: R(-30, 30),
            l: 0.22,
            m: 0.22,
            c: '255,170,70',
            r: R(2, 4),
          });
        }
        let hit = false;
        for (let j = this.obs.length - 1; j >= 0; j--) {
          const o = this.obs[j];
          if (o.k === 'pit') continue;
          const [top, bot] = this.hurtBox(o);
          if (
            b.x + 18 >= o.x &&
            b.x - 18 <= o.x + o.w &&
            (b.y + 34 >= top && b.y - 34 <= bot)
          ) {
            this.spawnBurst(o.x + o.w / 2, GY - Math.max(26, o.h * 0.5), 18, '255,155,60');
            this.obs.splice(j, 1);
            this.coins += 3;
            audio.destroyObstacle();
            this.shake = Math.max(this.shake, 0.35);
            hit = true;
            break;
          }
        }
        if (hit || b.life <= 0 || b.x > LOGICAL_W + 60) {
          this.bolts.splice(i, 1);
        }
      }

      // Update expanding Claw Wave shockwaves
      for (let i = this.waves.length - 1; i >= 0; i--) {
        const w = this.waves[i];
        w.life -= dt;
        const progress = 1 - Math.max(0, w.life / w.maxLife);
        w.radius = lerp(20, w.maxRadius, progress);
        if (w.life <= 0) this.waves.splice(i, 1);
      }

      if (this.inv > 0) {
        this.inv = Math.max(0, this.inv - dt);
      } else if (this.dashTimer <= 0) {
        for (const o of this.obs) {
          if (o.k === 'pit') continue;
          const ox = o.x + 7;
          const ow = Math.max(10, o.w - 14);
          if (bx + bw <= ox || bx >= ox + ow) continue;
          const [top, bot] = this.hurtBox(o);
          if (this.ky > top && bt < bot) {
            this.hurt(false);
            break;
          }
        }
      }

      if (this.mag > 0) this.mag = Math.max(0, this.mag - dt);

      for (const p of this.pu) {
        if (Math.abs(p.x - KX) < 34 && p.y > this.ky - hh - 22 && p.y < this.ky + 22) {
          p.x = -99;
          audio.powerup();
          haptic(14);
          if (p.k === 'heart') {
            this.lives = Math.min(5, this.lives + 1);
            this.celebrateImpulse = 0.7;
          } else if (p.k === 'shield') {
            this.shield = true;
          } else if (p.k === 'magnet') {
            this.mag = 9;
          } else {
            const wc = WEAPONS[p.k];
            if (this.weapon === p.k) {
              this.weaponAmmo = Math.min(wc.maxAmmo, this.weaponAmmo + wc.startAmmo);
            } else {
              this.weapon = p.k;
              this.weaponAmmo = wc.startAmmo;
            }
            this.checkpointToast = `${wc.label} ready (${this.weaponAmmo})`;
            this.checkpointToastTmr = 1.6;
          }
          const burstColor =
            p.k === 'heart'
              ? '255,90,110'
              : p.k === 'shield'
                ? '120,210,255'
                : p.k === 'magnet'
                  ? '255,160,70'
                  : WEAPONS[p.k].glow;
          this.spawnBurst(KX, this.ky - 28, 12, burstColor);
          this.pushHud(true);
        }
      }

      for (let i = this.cns.length - 1; i >= 0; i--) {
        const c = this.cns[i];
        if (this.mag > 0 || this.dashTimer > 0) {
          const dx = KX - c.x;
          const dy = this.ky - 28 - c.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 290) {
            c.x += (dx / d) * 680 * dt;
            c.y += (dy / d) * 680 * dt;
          }
        }
        if (Math.abs(c.x - KX) < 28 && c.y > this.ky - hh - 16 && c.y < this.ky + 16) {
          this.cns.splice(i, 1);
          const gain = Math.round((c.v || 1) * diff.coinMult);
          this.coins += gain;
          if (c.v === 5) audio.gem();
          else audio.coin(this.coins);
          this.spawnBurst(c.x, c.y, 6, c.v === 5 ? '140,220,255' : '255,215,95');
        }
      }
    }

    // Parallax offsets
    const ratios = [0.04, 0.12, 0.5, 1, 0.15, 1.7];
    for (let i = 0; i < 6; i++) {
      this.off[i] = (this.off[i] + sp * ratios[i] * dt) % LW;
    }

    // Midground props
    this.propIn -= sp * 0.5 * dt;
    if (this.propIn <= 0) {
      this.propIn = R(420, 960);
      const pks: Prop['k'][] = ['lamp', 'sign', 'bus', 'fire'];
      this.props.push({k: pks[(Math.random() * pks.length) | 0], x: LOGICAL_W + 200});
    }
    for (const p of this.props) p.x -= sp * 0.5 * dt;
    this.props = this.props.filter((p) => p.x > -320);

    // Ambient crow flocks
    this.birdIn -= dt;
    if (this.birdIn <= 0) {
      this.birdIn = R(5, 11);
      const count = 3 + ((Math.random() * 4) | 0);
      const baseY = R(52, 168);
      for (let i = 0; i < count; i++) {
        this.birds.push({
          x: LOGICAL_W + 30 + i * R(28, 46),
          y: baseY + R(-16, 20) + i * 5,
          v: R(140, 215),
          p: R(0, Math.PI * 2),
          scale: R(0.85, 1.45),
          isLarge: Math.random() < 0.4,
        });
      }
    }
    for (const b of this.birds) b.x -= b.v * dt;
    this.birds = this.birds.filter((b) => b.x > -60);

    // Background apocalyptic zombie/creature horde
    this.creatureIn -= dt;
    if (this.creatureIn <= 0) {
      this.creatureIn = R(1.8, 3.8);
      const kinds: BgCreature['k'][] = ['walker', 'walker', 'crawler', 'stalker', 'beast'];
      this.bgCreatures.push({
        k: kinds[(Math.random() * kinds.length) | 0],
        x: LOGICAL_W + R(60, 140),
        speed: R(18, 48),
        phase: R(0, Math.PI * 2),
        scale: R(0.75, 1.18),
        depth: R(0.15, 0.95),
      });
    }
    for (const c of this.bgCreatures) {
      c.x -= (sp * 0.24 + c.speed) * dt;
      c.phase += dt * (c.k === 'beast' ? 7 : c.k === 'crawler' ? 5 : 3.2);
    }
    this.bgCreatures = this.bgCreatures.filter((c) => c.x > -120);

    // Weather particles
    const wv: Record<RoundConfig['weather'], [number, number]> = {
      ash: [-22, 36],
      rain: [-165, 720],
      ember: [-12, -74],
      snow: [-28, 44],
    };
    const [vx, vy] = wv[this.T.weather];
    for (const a of this.ash) {
      a.x += vx * (a.r / 1.4) * dt;
      a.y += vy * (this.T.weather === 'rain' ? 1 : a.r / 1.4) * dt;
      if (a.y > LOGICAL_H + 10 || a.y < -10 || a.x < -10) {
        a.x = R(0, LOGICAL_W) + 120;
        a.y = this.T.weather === 'ember' ? LOGICAL_H + 5 : -5;
      }
    }

    for (const p of this.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 200 * dt;
      p.l -= dt;
    }
    this.parts = this.parts.filter((p) => p.l > 0);

    this.nextFlash -= dt;
    if (this.nextFlash < 0) {
      this.flash = 1;
      this.nextFlash = R(9, 20);
      audio.thunder();
    }
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.shake = Math.max(0, this.shake - dt * 3);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3.2);
    this.attackImpulse = Math.max(0, this.attackImpulse - dt * 3.4);
    this.celebrateImpulse = Math.max(0, this.celebrateImpulse - dt * 1.9);
  }

  private tileLayer(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, o: number, y = 0): void {
    const x = -Math.floor(o % LW);
    ctx.drawImage(img, x, y);
    ctx.drawImage(img, x + LW, y);
  }

  private face3D(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    ct: string,
    cs: string
  ): void {
    const cx = x + w / 2;
    const dx = Math.max(-28, Math.min(28, (VPX - cx) * 0.06));
    const dy = -20;
    const b = y + h;
    g.fillStyle = ct;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w + dx, y + dy);
    g.lineTo(x + dx, y + dy);
    g.fill();
    g.fillStyle = cs;
    g.beginPath();
    if (dx >= 0) {
      g.moveTo(x + w, y);
      g.lineTo(x + w + dx, y + dy);
      g.lineTo(x + w + dx, b + dy);
      g.lineTo(x + w, b);
    } else {
      g.moveTo(x, y);
      g.lineTo(x + dx, y + dy);
      g.lineTo(x + dx, b + dy);
      g.lineTo(x, b);
    }
    g.fill();
  }

  private drawBgCreature(g: CanvasRenderingContext2D, c: BgCreature, nightFactor: number): void {
    const yBase = GY - 54;
    const eyeGlowAlpha = 0.25 + nightFactor * 0.65;
    g.save();
    g.translate(c.x, yBase);
    g.scale(c.scale, c.scale);
    g.globalAlpha = 0.36 + c.depth * 0.3;
    g.fillStyle = '#0c0608';
    g.strokeStyle = '#0c0608';
    g.lineCap = 'round';

    const sway = Math.sin(c.phase);

    if (c.k === 'walker') {
      // Legs
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-4, -22);
      g.lineTo(-4 + sway * 6, 0);
      g.moveTo(4, -22);
      g.lineTo(4 - sway * 6, 0);
      g.stroke();
      // Hunched torso
      g.beginPath();
      g.ellipse(0, -34, 9, 14, -0.22, 0, Math.PI * 2);
      g.fill();
      // Head
      g.beginPath();
      g.arc(-5, -51 + sway * 1.5, 6.5, 0, Math.PI * 2);
      g.fill();
      // Outstretched zombie arms
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(-4, -40);
      g.lineTo(-22, -37 + sway * 4);
      g.moveTo(-2, -36);
      g.lineTo(-18, -31 - sway * 3);
      g.stroke();
      // Glowing eye
      g.fillStyle = `rgba(175,255,140,${eyeGlowAlpha})`;
      g.fillRect(-9, -53 + sway * 1.5, 2.5, 2);
    } else if (c.k === 'crawler') {
      g.beginPath();
      g.ellipse(0, -10, 14, 7, 0.1, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(-13, -15 + sway * 2, 5.5, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-8, -10);
      g.lineTo(-18 - sway * 5, 0);
      g.moveTo(8, -10);
      g.lineTo(14 + sway * 5, 0);
      g.stroke();
      g.fillStyle = `rgba(255,210,95,${eyeGlowAlpha})`;
      g.fillRect(-16, -16 + sway * 2, 2.5, 2);
    } else if (c.k === 'stalker') {
      // Towering gaunt apocalyptic silhouette in the fog
      g.lineWidth = 4.5;
      g.beginPath();
      g.moveTo(-5, -48);
      g.lineTo(-8 + sway * 4, 0);
      g.moveTo(5, -48);
      g.lineTo(8 - sway * 4, 0);
      g.stroke();
      g.beginPath();
      g.moveTo(-11, -46);
      g.lineTo(10, -46);
      g.lineTo(14, -84);
      g.lineTo(-14, -84);
      g.closePath();
      g.fill();
      // Jagged antlers / debris silhouette
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-6, -98);
      g.lineTo(-14, -116);
      g.moveTo(6, -98);
      g.lineTo(15, -114);
      g.stroke();
      g.beginPath();
      g.arc(0, -93, 7, 0, Math.PI * 2);
      g.fill();
      // Glowing twin stalker eyes
      g.fillStyle = `rgba(255,105,80,${eyeGlowAlpha})`;
      g.fillRect(-4, -95, 2.5, 2.5);
      g.fillRect(2, -95, 2.5, 2.5);
    } else {
      // Shadow beast / hound
      g.beginPath();
      g.ellipse(0, -16, 17, 7, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(-16, -21 + sway * 2, 6, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(-10, -13);
      g.lineTo(-14 + sway * 7, 0);
      g.moveTo(10, -13);
      g.lineTo(14 - sway * 7, 0);
      g.stroke();
      g.fillStyle = `rgba(255,130,60,${eyeGlowAlpha})`;
      g.fillRect(-20, -22 + sway * 2, 2.4, 2);
    }

    g.restore();
  }

  private drawCheckpointPost(g: CanvasRenderingContext2D, cp: CheckpointMarker): void {
    const x = cp.x;
    if (x < -120 || x > LOGICAL_W + 120) return;

    g.save();
    // Weathered iron signal arch post rising behind road edge
    const postTop = GY - 154;
    g.fillStyle = '#181012';
    g.fillRect(x - 4, postTop, 8, 154);
    g.fillRect(x - 4, postTop + 6, 46, 5);
    // Decorative bracket
    g.strokeStyle = '#181012';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x + 4, postTop + 34);
    g.quadraticCurveTo(x + 18, postTop + 14, x + 32, postTop + 10);
    g.stroke();

    // Banner / ribbon hanging on post
    const flutter = Math.sin(this.t * 0.008 + cp.index) * 5;
    g.fillStyle = cp.reached ? '#e0873a' : '#5e2c26';
    g.beginPath();
    g.moveTo(x - 4, postTop + 18);
    g.lineTo(x - 32 + flutter, postTop + 22);
    g.lineTo(x - 24 + flutter, postTop + 44);
    g.lineTo(x - 4, postTop + 40);
    g.closePath();
    g.fill();

    // Lantern housing
    const lx = x + 38;
    const ly = postTop + 24;
    g.fillStyle = '#241a18';
    g.fillRect(lx - 10, ly - 10, 20, 24);
    g.strokeStyle = cp.reached ? '#ffcf6e' : '#5a4236';
    g.lineWidth = 1.8;
    g.strokeRect(lx - 10, ly - 10, 20, 24);

    // Warm flame/glow
    const pulse = 0.85 + Math.sin(this.t * 0.012) * 0.15;
    const rad = cp.reached ? 95 + cp.igniteFlash * 110 : 40;
    const gl = g.createRadialGradient(lx, ly, 3, lx, ly, rad);
    if (cp.reached) {
      gl.addColorStop(0, `rgba(255,220,120,${0.85 * pulse})`);
      gl.addColorStop(0.35, `rgba(255,150,55,${0.32 * pulse})`);
      gl.addColorStop(1, 'rgba(255,120,30,0)');
    } else {
      gl.addColorStop(0, 'rgba(255,170,80,0.45)');
      gl.addColorStop(1, 'rgba(255,100,30,0)');
    }
    g.fillStyle = gl;
    g.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);

    // Core lamp flame
    g.fillStyle = cp.reached ? '#fff0b0' : '#ff9a4a';
    g.beginPath();
    g.arc(lx, ly + 2, cp.reached ? 6 : 3.5, 0, Math.PI * 2);
    g.fill();

    // Subtle ground beacon line
    g.fillStyle = cp.reached ? 'rgba(255,200,100,0.45)' : 'rgba(255,140,70,0.18)';
    g.fillRect(x - 2, GY - 2, 4, 34);

    // Small serif label
    g.font = `italic 500 14px ${SERIF}`;
    g.textAlign = 'center';
    g.fillStyle = cp.reached ? '#ffe09c' : 'rgba(232,205,184,0.65)';
    g.fillText(`CP ${cp.index + 1}`, x + 16, postTop - 8);
    g.restore();
  }

  private drawObstacle(g: CanvasRenderingContext2D, o: Obstacle, nightFactor: number): void {
    const x = o.x;
    const w = o.w;
    const h = o.h;
    const y = GY - h;
    const eyeGlow = 0.72 + nightFactor * 0.28;
    g.save();

    if (o.k === 'zombie') {
      const sway = Math.sin(o.anim);
      // Tattered legs
      g.strokeStyle = '#181416';
      g.lineWidth = 7;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + 16, GY - 28);
      g.lineTo(x + 12 + sway * 6, GY);
      g.moveTo(x + 28, GY - 28);
      g.lineTo(x + 30 - sway * 6, GY);
      g.stroke();
      // Ragged coat torso
      g.fillStyle = '#2b2f2d';
      g.beginPath();
      g.moveTo(x + 10, GY - 24);
      g.lineTo(x + 34, GY - 24);
      g.lineTo(x + 36, GY - 54);
      g.lineTo(x + 12, GY - 56);
      g.closePath();
      g.fill();
      g.fillStyle = '#3d4d42';
      g.fillRect(x + 12, GY - 54, 10, 22);
      // Rim highlight along head/shoulders
      g.fillStyle = this.T.rim;
      g.fillRect(x + 10, GY - 56, 26, 2.5);
      // Outstretched zombie arms
      g.strokeStyle = '#6c7a62';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x + 14, GY - 48);
      g.lineTo(x - 6, GY - 44 + sway * 4);
      g.moveTo(x + 16, GY - 44);
      g.lineTo(x - 2, GY - 37 - sway * 3);
      g.stroke();
      // Head
      g.fillStyle = '#6f7e66';
      g.beginPath();
      g.arc(x + 18, GY - 63 + sway * 1.5, 10, 0, Math.PI * 2);
      g.fill();
      // Hair/hood shadow
      g.fillStyle = '#191416';
      g.beginPath();
      g.arc(x + 21, GY - 66 + sway * 1.5, 9, -Math.PI * 0.6, Math.PI * 0.5);
      g.fill();
      // Glowing undead eyes
      g.save();
      g.shadowColor = '#a8ff78';
      g.shadowBlur = 9;
      g.fillStyle = `rgba(195,255,140,${eyeGlow})`;
      g.fillRect(x + 11, GY - 66 + sway * 1.5, 4, 3);
      g.restore();
    } else if (o.k === 'ghoul') {
      const bob = Math.sin(o.anim * 1.2) * 3;
      // Low crouched mutant crawler
      g.fillStyle = '#2a2224';
      g.beginPath();
      g.ellipse(x + 30, GY - 22 + bob * 0.5, 22, 13, 0.14, 0, Math.PI * 2);
      g.fill();
      // Spine ridges
      g.fillStyle = '#4f3d3c';
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(x + 22 + i * 10, GY - 32);
        g.lineTo(x + 27 + i * 10, GY - 40);
        g.lineTo(x + 32 + i * 10, GY - 31);
        g.fill();
      }
      // Head lunging forward
      g.fillStyle = '#625652';
      g.beginPath();
      g.arc(x + 10, GY - 26 + bob, 9.5, 0, Math.PI * 2);
      g.fill();
      // Claws
      g.strokeStyle = '#625652';
      g.lineWidth = 4.5;
      g.beginPath();
      g.moveTo(x + 16, GY - 16);
      g.lineTo(x + 4 - Math.sin(o.anim) * 8, GY);
      g.moveTo(x + 40, GY - 16);
      g.lineTo(x + 46 + Math.sin(o.anim) * 8, GY);
      g.stroke();
      // Glowing amber eyes
      g.save();
      g.shadowColor = '#ffbe4a';
      g.shadowBlur = 8;
      g.fillStyle = `rgba(255,215,105,${eyeGlow})`;
      g.fillRect(x + 4, GY - 28 + bob, 4, 3);
      g.restore();
    } else if (o.k === 'raider') {
      const sway = Math.sin(o.anim * 0.8);
      // Heavy boots/legs
      g.strokeStyle = '#1d1212';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(x + 16, GY - 30);
      g.lineTo(x + 14 + sway * 4, GY);
      g.moveTo(x + 30, GY - 30);
      g.lineTo(x + 32 - sway * 4, GY);
      g.stroke();
      // Armored cloak
      g.fillStyle = '#3b1e1b';
      g.beginPath();
      g.moveTo(x + 8, GY - 22);
      g.lineTo(x + 38, GY - 22);
      g.lineTo(x + 34, GY - 60);
      g.lineTo(x + 12, GY - 60);
      g.closePath();
      g.fill();
      // Shoulder pauldron
      g.fillStyle = '#5c423a';
      g.beginPath();
      g.arc(x + 12, GY - 54, 9, 0, Math.PI * 2);
      g.fill();
      // Helmet / gas mask
      g.fillStyle = '#241c1a';
      g.beginPath();
      g.arc(x + 22, GY - 67, 10, 0, Math.PI * 2);
      g.fill();
      // Visor glow
      g.save();
      g.shadowColor = '#ff6a30';
      g.shadowBlur = 8;
      g.fillStyle = '#ff8a42';
      g.fillRect(x + 14, GY - 69, 9, 3.5);
      g.restore();
      // Burning torch / spiked pole held forward
      g.strokeStyle = '#2d1e18';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x + 14, GY - 48);
      g.lineTo(x - 8, GY - 74);
      g.stroke();
      const tGlow = g.createRadialGradient(x - 8, GY - 78, 2, x - 8, GY - 78, 56);
      tGlow.addColorStop(0, 'rgba(255,190,90,0.65)');
      tGlow.addColorStop(1, 'rgba(255,90,30,0)');
      g.fillStyle = tGlow;
      g.fillRect(x - 64, GY - 134, 112, 112);
      g.fillStyle = '#ffe590';
      g.beginPath();
      g.ellipse(x - 8, GY - 78 + Math.sin(this.t * 0.03) * 2, 5, 9, -0.15, 0, Math.PI * 2);
      g.fill();
    } else if (o.k === 'scarecrow') {
      const flutter = Math.sin(this.t * 0.008 + o.anim) * 4;
      // Central timber post
      g.fillStyle = '#261812';
      g.fillRect(x + 24, GY - 82, 6, 82);
      // Crossbeam
      g.fillRect(x + 4, GY - 58, 46, 5);
      // Tattered cloak
      g.fillStyle = '#38221e';
      g.beginPath();
      g.moveTo(x + 10, GY - 56);
      g.lineTo(x + 44, GY - 56);
      g.lineTo(x + 50 + flutter, GY - 16);
      g.lineTo(x + 6 + flutter, GY - 16);
      g.closePath();
      g.fill();
      // Skull / burlap head
      g.fillStyle = '#c4a886';
      g.beginPath();
      g.arc(x + 27, GY - 72, 10, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#120a08';
      g.fillRect(x + 22, GY - 74, 3.5, 3.5);
      g.fillRect(x + 29, GY - 74, 3.5, 3.5);
      // Hanging lantern on left arm
      g.strokeStyle = '#1a1210';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x + 8, GY - 53);
      g.lineTo(x + 8, GY - 40);
      g.stroke();
      const lg = g.createRadialGradient(x + 8, GY - 38, 1, x + 8, GY - 38, 38);
      lg.addColorStop(0, 'rgba(255,205,95,0.6)');
      lg.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = lg;
      g.fillRect(x - 30, GY - 76, 76, 76);
      g.fillStyle = '#ffe59c';
      g.fillRect(x + 5, GY - 42, 6, 8);
    } else if (o.k === 'hound') {
      const gallop = Math.sin(o.anim);
      // Legs
      g.strokeStyle = '#161112';
      g.lineWidth = 4.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + 14, GY - 18);
      g.lineTo(x + 6 + gallop * 12, GY);
      g.moveTo(x + 22, GY - 18);
      g.lineTo(x + 28 - gallop * 10, GY);
      g.moveTo(x + 42, GY - 18);
      g.lineTo(x + 38 - gallop * 12, GY);
      g.moveTo(x + 50, GY - 18);
      g.lineTo(x + 58 + gallop * 10, GY);
      g.stroke();
      // Gaunt muscular body
      g.fillStyle = '#241b1c';
      g.beginPath();
      g.ellipse(x + 32, GY - 24, 22, 9.5, -0.08, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = this.T.rim;
      g.fillRect(x + 14, GY - 33, 34, 2);
      // Head & jaws
      g.fillStyle = '#2e2222';
      g.beginPath();
      g.ellipse(x + 8, GY - 30, 11, 7.5, 0.15, 0, Math.PI * 2);
      g.fill();
      // Pointed ears
      g.beginPath();
      g.moveTo(x + 10, GY - 36);
      g.lineTo(x + 15, GY - 46);
      g.lineTo(x + 18, GY - 34);
      g.fill();
      // Glowing red eyes
      g.save();
      g.shadowColor = '#ff4030';
      g.shadowBlur = 9;
      g.fillStyle = '#ff5242';
      g.fillRect(x + 2, GY - 32, 3.5, 3);
      g.restore();
    } else if (o.k === 'crow') {
      const cy = GY - 46 + Math.sin(this.t * 0.012 + o.anim) * 4;
      const flap = Math.sin(this.t * 0.032 + o.anim);
      g.fillStyle = '#090507';
      // Tail feathers
      g.beginPath();
      g.moveTo(x + 34, cy);
      g.lineTo(x + 52, cy - 6);
      g.lineTo(x + 48, cy + 5);
      g.closePath();
      g.fill();
      // Body & head
      g.beginPath();
      g.ellipse(x + 24, cy, 15, 8.5, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(x + 8, cy - 3, 6.5, 0, Math.PI * 2);
      g.fill();
      // Sharp beak
      g.fillStyle = '#383032';
      g.beginPath();
      g.moveTo(x + 3, cy - 4);
      g.lineTo(x - 10, cy - 1);
      g.lineTo(x + 3, cy + 2);
      g.closePath();
      g.fill();
      // Sweeping dark wings
      g.fillStyle = '#0c070a';
      g.beginPath();
      g.moveTo(x + 16, cy - 2);
      g.quadraticCurveTo(x + 24, cy - 26 * flap - 8, x + 40, cy - 4);
      g.lineTo(x + 28, cy + 3);
      g.closePath();
      g.fill();
      // Glowing eye
      g.save();
      g.shadowColor = '#ff4a3a';
      g.shadowBlur = 7;
      g.fillStyle = '#ff5242';
      g.fillRect(x + 5, cy - 5, 3, 2.6);
      g.restore();
    } else if (o.k === 'shrieker') {
      const cy = GY - 54 + Math.sin(this.t * 0.014 + o.anim) * 5;
      const flap = Math.sin(this.t * 0.036 + o.anim);
      g.fillStyle = '#180d14';
      // Wide bat-like leathery wings
      g.beginPath();
      g.moveTo(x + 26, cy);
      g.quadraticCurveTo(x + 16, cy - 30 * flap - 10, x + 52, cy - 12 * flap);
      g.lineTo(x + 42, cy + 6);
      g.lineTo(x + 30, cy - 2);
      g.closePath();
      g.fill();
      g.beginPath();
      g.ellipse(x + 26, cy, 12, 9, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(x + 10, cy - 2, 7.5, 0, Math.PI * 2);
      g.fill();
      // Pale glowing eyes
      g.save();
      g.shadowColor = '#9eeeff';
      g.shadowBlur = 8;
      g.fillStyle = '#ccf7ff';
      g.fillRect(x + 5, cy - 5, 3.2, 2.8);
      g.restore();
    } else if (o.k === 'drone') {
      const dy = GY - 76 + Math.sin(this.t * 0.009 + o.anim) * 4;
      // Searchlight cone beneath drone (slide cue!)
      g.save();
      g.globalCompositeOperation = 'lighter';
      const sg = g.createLinearGradient(x + w / 2, dy + 16, x + w / 2, GY);
      sg.addColorStop(0, 'rgba(255,65,45,0.34)');
      sg.addColorStop(1, 'rgba(255,45,35,0)');
      g.fillStyle = sg;
      g.beginPath();
      g.moveTo(x + w / 2 - 10, dy + 16);
      g.lineTo(x + w / 2 + 10, dy + 16);
      g.lineTo(x + w / 2 + 48, GY);
      g.lineTo(x + w / 2 - 48, GY);
      g.closePath();
      g.fill();
      g.restore();

      // Chassis
      g.fillStyle = '#262428';
      g.beginPath();
      g.roundRect(x + 10, dy - 16, w - 20, 26, 8);
      g.fill();
      g.fillStyle = this.T.rim;
      g.fillRect(x + 14, dy - 16, w - 28, 2);
      // Side rotor fins
      g.fillStyle = '#141214';
      g.fillRect(x, dy - 8, 12, 8);
      g.fillRect(x + w - 12, dy - 8, 12, 8);
      // Red scanner eye
      g.save();
      g.shadowColor = '#ff4030';
      g.shadowBlur = 10;
      g.fillStyle = '#ff4838';
      g.beginPath();
      g.arc(x + w / 2, dy + 6, 5, 0, Math.PI * 2);
      g.fill();
      g.restore();
    } else if (o.k === 'crate') {
      this.face3D(g, x, y, w, h, '#7a5430', '#33200f');
      const gr = g.createLinearGradient(x, y, x, GY);
      gr.addColorStop(0, '#5a3a22');
      gr.addColorStop(1, '#2a1a0e');
      g.fillStyle = gr;
      g.fillRect(x, y, w, h);
      g.strokeStyle = '#150b05';
      g.lineWidth = 3;
      g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + w, GY);
      g.moveTo(x + w, y);
      g.lineTo(x, GY);
      g.stroke();
      g.fillStyle = this.T.rim;
      g.fillRect(x, y, w, 2.5);
    } else if (o.k === 'barrel') {
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, '#2a1210');
      gr.addColorStop(0.35, '#7a3b22');
      gr.addColorStop(1, '#1c0b09');
      g.fillStyle = gr;
      g.beginPath();
      g.roundRect(x, y + 8, w, h - 8, 5);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(x, y + 24, w, 4);
      g.fillRect(x, GY - 22, w, 4);
      const glow = g.createRadialGradient(x + w / 2, y, 4, x + w / 2, y, 120);
      glow.addColorStop(0, 'rgba(255,140,50,0.34)');
      glow.addColorStop(1, 'rgba(255,100,30,0)');
      g.fillStyle = glow;
      g.fillRect(x - 120, y - 120, w + 240, 240);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const fh = R(24, 42) - i * 6;
        const fw = 22 - i * 5;
        const fg = g.createRadialGradient(x + w / 2, y + 6, 2, x + w / 2, y - fh / 2, fh);
        fg.addColorStop(0, ['#fff2b0', '#ffb347', '#ff5a1f'][i]);
        fg.addColorStop(1, 'rgba(255,60,0,0)');
        g.fillStyle = fg;
        g.beginPath();
        g.ellipse(x + w / 2 + R(-3, 3), y - fh * 0.35, fw / 2, fh / 1.4, 0, 0, Math.PI * 2);
        g.fill();
      }
    } else if (o.k === 'car') {
      this.face3D(g, x + 4, y + 30, w - 8, GY - 14 - y - 30, '#6a3d30', '#241210');
      g.fillStyle = '#1c1214';
      g.beginPath();
      g.roundRect(x, y + 24, w, h - 34, 8);
      g.fill();
      const gr = g.createLinearGradient(0, y, 0, GY);
      gr.addColorStop(0, '#4a2a22');
      gr.addColorStop(1, '#140b0a');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x + 4, y + 34);
      g.lineTo(x + 30, y + 34);
      g.lineTo(x + 52, y + 4);
      g.lineTo(x + w - 52, y + 4);
      g.lineTo(x + w - 22, y + 34);
      g.lineTo(x + w - 4, y + 34);
      g.lineTo(x + w - 4, GY - 14);
      g.lineTo(x + 4, GY - 14);
      g.fill();
      g.fillStyle = '#0a0506';
      g.beginPath();
      g.moveTo(x + 58, y + 12);
      g.lineTo(x + w - 58, y + 12);
      g.lineTo(x + w - 34, y + 34);
      g.lineTo(x + 38, y + 34);
      g.fill();
      g.fillStyle = 'rgba(160,70,30,0.5)';
      g.fillRect(x + 10, y + 44, 30, 8);
      g.fillRect(x + w - 70, y + 50, 40, 6);
      g.fillStyle = this.T.rim;
      g.fillRect(x + 52, y + 4, w - 104, 2);
      for (const wx of [x + 34, x + w - 34]) {
        g.fillStyle = '#050303';
        g.beginPath();
        g.arc(wx, GY - 14, 16, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#2a2023';
        g.beginPath();
        g.arc(wx, GY - 14, 7, 0, Math.PI * 2);
        g.fill();
      }
    } else if (o.k === 'wire') {
      g.fillStyle = '#1a100c';
      g.fillRect(x, GY - 46, 6, 46);
      g.fillRect(x + w - 6, GY - 46, 6, 46);
      g.strokeStyle = '#8a8f93';
      g.lineWidth = 1.6;
      for (const yy of [GY - 34, GY - 14]) {
        g.beginPath();
        g.moveTo(x, yy);
        for (let i = 0; i <= w; i += 10) {
          g.lineTo(x + i, yy + ((i / 10) % 2 ? -5 : 5));
        }
        g.stroke();
      }
      g.lineWidth = 1;
      for (let i = 6; i < w; i += 14) {
        g.beginPath();
        g.moveTo(x + i, GY - 40);
        g.lineTo(x + i + 5, GY - 30);
        g.moveTo(x + i + 5, GY - 40);
        g.lineTo(x + i, GY - 30);
        g.stroke();
      }
    } else if (o.k === 'pipe') {
      const by = GY - 58;
      g.strokeStyle = '#0d0808';
      g.lineWidth = 3;
      for (const cx of [x + 14, x + w - 14]) {
        g.beginPath();
        g.moveTo(cx, 0);
        g.lineTo(cx, by - 4);
        g.stroke();
        for (let yy = 0; yy < by; yy += 12) {
          g.beginPath();
          g.ellipse(cx, yy, 3, 5, 0, 0, Math.PI * 2);
          g.stroke();
        }
      }
      this.face3D(g, x - 6, by - 22, w + 12, 22, '#7a5446', '#2a1612');
      const gr = g.createLinearGradient(0, by - 22, 0, by);
      gr.addColorStop(0, '#5c3b30');
      gr.addColorStop(1, '#1a0d0a');
      g.fillStyle = gr;
      g.beginPath();
      g.roundRect(x - 6, by - 22, w + 12, 22, 4);
      g.fill();
      g.fillStyle = this.T.rim;
      g.fillRect(x - 4, by - 22, w + 8, 2);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      for (let i = 0; i < w; i += 24) g.fillRect(x + i, by - 22, 3, 22);
    } else if (o.k === 'cone') {
      g.fillStyle = '#d9531e';
      g.beginPath();
      g.moveTo(x + 4, GY);
      g.lineTo(x + w / 2, y);
      g.lineTo(x + w - 4, GY);
      g.fill();
      g.fillStyle = '#eee';
      g.fillRect(x + 9, y + 16, w - 18, 6);
      g.fillStyle = '#222';
      g.fillRect(x, GY - 5, w, 5);
    } else if (o.k === 'tire') {
      for (let i = 0; i < 3; i++) {
        const ty = GY - (i + 1) * 21;
        g.fillStyle = '#121010';
        g.beginPath();
        g.roundRect(x, ty, w, 21, 9);
        g.fill();
        g.fillStyle = '#2a2424';
        g.fillRect(x + 8, ty + 4, w - 16, 4);
      }
      g.fillStyle = this.T.rim;
      g.fillRect(x + 6, GY - 63, w - 12, 2);
    } else if (o.k === 'dumpster') {
      this.face3D(g, x, y + 10, w, h - 10, '#3f6a44', '#1a2a1a');
      g.fillStyle = '#2f5a3c';
      g.fillRect(x, y + 10, w, h - 10);
      g.fillStyle = '#1c3a26';
      g.fillRect(x, y + 10, w, 10);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (let i = 20; i < w; i += 26) g.fillRect(x + i, y + 22, 3, h - 22);
      g.fillStyle = '#111';
      g.fillRect(x + 10, GY - 8, 10, 8);
      g.fillRect(x + w - 20, GY - 8, 10, 8);
      g.fillStyle = this.T.rim;
      g.fillRect(x, y + 10, w, 2);
    } else if (o.k === 'barricade') {
      g.fillStyle = '#222';
      g.fillRect(x + 8, GY - 58, 6, 58);
      g.fillRect(x + w - 14, GY - 58, 6, 58);
      for (const yy of [GY - 56, GY - 34]) {
        g.fillStyle = '#e8e0d0';
        g.fillRect(x, yy, w, 18);
        g.save();
        g.beginPath();
        g.rect(x, yy, w, 18);
        g.clip();
        g.fillStyle = '#c4352a';
        for (let i = -18; i < w; i += 28) {
          g.beginPath();
          g.moveTo(x + i, yy + 18);
          g.lineTo(x + i + 14, yy + 18);
          g.lineTo(x + i + 32, yy);
          g.lineTo(x + i + 18, yy);
          g.fill();
        }
        g.restore();
      }
    } else if (o.k === 'shutter') {
      const by = GY - 32;
      g.fillStyle = '#1a1514';
      g.fillRect(x - 8, 0, 8, GY);
      g.fillRect(x + w, 0, 8, GY);
      for (let yy = by - 8, i = 0; yy > 0; yy -= 14, i++) {
        g.fillStyle = i % 2 ? '#4a4442' : '#3a3534';
        g.fillRect(x, yy, w, 12);
      }
      g.fillStyle = '#6a625e';
      g.fillRect(x, by - 8, w, 10);
      g.fillStyle = this.T.rim;
      g.fillRect(x, by - 8, w, 2);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(x, by + 2, w, 6);
    } else if (o.k === 'pit') {
      const gr = g.createLinearGradient(0, GY, 0, LOGICAL_H);
      gr.addColorStop(0, '#000');
      gr.addColorStop(0.7, '#14060a');
      gr.addColorStop(1, '#7a2412');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x, GY);
      for (let i = 0; i <= w; i += 16) {
        g.lineTo(x + i, GY + (i % 32 ? 8 : 0));
      }
      g.lineTo(x + w, LOGICAL_H);
      g.lineTo(x, LOGICAL_H);
      g.fill();
    }

    g.restore();
  }

  private drawProp(g: CanvasRenderingContext2D, p: Prop): void {
    const x = p.x;
    const b = GY - 50;
    g.save();
    if (p.k === 'lamp') {
      g.fillStyle = this.T.tree;
      g.fillRect(x, b - 200, 7, 200);
      g.fillRect(x - 4, b - 200, 40, 6);
      const fl = Math.random() < 0.04 ? 0.25 : 1;
      g.globalCompositeOperation = 'lighter';
      const lg = g.createRadialGradient(x + 30, b - 190, 2, x + 30, b - 120, 132);
      lg.addColorStop(0, `rgba(255,220,150,${0.55 * fl})`);
      lg.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(x + 24, b - 194);
      g.lineTo(x + 112, b);
      g.lineTo(x - 52, b);
      g.fill();
    } else if (p.k === 'sign') {
      g.fillStyle = this.T.tree;
      g.fillRect(x, b - 130, 7, 130);
      g.translate(x + 3, b - 120);
      g.rotate(-0.08);
      g.fillStyle = '#1b1213';
      g.fillRect(-60, -34, 120, 62);
      g.fillStyle = this.T.win;
      g.font = `600 26px ${SERIF}`;
      g.textAlign = 'center';
      g.fillText(this.T.signText, 0, 6);
    } else if (p.k === 'bus') {
      g.fillStyle = '#0c0708';
      g.beginPath();
      g.roundRect(x, b - 84, 250, 80, 8);
      g.fill();
      g.fillStyle = this.T.win;
      g.globalAlpha = 0.5;
      for (let i = 0; i < 6; i++) g.fillRect(x + 14 + i * 38, b - 70, 26, 22);
      g.globalAlpha = 1;
      g.fillStyle = '#000';
      g.beginPath();
      g.arc(x + 50, b - 4, 15, 0, Math.PI * 2);
      g.arc(x + 200, b - 4, 15, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = '#0a0506';
      g.fillRect(x, b - 30, 34, 30);
      g.globalCompositeOperation = 'lighter';
      const fg = g.createRadialGradient(x + 17, b - 34, 2, x + 17, b - 40, 74);
      fg.addColorStop(0, 'rgba(255,170,70,0.82)');
      fg.addColorStop(1, 'rgba(255,90,30,0)');
      g.fillStyle = fg;
      g.fillRect(x - 60, b - 110, 160, 130);
    }
    g.restore();
  }

  private drawCoin(g: CanvasRenderingContext2D, c: Coin): void {
    const s = Math.abs(Math.cos(this.t * 0.005 + c.p));
    const bob = Math.sin(this.t * 0.004 + c.p) * 3;
    const gl = g.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, 22);
    gl.addColorStop(0, c.v === 5 ? 'rgba(130,220,255,0.42)' : 'rgba(255,200,80,0.35)');
    gl.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = gl;
    g.fillRect(c.x - 22, c.y + bob - 22, 44, 44);
    const gm = c.v === 5;
    const cg = g.createLinearGradient(c.x - 9, 0, c.x + 9, 0);
    cg.addColorStop(0, gm ? '#1a4a8a' : '#8a5a10');
    cg.addColorStop(0.5, gm ? '#8fd8ff' : '#ffe27a');
    cg.addColorStop(1, gm ? '#2a6ac0' : '#a8701a');
    g.fillStyle = cg;
    g.beginPath();
    g.ellipse(c.x, c.y + bob, Math.max(2, 9 * s), 10, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = gm ? '#123868' : '#5a3a08';
    g.lineWidth = 1.5;
    g.stroke();
  }

  private drawObstacleLighting(
    g: CanvasRenderingContext2D,
    o: Obstacle,
    sunX: number,
    rimColorStr: string,
    nightFactor: number,
    includeBounce = true
  ): void {
    if (o.k === 'pit') return;
    const x = o.x;
    const w = o.w;
    const h = o.h;
    const cx = x + w / 2;
    const lightFromRight = sunX >= cx;
    const edgeX = lightFromRight ? x + w - 2 : x;

    g.save();
    if (includeBounce) {
      // Subtle road light reflection / bounce directly beneath each barrier
      const bounceRad = Math.max(30, w * 0.85);
      const groundY =
        o.k === 'pipe' ||
        o.k === 'shutter' ||
        o.k === 'drone' ||
        o.k === 'crow' ||
        o.k === 'shrieker'
          ? GY - 18
          : GY + 4;
      const bounceAlpha = Math.min(
        0.95,
        o.k === 'barrel' || o.k === 'raider' || o.k === 'scarecrow'
          ? 0.28
          : 0.1 + nightFactor * 0.08 + this.flash * 0.22
      );
      const bg = g.createRadialGradient(cx, groundY, 2, cx, groundY, bounceRad);
      bg.addColorStop(
        0,
        this.flash > 0.2
          ? `rgba(225,240,255,${bounceAlpha})`
          : rimColorStr.replace(/[\d.]+\)$/, `${bounceAlpha})`)
      );
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = bg;
      g.fillRect(
        cx - bounceRad,
        groundY - bounceRad * 0.35,
        bounceRad * 2,
        bounceRad * 0.7
      );
    }

    // Directional edge rim highlight reacting to sun/moon side AND lightning flashes
    const isOverhead =
      o.k === 'pipe' ||
      o.k === 'shutter' ||
      o.k === 'drone' ||
      o.k === 'crow' ||
      o.k === 'shrieker';
    if (!isOverhead && h > 0) {
      const topY = GY - h;
      const flashAlpha = Math.min(1, 0.55 + this.flash * 0.4);
      const rimGlow =
        this.flash > 0.2 ? `rgba(235,245,255,${flashAlpha})` : rimColorStr;
      g.fillStyle = rimGlow;
      // Crisp top highlight bar
      g.globalAlpha = Math.min(1, 0.55 + nightFactor * 0.25 + this.flash * 0.4);
      g.fillRect(x + 2, topY, Math.max(8, w - 4), 2.5);
      // Directional vertical rim edge toward the sky light source
      g.globalAlpha = Math.min(1, 0.35 + nightFactor * 0.25 + this.flash * 0.45);
      g.fillRect(edgeX, topY, 2.5, h);
    } else if (o.k === 'pipe') {
      g.fillStyle = this.flash > 0.2 ? 'rgba(235,245,255,0.85)' : rimColorStr;
      g.globalAlpha = 0.75;
      g.fillRect(x - 4, GY - 80, w + 8, 2.5);
    } else if (o.k === 'shutter') {
      g.fillStyle = this.flash > 0.2 ? 'rgba(235,245,255,0.85)' : rimColorStr;
      g.globalAlpha = 0.85;
      g.fillRect(x, GY - 34, w, 2.5);
    } else if (o.k === 'crow' || o.k === 'shrieker' || o.k === 'drone') {
      g.fillStyle = this.flash > 0.2 ? 'rgba(235,245,255,0.8)' : rimColorStr;
      g.globalAlpha = 0.65;
      g.fillRect(
        x + 6,
        o.k === 'drone' ? GY - 92 : o.k === 'shrieker' ? GY - 65 : GY - 55,
        w - 12,
        2
      );
    }
    g.restore();
  }

  private drawPowerUp(g: CanvasRenderingContext2D, p: PowerUp): void {
    const y = p.y + Math.sin(this.t * 0.005 + p.x) * 4;
    const isWeapon = p.k === 'bolt' || p.k === 'howl' || p.k === 'dash';
    const col =
      p.k === 'heart'
        ? '255,70,90'
        : p.k === 'shield'
          ? '110,190,255'
          : p.k === 'magnet'
            ? '255,120,60'
            : WEAPONS[p.k].glow;
    const gl = g.createRadialGradient(p.x, y, 2, p.x, y, isWeapon ? 42 : 36);
    gl.addColorStop(0, `rgba(${col},0.55)`);
    gl.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gl;
    g.fillRect(p.x - 42, y - 42, 84, 84);

    if (p.k === 'heart') {
      g.fillStyle = '#d42c38';
      g.beginPath();
      g.moveTo(p.x, y + 7);
      g.bezierCurveTo(p.x - 15, y - 6, p.x - 7, y - 16, p.x, y - 6);
      g.bezierCurveTo(p.x + 7, y - 16, p.x + 15, y - 6, p.x, y + 7);
      g.fill();
    } else if (p.k === 'shield') {
      g.fillStyle = '#5aa8e8';
      g.beginPath();
      g.moveTo(p.x - 12, y - 12);
      g.lineTo(p.x + 12, y - 12);
      g.lineTo(p.x + 10, y + 4);
      g.lineTo(p.x, y + 14);
      g.lineTo(p.x - 10, y + 4);
      g.fill();
      g.fillStyle = '#cfeaff';
      g.fillRect(p.x - 2, y - 9, 4, 16);
    } else if (p.k === 'magnet') {
      g.strokeStyle = '#e8602a';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(p.x, y, 10, 0, Math.PI);
      g.stroke();
      g.fillStyle = '#eee';
      g.fillRect(p.x - 13, y - 10, 6, 6);
      g.fillRect(p.x + 7, y - 10, 6, 6);
    } else if (p.k === 'bolt') {
      // Ember Bolt orb emblem
      g.fillStyle = '#ff9642';
      g.beginPath();
      g.arc(p.x, y, 11, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff0b8';
      g.beginPath();
      g.arc(p.x + 2, y - 2, 5.5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffd080';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(p.x - 18, y);
      g.lineTo(p.x - 11, y - 4);
      g.moveTo(p.x - 16, y + 5);
      g.lineTo(p.x - 10, y + 3);
      g.stroke();
    } else if (p.k === 'howl') {
      // Golden Claw Wave crescent emblem
      g.strokeStyle = '#ffe27a';
      g.lineWidth = 4;
      g.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.arc(p.x - 4 + i * 5, y, 11 - Math.abs(i) * 2, -Math.PI * 0.42, Math.PI * 0.42);
        g.stroke();
      }
    } else {
      // Ash Dash cyan chevron emblem
      g.strokeStyle = '#88e8ff';
      g.lineWidth = 3.5;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (const ox of [-5, 4]) {
        g.beginPath();
        g.moveTo(p.x + ox - 5, y - 9);
        g.lineTo(p.x + ox + 5, y);
        g.lineTo(p.x + ox - 5, y + 9);
        g.stroke();
      }
    }
  }

  private drawFallbackCat2D(g: CanvasRenderingContext2D): void {
    const breed = CAT_BREEDS.find((b) => b.id === this.catBreedId) || CAT_BREEDS[0];
    g.save();
    g.translate(this.showcaseMode ? LOGICAL_W * 0.5 : KX, this.showcaseMode ? GY - 24 : this.ky);
    if (this.inv > 0 && Math.floor(this.t / 90) % 2) g.globalAlpha = 0.45;
    if (this.showcaseMode) g.scale(1.5, 1.5);
    if (this.slideT > 0) g.scale(1.3, 0.52);
    g.fillStyle = breed.furBase;
    g.beginPath();
    g.ellipse(0, -26, 24, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(24, -36, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = breed.scarfColor;
    g.fillRect(10, -34, 10, 12);
    g.fillStyle = breed.eyeColor;
    g.beginPath();
    g.arc(29, -38, 3, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  private drawGround(g: CanvasRenderingContext2D, nightFactor: number): void {
    const gr = g.createLinearGradient(0, BK, 0, LOGICAL_H);
    gr.addColorStop(0, this.T.gr[0]);
    gr.addColorStop(0.2, this.T.gr[1]);
    gr.addColorStop(1, this.T.gr[2]);
    g.fillStyle = gr;
    g.fillRect(0, BK, LOGICAL_W, LOGICAL_H - BK);
    // Slightly darken road at midnight while keeping strong contrast
    if (nightFactor > 0.05) {
      g.fillStyle = `rgba(4,6,18,${nightFactor * 0.35})`;
      g.fillRect(0, BK, LOGICAL_W, LOGICAL_H - BK);
    }
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, BK, LOGICAL_W, 16);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(0, BK + 16, LOGICAL_W, 10);
    g.fillStyle = this.T.rim;
    g.fillRect(0, BK, LOGICAL_W, 2);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    const so = this.off[3] % 90;
    for (let x = -90 - so; x < LOGICAL_W + 90; x += 90) g.fillRect(x + 90, BK, 2, 16);

    const top = BK + 26;
    const f = (LOGICAL_H - top) / (LOGICAL_H - VPY);
    const sp = 200;
    const o = this.off[3] % sp;
    g.strokeStyle = 'rgba(0,0,0,0.36)';
    g.lineWidth = 1.5;
    for (let xb = -sp * 3 - o; xb < LOGICAL_W + sp * 3; xb += sp) {
      g.beginPath();
      g.moveTo(xb, LOGICAL_H);
      g.lineTo(xb + (VPX - xb) * f, top);
      g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    for (let k = 1; k < 6; k++) {
      const y = top + (LOGICAL_H - top) * Math.pow(k / 6, 1.7);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(LOGICAL_W, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.14)';
    const dz = this.off[3] % 140;
    for (let x = -140 - dz; x < LOGICAL_W + 140; x += 140) {
      g.fillRect(x + 140, GY + 50, 70, 5);
    }
  }

  private renderFrame(dt: number): void {
    const bg = this.bgCtx;
    const fg = this.fgCtx;
    const tod = this.computeTimeOfDay();

    const sx = this.shake ? R(-6, 6) * this.shake : 0;
    const sy = this.shake ? R(-4, 4) * this.shake : 0;
    const camBob = Math.sin(this.t * 0.003) * 1.8;

    // ===== 1. BACKGROUND CANVAS =====
    bg.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    bg.save();
    bg.translate(sx, sy + camBob);

    // Dynamic sky gradient interpolated by time-of-day
    const sg = bg.createLinearGradient(0, 0, 0, GY);
    sg.addColorStop(0, rgbStr(tod.sky[0]));
    sg.addColorStop(0.45, rgbStr(tod.sky[1]));
    sg.addColorStop(0.8, rgbStr(tod.sky[2]));
    sg.addColorStop(1, rgbStr(tod.sky[3]));
    bg.fillStyle = sg;
    bg.fillRect(-16, -16, LOGICAL_W + 32, LOGICAL_H + 32);

    // Twinkling stars in Twilight/Midnight
    if (tod.starAlpha > 0.03) {
      for (const st of this.stars) {
        const tw = 0.5 + 0.5 * Math.sin(this.t * 0.003 + st.p);
        bg.fillStyle = `rgba(235,244,255,${tod.starAlpha * tw * 0.85})`;
        bg.beginPath();
        bg.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        bg.fill();
      }
    }

    // Sun / Moon atmospheric glow arcing across sky
    const diskGlow = bg.createRadialGradient(
      tod.sunX,
      tod.sunY,
      10,
      tod.sunX,
      tod.sunY,
      tod.isMoon ? 165 : 230
    );
    diskGlow.addColorStop(0, rgbStr(tod.sunColor, 0.92));
    diskGlow.addColorStop(0.22, rgbStr(tod.sunColor, 0.36));
    diskGlow.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = diskGlow;
    bg.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Crisp crescent moon silhouette during night
    if (tod.isMoon && tod.moonAlpha > 0.05) {
      bg.save();
      bg.globalAlpha = tod.moonAlpha;
      bg.fillStyle = '#e8f1ff';
      bg.beginPath();
      bg.arc(tod.sunX, tod.sunY, 26, 0, Math.PI * 2);
      bg.fill();
      bg.fillStyle = rgbStr(tod.sky[1]);
      bg.beginPath();
      bg.arc(tod.sunX + 10, tod.sunY - 6, 22, 0, Math.PI * 2);
      bg.fill();
      bg.restore();
    }

    // Ambient distant clouds
    bg.fillStyle = `rgba(10,4,8,${0.18 + tod.nightFactor * 0.1})`;
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 220 - this.off[0] * 0.8) % (LOGICAL_W + 300) + (LOGICAL_W + 300)) % (LOGICAL_W + 300) - 150;
      const cy = 62 + (i % 3) * 58;
      bg.beginPath();
      bg.ellipse(cx, cy, 155 + (i % 2) * 55, 13 + (i % 3) * 4, 0, 0, Math.PI * 2);
      bg.fill();
    }

    // Ambient soaring crow flocks
    bg.strokeStyle = '#090406';
    bg.fillStyle = '#090406';
    for (const b of this.birds) {
      const f = Math.sin(this.t * 0.022 + b.p) * 7.5 * b.scale;
      const s = b.scale;
      bg.lineWidth = b.isLarge ? 2.8 : 2;
      bg.beginPath();
      bg.moveTo(b.x - 11 * s, b.y + f);
      bg.quadraticCurveTo(b.x - 4 * s, b.y - 5 * s, b.x, b.y);
      bg.quadraticCurveTo(b.x + 4 * s, b.y - 5 * s, b.x + 11 * s, b.y + f);
      bg.stroke();
    }

    // Far skyline
    this.tileLayer(bg, this.farLayer, this.off[0]);
    bg.globalAlpha = 0.78;
    this.tileLayer(bg, this.fogLayer, this.off[4], GY - 195);
    bg.globalAlpha = 1;

    // Mid skyline
    this.tileLayer(bg, this.midLayer, this.off[1]);

    // Soft haze veil behind creatures at twilight/night
    if (tod.nightFactor > 0.08) {
      bg.fillStyle = `rgba(6,8,20,${tod.nightFactor * 0.25})`;
      bg.fillRect(0, 0, LOGICAL_W, GY);
    }

    // Background zombies & apocalyptic creatures shuffling in the mist!
    for (const c of this.bgCreatures) {
      this.drawBgCreature(bg, c, tod.nightFactor);
    }

    // Dead recursive trees
    bg.globalAlpha = 0.92;
    this.tileLayer(bg, this.treeLayer, this.off[2]);
    bg.globalAlpha = 1;

    // Street props
    for (const p of this.props) this.drawProp(bg, p);

    // Checkpoint signal lantern posts along road edge
    for (const cp of this.checkpoints) this.drawCheckpointPost(bg, cp);

    // Road ground
    this.drawGround(bg, tod.nightFactor);

    // Pits beneath road surface
    for (const o of this.obs) {
      if (o.k === 'pit') this.drawObstacle(bg, o, tod.nightFactor);
    }

    // Ground contact shadows for obstacles & 3D cat
    bg.fillStyle = 'rgba(0,0,0,0.44)';
    for (const o of this.obs) {
      if (o.k === 'pit' || o.k === 'pipe' || o.k === 'shutter' || o.k === 'drone') continue;
      bg.beginPath();
      bg.ellipse(o.x + o.w * 0.35, GY + 7, o.w * 0.72, 9, 0, 0, Math.PI * 2);
      bg.fill();
    }
    if (this.ky < GY + 14 && !this.showcaseMode) {
      const s = Math.max(0.32, 1 - (GY - this.ky) / 320);
      bg.fillStyle = `rgba(0,0,0,${0.48 * s})`;
      bg.beginPath();
      bg.ellipse(KX - 2, GY + 7, 34 * s, 7.5 * s, 0, 0, Math.PI * 2);
      bg.fill();
    } else if (this.showcaseMode) {
      bg.fillStyle = 'rgba(0,0,0,0.55)';
      bg.beginPath();
      bg.ellipse(LOGICAL_W * 0.5, GY - 24, 66, 12, 0, 0, Math.PI * 2);
      bg.fill();
    }

    // Coins & power-ups
    for (const c of this.cns) this.drawCoin(bg, c);
    for (const p of this.pu) this.drawPowerUp(bg, p);

    // Hurdles & character obstacles WITH dynamic directional & lightning rim lighting
    for (const o of this.obs) {
      if (o.k !== 'pit') {
        this.drawObstacleLighting(bg, o, tod.sunX, this.T.rim, tod.nightFactor, true);
        this.drawObstacle(bg, o, tod.nightFactor);
        // Re-apply subtle crisp rim on top so barriers read vividly at Midnight & lightning
        if (this.flash > 0.18 || tod.nightFactor > 0.35) {
          this.drawObstacleLighting(bg, o, tod.sunX, this.T.rim, tod.nightFactor, false);
        }
      }
    }

    // Active weapon projectiles (Ember Bolt) & shockwaves (Claw Wave)
    for (const b of this.bolts) {
      const gl = bg.createRadialGradient(b.x, b.y, 2, b.x, b.y, 38);
      gl.addColorStop(0, 'rgba(255,235,165,0.95)');
      gl.addColorStop(0.35, 'rgba(255,130,45,0.65)');
      gl.addColorStop(1, 'rgba(255,80,20,0)');
      bg.fillStyle = gl;
      bg.fillRect(b.x - 38, b.y - 38, 76, 76);
      bg.fillStyle = '#fff5cc';
      bg.beginPath();
      bg.ellipse(b.x, b.y, 16, 10, 0, 0, Math.PI * 2);
      bg.fill();
    }
    for (const w of this.waves) {
      const alpha = Math.max(0, w.life / w.maxLife);
      bg.save();
      bg.strokeStyle = `rgba(255,226,122,${alpha * 0.85})`;
      bg.lineWidth = 8 * alpha + 2;
      bg.lineCap = 'round';
      bg.beginPath();
      bg.arc(w.x, w.y, w.radius, -Math.PI * 0.38, Math.PI * 0.38);
      bg.stroke();
      bg.restore();
    }

    if (!this.cat3d && (this.state !== 'over' || Math.floor(this.t / 150) % 2 === 0)) {
      this.drawFallbackCat2D(bg);
    }
    bg.restore();

    // ===== 2. THREE.JS 3D CAT LAYER =====
    const catVisible =
      (this.state !== 'over' || Math.floor(this.t / 150) % 2 === 0) && this.ky < GY + 75;
    const catX = this.showcaseMode ? LOGICAL_W * 0.5 + sx : KX + sx;
    const catY = this.showcaseMode ? GY - 24 + sy + camBob : this.ky + sy + camBob;

    if (this.cat3d) {
      this.cat3d.updateAndRender(dt, {
        screenX: catX,
        screenY: catY,
        logicalW: LOGICAL_W,
        logicalH: LOGICAL_H,
        speed: this.state === 'play' ? this.speed : this.showcaseMode ? 320 : 410,
        onGround: this.showcaseMode ? true : this.onG,
        vy: this.vy,
        sliding: this.slideT > 0 && this.state === 'play',
        ducking: this.down && this.onG && this.state === 'play',
        squash: this.sq,
        jumps: this.jumps,
        invulnerable: this.inv > 0 && this.state === 'play' && this.dashTimer <= 0,
        shield: this.shield && this.state !== 'over' && !this.showcaseMode,
        timeMs: this.t,
        visible: catVisible,
        showcaseMode: this.showcaseMode,
        keyLightColor: tod.keyHex,
        rimLightColor: tod.rimHex,
        hemiSkyColor: tod.hemiSkyHex,
        hemiGroundColor: tod.hemiGroundHex,
        ambientBoost: tod.nightFactor,
        hitFlash: this.hitFlash,
        attackImpulse: this.attackImpulse,
        dashActive: this.dashTimer > 0 && this.state === 'play',
        celebrateImpulse: this.celebrateImpulse,
        lightningFlash: this.flash,
      });
    }

    // ===== 3. FOREGROUND CANVAS =====
    fg.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    fg.save();
    fg.translate(sx, sy + camBob);

    if (!this.showcaseMode) {
      fg.globalAlpha = 0.72;
      this.tileLayer(fg, this.fgLayer, this.off[5]);
      fg.globalAlpha = 0.45;
      this.tileLayer(fg, this.fogLayer, this.off[4] * 2.2, GY - 102);
      fg.globalAlpha = 1;
    }

    // Weather layer
    const wx = this.T.weather;
    if (wx === 'rain') {
      fg.strokeStyle = 'rgba(180,220,235,0.36)';
      fg.lineWidth = 1.1;
      fg.beginPath();
      for (const a of this.ash) {
        fg.moveTo(a.x, a.y);
        fg.lineTo(a.x + 5, a.y - 16);
      }
      fg.stroke();
    } else {
      fg.fillStyle =
        wx === 'ember'
          ? 'rgba(255,150,60,0.85)'
          : wx === 'snow'
            ? 'rgba(240,248,255,0.8)'
            : `rgba(${this.T.fog},0.58)`;
      for (const a of this.ash) {
        fg.beginPath();
        fg.arc(a.x, a.y, wx === 'snow' ? a.r * 1.5 : a.r, 0, Math.PI * 2);
        fg.fill();
      }
    }

    // Particles (dust, sparks, checkpoint bursts)
    for (const p of this.parts) {
      fg.fillStyle = `rgba(${p.c},${Math.max(0, p.l / p.m)})`;
      fg.beginPath();
      fg.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      fg.fill();
    }
    fg.restore();

    // Lightning flash
    if (this.flash > 0) {
      fg.fillStyle = `rgba(255,235,220,${this.flash * 0.24})`;
      fg.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // Respawn subtle dark pulse
    if (this.state === 'respawn') {
      const fade = Math.min(0.65, this.pendingRespawnTimer * 0.72);
      fg.fillStyle = `rgba(5,3,4,${fade})`;
      fg.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // Vignette
    fg.drawImage(this.vigLayer, 0, 0);
  }

  private pushHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 90) return;
    this.lastHudPush = now;
    const tod = this.computeTimeOfDay();
    const diff = this.getDifficulty();

    this.onHudUpdate({
      state: this.state,
      round: this.round,
      roundName: this.T.n,
      roundSub: this.T.s,
      goal: this.T.goal,
      distMeters: Math.min(this.T.goal, Math.floor(this.dist / 10)),
      totalMeters: this.tot + Math.floor(this.dist / 10),
      coins: this.coins,
      lives: this.lives,
      maxLives: Math.max(diff.lives, this.lives),
      best: this.best,
      shield: this.shield,
      magnetSec: Math.ceil(this.mag),
      dashSec: Math.ceil(this.dashTimer),
      weapon: this.weapon,
      weaponAmmo: this.weaponAmmo,
      weaponMaxAmmo: this.weapon ? WEAPONS[this.weapon].maxAmmo : 0,
      weaponCooldown: this.weaponCooldown,
      difficulty: this.difficultyId,
      catBreed: this.catBreedId,
      checkpointIndex: this.lastCheckpointIndex,
      checkpointMeters: Math.floor(this.lastCheckpointDist / 10),
      checkpointToast: this.checkpointToast,
      timePhase: tod.label,
      muted: audio.isMuted(),
      canResumeCheckpoint: this.lastCheckpointIndex >= 0 || this.dist > 500,
      resumeCost: this.getResumeCost(),
      hasUsedFreeResume: this.hasUsedFreeResume,
      webglFallback: this.webglFallback,
    });
  }

  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.cat3d?.renderer.getContext() as WebGL2RenderingContext | undefined;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.033, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;

    this.update(dt);
    this.renderFrame(dt);
    this.pushHud(false);

    if (this.cat3d?.isSoftwareGl) {
      this.afterSoftwareDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.cat3d?.dispose();
  }
}
