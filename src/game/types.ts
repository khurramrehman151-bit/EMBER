export type GameState =
  | 'menu'
  | 'intro'
  | 'play'
  | 'respawn'
  | 'clear'
  | 'over'
  | 'win'
  | 'paused';

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'nightmare';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  speedMult: number;
  rampMult: number;
  spawnGapMult: number;
  lives: number;
  doubleChance: number;
  powerupChance: number;
  coinMult: number;
}

export const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'easy',
    label: 'Gentle',
    subtitle: '4 lives · Slower pace',
    speedMult: 0.84,
    rampMult: 0.72,
    spawnGapMult: 1.24,
    lives: 4,
    doubleChance: 0.14,
    powerupChance: 0.24,
    coinMult: 1,
  },
  {
    id: 'normal',
    label: 'Classic',
    subtitle: '3 lives · Balanced run',
    speedMult: 1,
    rampMult: 1,
    spawnGapMult: 1,
    lives: 3,
    doubleChance: 0.26,
    powerupChance: 0.17,
    coinMult: 1,
  },
  {
    id: 'hard',
    label: 'Ashborn',
    subtitle: '3 lives · Dense hordes',
    speedMult: 1.15,
    rampMult: 1.22,
    spawnGapMult: 0.86,
    lives: 3,
    doubleChance: 0.4,
    powerupChance: 0.14,
    coinMult: 1.5,
  },
  {
    id: 'nightmare',
    label: 'Eclipse',
    subtitle: '2 lives · Relentless speed',
    speedMult: 1.28,
    rampMult: 1.45,
    spawnGapMult: 0.76,
    lives: 2,
    doubleChance: 0.52,
    powerupChance: 0.12,
    coinMult: 2,
  },
];

export type CatBreedId = 'ember' | 'midnight' | 'frost' | 'ash' | 'calico';

export interface CatBreedConfig {
  id: CatBreedId;
  name: string;
  coatLabel: string;
  furBase: string;
  furSecondary: string;
  furBelly: string;
  furPoints: string;
  earInner: string;
  nose: string;
  eyeColor: string;
  eyeGlow: string;
  scarfColor: string;
  scarfHighlight: string;
  tailTip: string;
  earScale: number;
  bodyScale: number;
  pattern: 'tabby' | 'solid' | 'siamese' | 'silver' | 'calico';
}

export const CAT_BREEDS: CatBreedConfig[] = [
  {
    id: 'ember',
    name: 'Ember',
    coatLabel: 'Ginger Tabby',
    furBase: '#e88b3a',
    furSecondary: '#9c4314',
    furBelly: '#f7c58a',
    furPoints: '#b5561d',
    earInner: '#c86a62',
    nose: '#d78a8a',
    eyeColor: '#e6ff7a',
    eyeGlow: '#d9ff6a',
    scarfColor: '#a3222d',
    scarfHighlight: '#d94854',
    tailTip: '#f5cfa0',
    earScale: 1,
    bodyScale: 1,
    pattern: 'tabby',
  },
  {
    id: 'midnight',
    name: 'Soot',
    coatLabel: 'Black Panther',
    furBase: '#201c22',
    furSecondary: '#110e13',
    furBelly: '#302a33',
    furPoints: '#0c0a0e',
    earInner: '#6e4047',
    nose: '#3a2b30',
    eyeColor: '#ffd452',
    eyeGlow: '#ffae2b',
    scarfColor: '#b87624',
    scarfHighlight: '#ebac4b',
    tailTip: '#2a242c',
    earScale: 1.08,
    bodyScale: 1.02,
    pattern: 'solid',
  },
  {
    id: 'frost',
    name: 'Rime',
    coatLabel: 'Siamese',
    furBase: '#e8dfd1',
    furSecondary: '#c7b8a3',
    furBelly: '#f4eee4',
    furPoints: '#4a3a30',
    earInner: '#a07d78',
    nose: '#4d3a34',
    eyeColor: '#88e2ff',
    eyeGlow: '#4dc9ff',
    scarfColor: '#1f6e78',
    scarfHighlight: '#3ba5b2',
    tailTip: '#3b2d26',
    earScale: 1.12,
    bodyScale: 0.96,
    pattern: 'siamese',
  },
  {
    id: 'ash',
    name: 'Cinder',
    coatLabel: 'Russian Blue',
    furBase: '#677485',
    furSecondary: '#475262',
    furBelly: '#95a1b2',
    furPoints: '#3d4756',
    earInner: '#9e7076',
    nose: '#4f5560',
    eyeColor: '#7cffb2',
    eyeGlow: '#3be88a',
    scarfColor: '#c45222',
    scarfHighlight: '#eb7d44',
    tailTip: '#4d5868',
    earScale: 1.05,
    bodyScale: 1,
    pattern: 'silver',
  },
  {
    id: 'calico',
    name: 'Patch',
    coatLabel: 'Calico',
    furBase: '#f0e7dc',
    furSecondary: '#cf6d2c',
    furBelly: '#faf4ec',
    furPoints: '#292020',
    earInner: '#cb837c',
    nose: '#e08e8c',
    eyeColor: '#c6ff80',
    eyeGlow: '#9ee852',
    scarfColor: '#6f2c5b',
    scarfHighlight: '#a84a8b',
    tailTip: '#292020',
    earScale: 0.98,
    bodyScale: 0.98,
    pattern: 'calico',
  },
];

export type WeatherType = 'ash' | 'rain' | 'ember' | 'snow';

export type ObstacleKind =
  | 'crate'
  | 'wire'
  | 'cone'
  | 'tire'
  | 'car'
  | 'pipe'
  | 'shutter'
  | 'pit'
  | 'dumpster'
  | 'barricade'
  | 'barrel'
  | 'zombie'
  | 'ghoul'
  | 'raider'
  | 'scarecrow'
  | 'hound'
  | 'crow'
  | 'shrieker'
  | 'drone';

export interface RoundConfig {
  n: string;
  s: string;
  goal: number;
  types: ObstacleKind[];
  weather: WeatherType;
  sky: [string, string, string, string];
  sun: string;
  far: [string, string];
  mid: [string, string];
  win: string;
  gr: [string, string, string];
  rim: string;
  fog: string;
  tree: string;
  signText: string;
}

const ROUND1_TYPES: ObstacleKind[] = [
  'zombie',
  'ghoul',
  'crate',
  'wire',
  'cone',
  'tire',
  'crow',
  'barrel',
];
const ROUND2_TYPES: ObstacleKind[] = [
  'zombie',
  'ghoul',
  'raider',
  'hound',
  'crow',
  'shrieker',
  'shutter',
  'pipe',
  'crate',
  'car',
  'wire',
  'tire',
];
const ROUND3_TYPES: ObstacleKind[] = [
  'zombie',
  'ghoul',
  'raider',
  'scarecrow',
  'hound',
  'crow',
  'shrieker',
  'drone',
  'shutter',
  'pipe',
  'pit',
  'car',
  'dumpster',
  'barricade',
  'barrel',
];

export const ROUNDS: RoundConfig[] = [
  {
    n: 'Ashfall Streets',
    s: 'Walkers ahead. Checkpoints mark the road.',
    goal: 2000,
    types: ROUND1_TYPES,
    weather: 'ash',
    sky: ['#0d0608', '#3a1214', '#8e3519', '#c4642a'],
    sun: '255,190,110',
    far: ['#4a1c1c', '#2a0e10'],
    mid: ['#241013', '#0f0709'],
    win: 'rgba(255,170,80,.85)',
    gr: ['#2a1517', '#150b0c', '#050203'],
    rim: 'rgba(255,120,60,.45)',
    fog: '190,110,90',
    tree: '#060304',
    signText: 'EXIT',
  },
  {
    n: 'The Drowned Underpass',
    s: 'Crows, shriekers, and shutters. Slide low.',
    goal: 2600,
    types: ROUND2_TYPES,
    weather: 'rain',
    sky: ['#04090c', '#0e2a30', '#1d5560', '#3c8a8a'],
    sun: '150,230,220',
    far: ['#1b4048', '#0e262b'],
    mid: ['#0f2226', '#060f12'],
    win: 'rgba(160,255,230,.85)',
    gr: ['#14282b', '#0a1618', '#030708'],
    rim: 'rgba(120,230,220,.4)',
    fog: '110,190,190',
    tree: '#020809',
    signText: 'OPEN 24H',
  },
  {
    n: 'Burning Market',
    s: 'Raiders, hounds, and fallen bridges.',
    goal: 3200,
    types: ROUND3_TYPES,
    weather: 'ember',
    sky: ['#140403', '#5a1306', '#c4410c', '#ffa042'],
    sun: '255,230,140',
    far: ['#6a2410', '#38100a'],
    mid: ['#2a0d08', '#120503'],
    win: 'rgba(255,200,90,.92)',
    gr: ['#3a1a10', '#1c0c08', '#070302'],
    rim: 'rgba(255,170,60,.52)',
    fog: '230,130,70',
    tree: '#0a0302',
    signText: 'NO WAY',
  },
  {
    n: 'Frozen Rail Yard',
    s: 'Drones overhead. Night falls fast.',
    goal: 3800,
    types: ROUND3_TYPES,
    weather: 'snow',
    sky: ['#070a14', '#1c2a4a', '#4a6a9a', '#a8c4de'],
    sun: '220,235,255',
    far: ['#3a4e72', '#1e2a44'],
    mid: ['#1a2438', '#0a0f1a'],
    win: 'rgba(200,230,255,.85)',
    gr: ['#2a3652', '#141c2e', '#05070d'],
    rim: 'rgba(190,220,255,.48)',
    fog: '170,200,230',
    tree: '#05070c',
    signText: 'DEAD END',
  },
  {
    n: 'The Red Sky',
    s: 'Outlast the horde. Almost home.',
    goal: 4500,
    types: ROUND3_TYPES,
    weather: 'ash',
    sky: ['#0a0004', '#42001a', '#a0102a', '#ff5a3a'],
    sun: '255,120,100',
    far: ['#5a0f22', '#2a0610'],
    mid: ['#2a0612', '#10020a'],
    win: 'rgba(255,90,90,.92)',
    gr: ['#32101a', '#180810', '#060205'],
    rim: 'rgba(255,80,80,.5)',
    fog: '210,70,80',
    tree: '#050002',
    signText: 'HOME?',
  },
];

export const CHECKPOINT_FRACTIONS = [0.25, 0.5, 0.75] as const;

export type TimePhaseLabel = 'Dawn' | 'Dusk' | 'Twilight' | 'Midnight';

export type WeaponKind = 'bolt' | 'howl' | 'dash';

export interface WeaponConfig {
  id: WeaponKind;
  label: string;
  shortLabel: string;
  startAmmo: number;
  maxAmmo: number;
  color: string;
  glow: string;
}

export const WEAPONS: Record<WeaponKind, WeaponConfig> = {
  bolt: {
    id: 'bolt',
    label: 'Ember Bolt',
    shortLabel: 'Bolt',
    startAmmo: 3,
    maxAmmo: 5,
    color: '#ff9642',
    glow: '255,140,55',
  },
  howl: {
    id: 'howl',
    label: 'Claw Wave',
    shortLabel: 'Wave',
    startAmmo: 2,
    maxAmmo: 4,
    color: '#ffe27a',
    glow: '255,222,110',
  },
  dash: {
    id: 'dash',
    label: 'Ash Dash',
    shortLabel: 'Dash',
    startAmmo: 2,
    maxAmmo: 4,
    color: '#88e8ff',
    glow: '120,225,255',
  },
};

export interface HudSnapshot {
  state: GameState;
  round: number;
  roundName: string;
  roundSub: string;
  goal: number;
  distMeters: number;
  totalMeters: number;
  coins: number;
  lives: number;
  maxLives: number;
  best: number;
  shield: boolean;
  magnetSec: number;
  dashSec: number;
  weapon: WeaponKind | null;
  weaponAmmo: number;
  weaponMaxAmmo: number;
  weaponCooldown: number;
  difficulty: DifficultyId;
  catBreed: CatBreedId;
  checkpointIndex: number; // -1 none, 0/1/2 reached
  checkpointMeters: number;
  checkpointToast: string | null;
  timePhase: TimePhaseLabel;
  muted: boolean;
  canResumeCheckpoint: boolean;
  resumeCost: number;
  hasUsedFreeResume: boolean;
  webglFallback: boolean;
}
