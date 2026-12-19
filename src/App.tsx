import {useEffect, useRef, useState} from 'react';
import {RotateCw, X} from 'lucide-react';
import {GameMenus} from './components/GameMenus';
import {EmberGameEngine, LOGICAL_H, LOGICAL_W} from './game/engine';
import {CatBreedId, DifficultyId, HudSnapshot, ROUNDS} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  state: 'menu',
  round: 0,
  roundName: ROUNDS[0].n,
  roundSub: ROUNDS[0].s,
  goal: ROUNDS[0].goal,
  distMeters: 0,
  totalMeters: 0,
  coins: 0,
  lives: 3,
  maxLives: 3,
  best: 0,
  shield: false,
  magnetSec: 0,
  dashSec: 0,
  weapon: 'bolt',
  weaponAmmo: 2,
  weaponMaxAmmo: 5,
  weaponCooldown: 0,
  difficulty: 'normal',
  catBreed: 'ember',
  checkpointIndex: -1,
  checkpointMeters: 0,
  checkpointToast: null,
  timePhase: 'Dusk',
  muted: false,
  canResumeCheckpoint: false,
  resumeCost: 25,
  hasUsedFreeResume: false,
  webglFallback: false,
};

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeMountRef = useRef<HTMLDivElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EmberGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showCatPicker, setShowCatPicker] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissRotateHint, setDismissRotateHint] = useState(false);

  // Check mobile portrait orientation for Android tip
  useEffect(() => {
    const checkOrientation = () => {
      const mobile = window.innerWidth <= 680;
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortraitMobile(mobile && portrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  // Initialize game engine once
  useEffect(() => {
    const bgCanvas = bgCanvasRef.current;
    const threeMount = threeMountRef.current;
    const fgCanvas = fgCanvasRef.current;
    const stage = stageRef.current;
    if (!bgCanvas || !threeMount || !fgCanvas || !stage) return;

    const engine = new EmberGameEngine(bgCanvas, threeMount, fgCanvas, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const {width, height} = entry.contentRect;
        if (width > 0 && height > 0) {
          engine.resize(width, height);
        }
      }
    });
    ro.observe(stage);

    const onKeyDown = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
        e.preventDefault();
        if (e.repeat) return;
        const eng = engineRef.current;
        if (!eng) return;
        eng.triggerJump();
      } else if (['ArrowDown', 'KeyS'].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) engineRef.current?.triggerSlide();
      } else if (['KeyF', 'KeyE', 'KeyX', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) engineRef.current?.useWeapon();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (!e.repeat) engineRef.current?.togglePause();
      } else if (e.code === 'KeyM') {
        engineRef.current?.toggleMute();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (['ArrowDown', 'KeyS'].includes(e.code)) {
        engineRef.current?.releaseSlide();
      }
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
        engineRef.current?.releaseJump();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleToggleCatPicker = (show: boolean) => {
    setShowCatPicker(show);
    engineRef.current?.setShowcaseMode(show);
  };

  const handleStart = () => {
    setShowCatPicker(false);
    engineRef.current?.setShowcaseMode(false);
    engineRef.current?.startNewRun();
  };

  const handleDifficulty = (id: DifficultyId) => {
    engineRef.current?.setDifficulty(id);
  };

  const handleSelectCat = (id: CatBreedId) => {
    engineRef.current?.setCatBreed(id);
  };

  return (
    <main className="safe-area-shell relative flex h-[100dvh] w-screen flex-col items-center justify-center bg-[#050304] overflow-hidden">
      {/* Subtle Android Portrait Tip */}
      {isPortraitMobile && !dismissRotateHint && (
        <div className="absolute top-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-md border border-[#e0873a]/35 bg-[#160b0a]/92 px-3 py-1.5 text-xs font-ui text-[#e8cdb8] whitespace-nowrap">
          <RotateCw className="h-3.5 w-3.5 text-[#e0873a]" />
          <span>Rotate phone for landscape play</span>
          <button
            type="button"
            onClick={() => setDismissRotateHint(true)}
            aria-label="Dismiss rotate hint"
            className="ml-1 text-[#c9a58c] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main 16:9 Ember Stage */}
      <div
        ref={stageRef}
        className="relative overflow-hidden bg-[#0a0506]"
        style={{
          width: 'min(100vw, 177.78vh)',
          aspectRatio: '16 / 9',
          maxHeight: '100dvh',
          touchAction: 'none',
          boxShadow: '0 0 80px rgba(0,0,0,0.9)',
        }}
        onPointerDown={(e) => {
          if (hud.state === 'play' || hud.state === 'intro') {
            engineRef.current?.handlePointerDown(
              e.clientX,
              e.clientY,
              e.currentTarget.getBoundingClientRect()
            );
          }
        }}
        onPointerMove={(e) => {
          engineRef.current?.handlePointerMove(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          engineRef.current?.handlePointerUp();
        }}
        onPointerCancel={() => {
          engineRef.current?.handlePointerUp();
        }}
      >
        {/* Layer 1: 2.5D Illustrated Ember World Canvas */}
        <canvas
          ref={bgCanvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          className="pointer-events-none absolute inset-0 h-full w-full block"
          aria-label="Ember atmospheric game world"
        />

        {/* Layer 2: Real 3D Articulated Cat WebGL Layer */}
        <div
          ref={threeMountRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        />

        {/* Layer 3: Foreground Silhouettes, Weather, Particles & Vignette */}
        <canvas
          ref={fgCanvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          className="pointer-events-none absolute inset-0 h-full w-full block"
          aria-hidden="true"
        />

        {/* Layer 4: Semantic Serif HUD, Menus & Android Touch Controls */}
        <GameMenus
          hud={hud}
          showCatPicker={showCatPicker}
          onToggleCatPicker={handleToggleCatPicker}
          onStart={handleStart}
          onResumeCheckpoint={() => engineRef.current?.resumeFromCheckpoint()}
          onSelectDifficulty={handleDifficulty}
          onSelectCat={handleSelectCat}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pause()}
          onResume={() => engineRef.current?.resume()}
          onReturnToMenu={() => {
            setShowCatPicker(false);
            engineRef.current?.returnToMenu();
          }}
          onUseWeapon={() => engineRef.current?.useWeapon()}
          onTouchJumpStart={() => engineRef.current?.triggerJump()}
          onTouchJumpEnd={() => engineRef.current?.releaseJump()}
          onTouchSlideStart={() => engineRef.current?.triggerSlide()}
          onTouchSlideEnd={() => engineRef.current?.releaseSlide()}
        />
      </div>
    </main>
  );
}
