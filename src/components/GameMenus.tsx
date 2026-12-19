import React, {useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Flame,
  Heart,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  CAT_BREEDS,
  CatBreedId,
  CHECKPOINT_FRACTIONS,
  DIFFICULTIES,
  DifficultyId,
  HudSnapshot,
  ROUNDS,
  WEAPONS,
  WeaponKind,
} from '../game/types';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface GameMenusProps {
  hud: HudSnapshot;
  showCatPicker: boolean;
  onToggleCatPicker: (show: boolean) => void;
  onStart: () => void;
  onResumeCheckpoint: () => void;
  onSelectDifficulty: (id: DifficultyId) => void;
  onSelectCat: (id: CatBreedId) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onResume: () => void;
  onReturnToMenu: () => void;
  onUseWeapon: () => void;
  onTouchJumpStart: () => void;
  onTouchJumpEnd: () => void;
  onTouchSlideStart: () => void;
  onTouchSlideEnd: () => void;
}

const WeaponIcon: React.FC<{kind: WeaponKind; className?: string}> = ({kind, className}) => {
  if (kind === 'bolt') return <Flame className={className} />;
  if (kind === 'howl') return <Wind className={className} />;
  return <Zap className={className} />;
};

const HeartRow: React.FC<{lives: number; maxLives: number}> = ({lives, maxLives}) => {
  const count = Math.max(3, maxLives);
  return (
    <div className="flex items-center gap-1.5" aria-label={`${lives} of ${count} lives remaining`}>
      {Array.from({length: count}).map((_, i) => (
        <Heart
          key={i}
          className="h-4 w-4 sm:h-5 sm:w-5 transition-opacity duration-150"
          fill={i < lives ? '#c4232f' : 'rgba(120,60,60,0.22)'}
          stroke={i < lives ? '#e0505b' : 'rgba(220,170,150,0.3)'}
          strokeWidth={1.6}
        />
      ))}
    </div>
  );
};

export const GameMenus: React.FC<GameMenusProps> = ({
  hud,
  showCatPicker,
  onToggleCatPicker,
  onStart,
  onResumeCheckpoint,
  onSelectDifficulty,
  onSelectCat,
  onToggleMute,
  onPause,
  onResume,
  onReturnToMenu,
  onUseWeapon,
  onTouchJumpStart,
  onTouchJumpEnd,
  onTouchSlideStart,
  onTouchSlideEnd,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const activeDiff = DIFFICULTIES.find((d) => d.id === hud.difficulty) || DIFFICULTIES[1];
  const activeBreed = CAT_BREEDS.find((b) => b.id === hud.catBreed) || CAT_BREEDS[0];
  const progress = hud.goal > 0 ? Math.min(1, hud.distMeters / hud.goal) : 0;

  const showActiveHud =
    hud.state === 'intro' ||
    hud.state === 'play' ||
    hud.state === 'respawn' ||
    hud.state === 'clear' ||
    hud.state === 'paused';

  const showTouchControls = hud.state === 'play';

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between overflow-hidden select-none">
      {/* Subtle Top HUD Bar during active gameplay */}
      {showActiveHud && (
        <header className="flex w-full items-start justify-between gap-2 px-3 pt-2.5 sm:gap-3 sm:px-6 sm:pt-4">
          {/* Left: Coins, weapon ammo & active powerups */}
          <div className="flex min-w-0 shrink-0 flex-col gap-1">
            <div className="flex items-center gap-2 text-[#f1dccb]">
              <span
                className="inline-block h-3.5 w-3.5 shrink-0 rounded-full"
                style={{
                  background: 'radial-gradient(circle at 35% 35%, #ffe27a, #a8701a)',
                  boxShadow: '0 0 8px rgba(255,205,90,0.4)',
                }}
              />
              <span className="font-display text-xl sm:text-2xl font-semibold leading-none tabular-nums">
                {hud.coins}
              </span>
            </div>
            {(hud.weapon || hud.shield || hud.magnetSec > 0 || hud.dashSec > 0) && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs italic text-[#e8cdb8]">
                {hud.weapon && hud.weaponAmmo > 0 && (
                  <span
                    className="flex items-center gap-1 tabular-nums whitespace-nowrap"
                    style={{color: WEAPONS[hud.weapon].color}}
                  >
                    <WeaponIcon kind={hud.weapon} className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">{WEAPONS[hud.weapon].shortLabel}</span>
                    <span>{hud.weaponAmmo}</span>
                  </span>
                )}
                {hud.dashSec > 0 && (
                  <span className="flex items-center gap-1 text-[#88e8ff] tabular-nums whitespace-nowrap">
                    <Zap className="h-3.5 w-3.5 shrink-0" />
                    Dash
                  </span>
                )}
                {hud.shield && (
                  <span className="flex items-center gap-1 text-[#8fd0ff] whitespace-nowrap">
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Shield</span>
                  </span>
                )}
                {hud.magnetSec > 0 && (
                  <span className="flex items-center gap-1 text-[#ff9f66] tabular-nums whitespace-nowrap">
                    <Magnet className="h-3.5 w-3.5 shrink-0" />
                    {hud.magnetSec}s
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Center: Round, Time of Day & Checkpoint Progress Bar */}
          <div className="flex min-w-0 flex-1 flex-col items-center max-w-[240px] sm:max-w-[340px]">
            <div className="flex max-w-full items-center gap-1.5 sm:gap-2 text-xs sm:text-sm italic text-[#e8cdb8] whitespace-nowrap overflow-hidden">
              <span className="truncate">
                <span className="sm:hidden">R{hud.round + 1}</span>
                <span className="hidden sm:inline">
                  Round {hud.round + 1} · {hud.roundName}
                </span>
              </span>
              <span aria-hidden="true" className="opacity-50 shrink-0">·</span>
              <span className="text-[#d4a05a] shrink-0">{hud.timePhase}</span>
            </div>

            <div className="relative mt-1.5 h-2 w-full rounded-full bg-black/55 border border-white/10">
              <div
                className="h-full rounded-full transition-[width] duration-100"
                style={{
                  width: `${progress * 100}%`,
                  background: 'linear-gradient(90deg, #b85b22, #e89b42)',
                }}
              />
              {/* Checkpoint diamond markers at 25%, 50%, 75% */}
              {CHECKPOINT_FRACTIONS.map((frac, idx) => {
                const reached = hud.checkpointIndex >= idx;
                return (
                  <span
                    key={frac}
                    title={`Checkpoint ${idx + 1}`}
                    className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border transition-colors"
                    style={{
                      left: `${frac * 100}%`,
                      backgroundColor: reached ? '#ffd26a' : '#1b1112',
                      borderColor: reached ? '#fff1c2' : 'rgba(232,205,184,0.45)',
                    }}
                  />
                );
              })}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-ui tabular-nums text-[#c9a58c]/85">
              <span>{hud.distMeters} m</span>
              <span aria-hidden="true">/</span>
              <span>{hud.goal} m</span>
            </div>
          </div>

          {/* Right: Hearts + Audio & Pause affordances */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <HeartRow lives={hud.lives} maxLives={hud.maxLives} />
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#f1dccb] hover:bg-black/65 transition-colors"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={hud.state === 'paused' ? onResume : onPause}
              aria-label={hud.state === 'paused' ? 'Resume game' : 'Pause game'}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#f1dccb] hover:bg-black/65 transition-colors"
            >
              {hud.state === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>
        </header>
      )}

      {/* Checkpoint Toast Banner */}
      {hud.checkpointToast && showActiveHud && hud.state !== 'paused' && (
        <div className="pointer-events-none fixed left-1/2 top-16 sm:top-20 z-30 -translate-x-1/2 text-center">
          <p
            className="font-display text-lg sm:text-2xl italic font-medium tracking-wide text-[#ffe09c]"
            style={{textShadow: '0 2px 12px rgba(0,0,0,0.85)'}}
          >
            {hud.checkpointToast}
          </p>
        </div>
      )}

      {/* ================= TITLE MENU ================= */}
      {hud.state === 'menu' && !showCatPicker && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-between px-4 py-3 sm:px-8 sm:py-6 bg-black/40">
          {/* Quiet top actions: Install + Mute */}
          <div className="flex w-full items-center justify-between gap-2">
            <div className="text-xs italic text-[#d8c2a8]/80 font-display tracking-wide truncate">
              {hud.best > 0 ? `Best run · ${hud.best} m` : 'Five rounds · Three checkpoints per round'}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="flex items-center gap-1.5 rounded-md border border-[#e0873a]/50 bg-[#1a0e0d]/85 px-3 py-1.5 font-ui text-xs font-medium text-[#f1dccb] hover:bg-[#2a1613] transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-[#e0873a]" />
                  Install App
                </button>
              )}
              {!isInstalled && !isInstallable && isIOS && (
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(true)}
                  className="flex items-center gap-1.5 rounded-md border border-white/20 bg-black/55 px-3 py-1.5 font-ui text-xs font-medium text-[#f1dccb] hover:bg-black/75 transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-[#e0873a]" />
                  Add to Home
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#f1dccb] hover:bg-black/65 transition-colors"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Focal Center Title */}
          <div className="flex flex-col items-center text-center">
            <h1
              className="font-display text-5xl sm:text-7xl md:text-8xl font-semibold tracking-[0.06em] text-[#e8d4bc] leading-none"
              style={{textShadow: '0 4px 24px rgba(0,0,0,0.75)'}}
            >
              EMBER
            </h1>
            <p className="mt-1.5 sm:mt-2 font-display text-sm sm:text-xl italic text-[#c9a58c] max-w-md">
              A lone cat, a dying sky, and five ruined roads to outrun.
            </p>

            {/* Primary Start Action */}
            <div className="mt-3 sm:mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onStart}
                className="min-w-[144px] sm:min-w-[164px] rounded-md border border-[#f0a85a]/70 bg-[#b85020] px-6 py-2 sm:px-7 sm:py-2.5 font-display text-lg sm:text-xl font-semibold tracking-wide text-[#fff3e6] hover:bg-[#cc5b25] active:scale-[0.98] transition-all whitespace-nowrap"
              >
                Run
              </button>
              <button
                type="button"
                onClick={() => onToggleCatPicker(true)}
                className="rounded-md border border-white/25 bg-[#120b0c]/85 px-4 py-2 sm:px-5 sm:py-2.5 font-display text-base sm:text-lg font-medium text-[#f1dccb] hover:border-[#e0873a]/60 hover:bg-[#1e1213] transition-colors whitespace-nowrap"
              >
                Cat · {activeBreed.name}
              </button>
            </div>
          </div>

          {/* Bottom Difficulty Segmented Selector + Quiet Controls Hint */}
          <div className="flex flex-col items-center gap-1.5 sm:gap-2.5 w-full max-w-xl">
            <div
              role="radiogroup"
              aria-label="Select difficulty"
              className="flex flex-wrap items-center justify-center gap-1 rounded-lg border border-white/12 bg-black/55 p-1"
            >
              {DIFFICULTIES.map((d) => {
                const active = hud.difficulty === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectDifficulty(d.id)}
                    className={`rounded-md px-3 py-1 sm:py-1.5 font-ui text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#e0873a] text-[#140a07]'
                        : 'text-[#e8cdb8]/80 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
            <p className="font-display text-xs sm:text-sm italic text-[#b69884] text-center">
              {activeDiff.subtitle} · Space jump · ↓ slide · F weapon
            </p>
          </div>
        </div>
      )}

      {/* ================= LIVE 3D CAT SELECTOR ================= */}
      {hud.state === 'menu' && showCatPicker && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-4 py-4 sm:px-8 sm:py-6">
          <div className="pointer-events-auto flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#f1dccb] leading-none">
                Choose your cat
              </h2>
              <p className="font-display text-sm sm:text-base italic text-[#c9a58c]">
                {activeBreed.name} · {activeBreed.coatLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleCatPicker(false)}
              className="rounded-md border border-white/25 bg-black/60 px-4 py-1.5 font-display text-base text-[#f1dccb] hover:bg-black/80 transition-colors"
            >
              Done
            </button>
          </div>

          {/* Center stays 100% open for the live rotating 3D cat! */}

          <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col items-center gap-3">
            <div className="grid w-full grid-cols-5 gap-1.5 sm:gap-2.5 rounded-lg border border-white/12 bg-[#0c0708]/88 p-1.5 sm:p-2">
              {CAT_BREEDS.map((b) => {
                const selected = hud.catBreed === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelectCat(b.id)}
                    className={`flex flex-col items-center gap-1 rounded-md px-1.5 py-2 border transition-colors ${
                      selected
                        ? 'border-[#e0873a] bg-[#2a1510]/90 text-[#fff1e0]'
                        : 'border-transparent bg-transparent text-[#c9a58c] hover:bg-white/5 hover:text-[#f1dccb]'
                    }`}
                  >
                    <span
                      className="h-5 w-5 sm:h-6 sm:w-6 rounded-full border border-white/30"
                      style={{
                        background: `linear-gradient(135deg, ${b.furBase} 52%, ${b.scarfColor} 52%)`,
                      }}
                    />
                    <span className="font-display text-xs sm:text-sm font-semibold leading-none whitespace-nowrap">
                      {b.name}
                    </span>
                    <span className="hidden sm:block font-ui text-[10px] opacity-75 truncate max-w-full">
                      {b.coatLabel}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                onToggleCatPicker(false);
                onStart();
              }}
              className="rounded-md border border-[#f0a85a]/70 bg-[#b85020] px-8 py-2 font-display text-lg font-semibold text-[#fff3e6] hover:bg-[#cc5b25] transition-colors"
            >
              Run as {activeBreed.name}
            </button>
          </div>
        </div>
      )}

      {/* ================= ROUND INTRO ================= */}
      {hud.state === 'intro' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/35 px-4 text-center">
          <p className="font-display text-5xl sm:text-7xl font-semibold text-[#e8cdb8] leading-none">
            Round {hud.round + 1}
          </p>
          <p className="mt-2 font-display text-2xl sm:text-4xl italic text-[#e0873a]">
            {hud.roundName}
          </p>
          <p className="mt-2 font-display text-base sm:text-xl italic text-[#c9a58c]">
            {hud.roundSub} · Goal {hud.goal} m · 3 checkpoints
          </p>
        </div>
      )}

      {/* ================= ROUND CLEAR ================= */}
      {hud.state === 'clear' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <p className="font-display text-4xl sm:text-6xl font-semibold text-[#e8cdb8]">
            Round {hud.round + 1} cleared
          </p>
          <p className="mt-2 font-display text-xl sm:text-3xl italic text-[#e0873a]">
            {hud.round + 1 < ROUNDS.length
              ? `+1 life · Next: ${ROUNDS[hud.round + 1].n}`
              : 'You made it through the ash.'}
          </p>
        </div>
      )}

      {/* ================= PAUSE OVERLAY ================= */}
      {hud.state === 'paused' && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center bg-black/62 px-4 text-center">
          <h2 className="font-display text-5xl font-semibold text-[#e8d4bc]">Paused</h2>
          <p className="mt-2 font-display text-base italic text-[#c9a58c]">
            Round {hud.round + 1} · {hud.distMeters} m ·{' '}
            {hud.checkpointIndex >= 0 ? `Checkpoint ${hud.checkpointIndex + 1}` : 'Start'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onResume}
              className="rounded-md border border-[#f0a85a]/70 bg-[#b85020] px-7 py-2 font-display text-lg font-semibold text-[#fff3e6] hover:bg-[#cc5b25] transition-colors"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onStart}
              className="rounded-md border border-white/25 bg-black/55 px-5 py-2 font-display text-lg text-[#f1dccb] hover:bg-black/75 transition-colors"
            >
              Restart
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="rounded-md border border-white/20 bg-transparent px-5 py-2 font-display text-lg text-[#c9a58c] hover:text-[#f1dccb] transition-colors"
            >
              Menu
            </button>
          </div>
        </div>
      )}

      {/* ================= GAME OVER ================= */}
      {hud.state === 'over' && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center bg-black/64 px-4 text-center">
          <h2 className="font-display text-4xl sm:text-6xl font-semibold text-[#e8d4bc]">
            {activeBreed.name}’s run is over.
          </h2>
          <p className="mt-2 font-display text-lg sm:text-2xl italic text-[#c9a58c] tabular-nums">
            Round {hud.round + 1} · {hud.totalMeters} m · {hud.coins} coins · Best {hud.best} m
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {hud.canResumeCheckpoint && (
              <button
                type="button"
                onClick={onResumeCheckpoint}
                disabled={hud.hasUsedFreeResume && hud.coins < hud.resumeCost}
                className="flex items-center gap-2 rounded-md border border-[#f0a85a]/70 bg-[#b85020] px-6 py-2.5 font-display text-lg font-semibold text-[#fff3e6] hover:bg-[#cc5b25] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                {hud.hasUsedFreeResume
                  ? `Continue Checkpoint (${hud.resumeCost} coins)`
                  : `Continue Checkpoint (Free)`}
              </button>
            )}
            <button
              type="button"
              onClick={onStart}
              className="rounded-md border border-white/25 bg-[#1a1012]/90 px-6 py-2.5 font-display text-lg text-[#f1dccb] hover:bg-[#2a181b] transition-colors whitespace-nowrap"
            >
              New Run
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="rounded-md border border-white/20 bg-transparent px-5 py-2.5 font-display text-lg text-[#c9a58c] hover:text-[#f1dccb] transition-colors whitespace-nowrap"
            >
              Menu
            </button>
          </div>
        </div>
      )}

      {/* ================= VICTORY ================= */}
      {hud.state === 'win' && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center bg-black/58 px-4 text-center">
          <h2 className="font-display text-5xl sm:text-7xl font-semibold text-[#e8d4bc]">
            {activeBreed.name} made it out.
          </h2>
          <p className="mt-2 font-display text-xl sm:text-3xl italic text-[#e0873a] tabular-nums">
            All 5 rounds · {hud.totalMeters} m · {hud.coins} coins
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStart}
              className="rounded-md border border-[#f0a85a]/70 bg-[#b85020] px-7 py-2.5 font-display text-xl font-semibold text-[#fff3e6] hover:bg-[#cc5b25] transition-colors"
            >
              Run Again
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="rounded-md border border-white/25 bg-black/55 px-6 py-2.5 font-display text-lg text-[#f1dccb] hover:bg-black/75 transition-colors"
            >
              Menu
            </button>
          </div>
        </div>
      )}

      {/* ================= ANDROID TOUCH CONTROLS ================= */}
      {showTouchControls && (
        <div className="pointer-events-none flex w-full items-end justify-between px-3 pb-2.5 sm:px-6 sm:pb-4">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchSlideStart();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onTouchSlideEnd();
            }}
            onPointerCancel={onTouchSlideEnd}
            onPointerLeave={onTouchSlideEnd}
            aria-label="Slide or dive"
            className="touch-control-zone pointer-events-auto flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-full border border-white/20 bg-black/40 text-[#f1dccb]/90 active:scale-95 active:bg-[#e0873a]/35 transition-transform"
          >
            <ArrowDown className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="font-ui text-[9px] uppercase tracking-wider opacity-80">Slide</span>
          </button>

          <div className="flex items-end gap-2.5 sm:gap-3">
            {hud.weapon && hud.weaponAmmo > 0 && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onUseWeapon();
                }}
                aria-label={`Use ${WEAPONS[hud.weapon].label} (${hud.weaponAmmo} left)`}
                className="touch-control-zone pointer-events-auto relative flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-full border bg-black/50 active:scale-95 transition-transform"
                style={{
                  borderColor: `${WEAPONS[hud.weapon].color}99`,
                  color: WEAPONS[hud.weapon].color,
                }}
              >
                <WeaponIcon kind={hud.weapon} className="h-5 w-5 sm:h-6 sm:w-6" />
                <span className="font-ui text-[9px] font-semibold leading-none tabular-nums mt-0.5">
                  {hud.weaponAmmo}
                </span>
              </button>
            )}

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchJumpStart();
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onTouchJumpEnd();
              }}
              onPointerCancel={onTouchJumpEnd}
              onPointerLeave={onTouchJumpEnd}
              aria-label="Jump"
              className="touch-control-zone pointer-events-auto flex h-16 w-16 sm:h-[72px] sm:w-[72px] flex-col items-center justify-center rounded-full border border-[#e0873a]/55 bg-[#2a140e]/55 text-[#fff1e0] active:scale-95 active:bg-[#e0873a]/45 transition-transform"
            >
              <ArrowUp className="h-6 w-6" />
              <span className="font-ui text-[9px] uppercase tracking-wider opacity-90">Jump</span>
            </button>
          </div>
        </div>
      )}

      {/* iOS Add-to-Home-Screen Instructions Modal */}
      {showIOSGuide && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-lg border border-white/15 bg-[#150c0d] p-6 text-left">
            <h3 className="font-display text-2xl font-semibold text-[#f1dccb]">
              Install Ember
            </h3>
            <p className="mt-2 font-ui text-sm leading-relaxed text-[#c9a58c]">
              1. Tap the <strong>Share</strong> button in your browser toolbar.
              <br />
              2. Scroll down and select <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-md border border-[#e0873a]/50 bg-[#b85020] py-2 font-display text-base font-semibold text-[#fff3e6]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
