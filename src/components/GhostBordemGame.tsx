import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw } from 'lucide-react';

interface Obstacle {
  kind: 'cereal' | 'bat';
  x: number;
  y: number;
  width: number;
  height: number;
  variant: number;
  wingPhase: number;
}

const GRAVITY = 0.62;
const JUMP_VELOCITY = -11.8;
const PLAYER_X = 48;
const PLAYER_W = 54;
const PLAYER_H = 46;

function getViewportCanvasSize() {
  if (typeof window !== 'undefined' && window.innerWidth <= 640) {
    return { width: 390, height: 250 };
  }
  return { width: 680, height: 240 };
}

function playJumpSound(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch {
    // Ignore audio errors
  }
}

function playDeathSound(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.36);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  } catch {
    // Ignore audio errors
  }
}

function drawCerealBowl(ctx: CanvasRenderingContext2D, obs: Obstacle) {
  const { x, y, width, height, variant } = obs;
  const bowlColors = ['#06b6d4', '#f97316', '#ec4899', '#eab308'];
  const bowlColor = bowlColors[variant % bowlColors.length];
  const rimY = y + 10;

  // Spoon sticking out
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(x + width - 10, rimY + 2);
  ctx.lineTo(x + width + 4, y);
  ctx.lineTo(x + width + 7, y + 3);
  ctx.lineTo(x + width - 6, rimY + 4);
  ctx.closePath();
  ctx.fill();

  // Milk & colorful cereal loops mound
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(x + width / 2, rimY + 1, width / 2 - 3, 6, 0, Math.PI, 0);
  ctx.fill();

  const loopColors = ['#ef4444', '#facc15', '#4ade80', '#38bdf8', '#f472b6'];
  for (let i = 0; i < 6; i++) {
    const lx = x + 8 + ((i * 7) % (width - 14));
    const ly = rimY - 2 + (i % 2) * 2;
    ctx.fillStyle = loopColors[(variant + i) % loopColors.length];
    ctx.fillRect(lx, ly, 4, 4);
  }

  // Bowl body
  ctx.fillStyle = bowlColor;
  ctx.beginPath();
  ctx.moveTo(x + 2, rimY);
  ctx.lineTo(x + width - 2, rimY);
  ctx.quadraticCurveTo(x + width - 4, y + height - 3, x + width / 2 + 8, y + height - 2);
  ctx.lineTo(x + width / 2 - 8, y + height - 2);
  ctx.quadraticCurveTo(x + 4, y + height - 3, x + 2, rimY);
  ctx.closePath();
  ctx.fill();

  // Bowl rim highlight & base
  ctx.fillStyle = '#ffffff55';
  ctx.fillRect(x + 3, rimY, width - 6, 3);
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(x + width / 2 - 9, y + height - 2, 18, 2);
}

function drawBat(ctx: CanvasRenderingContext2D, obs: Obstacle) {
  const { x, y, width, height, wingPhase } = obs;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const flapUp = Math.sin(wingPhase) > 0;

  // Wings
  ctx.fillStyle = '#4c1d95';
  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = 1.5;

  // Left wing
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy);
  if (flapUp) {
    ctx.lineTo(x, y);
    ctx.lineTo(x + 8, cy + 2);
  } else {
    ctx.lineTo(x, y + height);
    ctx.lineTo(x + 8, cy + 4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right wing
  ctx.beginPath();
  ctx.moveTo(cx + 4, cy);
  if (flapUp) {
    ctx.lineTo(x + width, y);
    ctx.lineTo(x + width - 8, cy + 2);
  } else {
    ctx.lineTo(x + width, y + height);
    ctx.lineTo(x + width - 8, cy + 4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Body & ears
  ctx.fillStyle = '#312e81';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1, 7, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy - 3);
  ctx.lineTo(cx - 7, cy - 10);
  ctx.lineTo(cx - 1, cy - 5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 5, cy - 3);
  ctx.lineTo(cx + 7, cy - 10);
  ctx.lineTo(cx + 1, cy - 5);
  ctx.fill();

  // Glowing Twilight Town eyes
  ctx.fillStyle = '#facc15';
  ctx.fillRect(cx - 4, cy - 2, 2, 2);
  ctx.fillRect(cx + 2, cy - 2, 2, 2);
}

export const GhostBordemGame: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteRef = useRef<HTMLImageElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [canvasSize, setCanvasSize] = useState(getViewportCanvasSize);
  const [muted, setMuted] = useState<boolean>(false);
  const mutedRef = useRef<boolean>(false);
  mutedRef.current = muted;

  const [uiState, setUiState] = useState<{
    status: 'ready' | 'playing' | 'gameover';
    score: number;
    highScore: number;
  }>(() => {
    let saved = 0;
    try {
      saved = Number(localStorage.getItem('gtr_bordem_high_score') || '0') || 0;
    } catch {
      saved = 0;
    }
    return { status: 'ready', score: 0, highScore: saved };
  });

  const initialGroundY = canvasSize.height - 42;
  const gameRef = useRef({
    status: 'ready' as 'ready' | 'playing' | 'gameover',
    canvasW: canvasSize.width,
    canvasH: canvasSize.height,
    groundY: initialGroundY,
    playerY: initialGroundY - PLAYER_H,
    playerVy: 0,
    isGrounded: true,
    speed: 5.4,
    score: 0,
    highScore: uiState.highScore,
    frame: 0,
    nextSpawnIn: 45,
    obstacles: [] as Obstacle[],
    groundOffset: 0,
    bgOffset: 0,
  });

  useEffect(() => {
    const handleResize = () => {
      const next = getViewportCanvasSize();
      setCanvasSize((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next
      );
      const g = gameRef.current;
      g.canvasW = next.width;
      g.canvasH = next.height;
      g.groundY = next.height - 42;
      if (g.isGrounded) {
        g.playerY = g.groundY - PLAYER_H;
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const getAudioCtx = (): AudioContext | null => {
    if (mutedRef.current || typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audioCtxRef.current = new Ctx();
      }
    }
    return audioCtxRef.current;
  };

  const triggerJumpOrRestart = () => {
    const g = gameRef.current;
    if (g.status === 'ready') {
      g.status = 'playing';
      g.score = 0;
      g.speed = 5.4;
      g.obstacles = [];
      g.nextSpawnIn = 40;
      g.playerY = g.groundY - PLAYER_H;
      g.playerVy = JUMP_VELOCITY;
      g.isGrounded = false;
      playJumpSound(getAudioCtx());
      setUiState({ status: 'playing', score: 0, highScore: g.highScore });
      return;
    }

    if (g.status === 'gameover') {
      g.status = 'playing';
      g.score = 0;
      g.speed = 5.4;
      g.obstacles = [];
      g.nextSpawnIn = 40;
      g.playerY = g.groundY - PLAYER_H;
      g.playerVy = 0;
      g.isGrounded = true;
      setUiState({ status: 'playing', score: 0, highScore: g.highScore });
      return;
    }

    if (g.status === 'playing' && g.isGrounded) {
      g.playerVy = JUMP_VELOCITY;
      g.isGrounded = false;
      playJumpSound(getAudioCtx());
    }
  };

  useEffect(() => {
    const img = new Image();
    img.src = '/ghost-runner.png';
    spriteRef.current = img;
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        triggerJumpOrRestart();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderScene = () => {
      const g = gameRef.current;
      const cw = g.canvasW;
      const ch = g.canvasH;
      const gy = g.groundY;
      g.frame += 1;

      if (g.status === 'playing') {
        g.speed = Math.min(11.5, 5.4 + g.score * 0.0025);
        g.groundOffset = (g.groundOffset + g.speed) % 40;
        g.bgOffset = (g.bgOffset + g.speed * 0.25) % cw;

        // Player physics
        g.playerVy += GRAVITY;
        g.playerY += g.playerVy;
        if (g.playerY >= gy - PLAYER_H) {
          g.playerY = gy - PLAYER_H;
          g.playerVy = 0;
          g.isGrounded = true;
        }

        // Spawn obstacles
        g.nextSpawnIn -= 1;
        if (g.nextSpawnIn <= 0) {
          const spawnBat = g.score > 120 && Math.random() < 0.36;
          if (spawnBat) {
            const highBat = Math.random() < 0.45;
            g.obstacles.push({
              kind: 'bat',
              x: cw + 20,
              y: highBat ? gy - 76 : gy - 48,
              width: 34,
              height: 24,
              variant: Math.floor(Math.random() * 4),
              wingPhase: 0,
            });
          } else {
            const wide = g.score > 220 && Math.random() < 0.3;
            g.obstacles.push({
              kind: 'cereal',
              x: cw + 20,
              y: gy - 26,
              width: wide ? 44 : 32,
              height: 26,
              variant: Math.floor(Math.random() * 4),
              wingPhase: 0,
            });
          }
          const minGap = Math.max(44, 82 - Math.floor(g.speed * 3));
          g.nextSpawnIn = minGap + Math.floor(Math.random() * 45);
        }

        // Update obstacles & check collisions
        const pBox = {
          x: PLAYER_X + 10,
          y: g.playerY + 8,
          w: PLAYER_W - 20,
          h: PLAYER_H - 12,
        };

        for (let i = g.obstacles.length - 1; i >= 0; i--) {
          const obs = g.obstacles[i];
          obs.x -= obs.kind === 'bat' ? g.speed * 1.12 : g.speed;
          obs.wingPhase += 0.28;

          const oBox = {
            x: obs.x + 4,
            y: obs.y + 4,
            w: obs.width - 8,
            h: obs.height - 6,
          };

          const hit =
            pBox.x < oBox.x + oBox.w &&
            pBox.x + pBox.w > oBox.x &&
            pBox.y < oBox.y + oBox.h &&
            pBox.y + pBox.h > oBox.y;

          if (hit) {
            g.status = 'gameover';
            if (g.score > g.highScore) {
              g.highScore = g.score;
              try {
                localStorage.setItem('gtr_bordem_high_score', String(g.highScore));
              } catch {
                // Ignore storage errors
              }
            }
            playDeathSound(getAudioCtx());
            setUiState({ status: 'gameover', score: g.score, highScore: g.highScore });
            break;
          }

          if (obs.x + obs.width < -20) {
            g.obstacles.splice(i, 1);
          }
        }

        if (g.status === 'playing') {
          g.score += 1;
          if (g.frame % 6 === 0) {
            setUiState({ status: 'playing', score: g.score, highScore: g.highScore });
          }
        }
      }

      // --- Draw Twilight Town / Doopliss Sky ---
      const sky = ctx.createLinearGradient(0, 0, 0, gy);
      sky.addColorStop(0, '#160b2b');
      sky.addColorStop(0.5, '#34195e');
      sky.addColorStop(1, '#6d2d73');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, cw, gy);

      // Twinkling stars
      ctx.fillStyle = '#fde68a';
      for (let s = 0; s < 18; s++) {
        const sx = ((s * 97 + 23) % (cw - 20)) + 10;
        const sy = ((s * 53 + 11) % 100) + 12;
        const alpha = 0.35 + 0.5 * Math.abs(Math.sin(g.frame * 0.03 + s));
        ctx.globalAlpha = alpha;
        ctx.fillRect(sx, sy, s % 3 === 0 ? 3 : 2, s % 3 === 0 ? 3 : 2);
      }
      ctx.globalAlpha = 1;

      // Glowing Twilight Moon
      const moonX = cw - 85;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
      ctx.beginPath();
      ctx.arc(moonX, 56, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(moonX, 56, 22, 0, Math.PI * 2);
      ctx.fill();

      // Parallax Twilight Town crooked rooftops, pines & Creepy Steeple silhouettes
      ctx.fillStyle = '#24113f';
      for (let rep = 0; rep < 2; rep++) {
        const bx = rep * cw - g.bgOffset;
        // Crooked steeple
        ctx.beginPath();
        ctx.moveTo(bx + 90, gy);
        ctx.lineTo(bx + 102, gy - 78);
        ctx.lineTo(bx + 115, gy - 102);
        ctx.lineTo(bx + 128, gy - 78);
        ctx.lineTo(bx + 140, gy);
        ctx.closePath();
        ctx.fill();

        // Twilight Town crooked houses
        ctx.fillRect(bx + 200, gy - 46, 52, 46);
        ctx.beginPath();
        ctx.moveTo(bx + 192, gy - 46);
        ctx.lineTo(bx + 228, gy - 72);
        ctx.lineTo(bx + 258, gy - 46);
        ctx.fill();

        ctx.fillRect(bx + 360, gy - 38, 46, 38);
        ctx.beginPath();
        ctx.moveTo(bx + 354, gy - 38);
        ctx.lineTo(bx + 382, gy - 62);
        ctx.lineTo(bx + 412, gy - 38);
        ctx.fill();

        // Twisted pines
        for (const px of [35, 300, 480, 580]) {
          ctx.beginPath();
          ctx.moveTo(bx + px, gy - 48);
          ctx.lineTo(bx + px - 16, gy);
          ctx.lineTo(bx + px + 16, gy);
          ctx.closePath();
          ctx.fill();
        }

        // Glowing warm cottage windows
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(bx + 214, gy - 32, 8, 10);
        ctx.fillRect(bx + 230, gy - 32, 8, 10);
        ctx.fillRect(bx + 374, gy - 26, 8, 9);
        ctx.fillStyle = '#24113f';
      }

      // Ground & Twilight Turf
      ctx.fillStyle = '#1b0e30';
      ctx.fillRect(0, gy, cw, ch - gy);
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(0, gy, cw, 5);
      ctx.fillStyle = '#a78bfa';
      for (let gx = -g.groundOffset; gx < cw; gx += 40) {
        ctx.fillRect(gx, gy + 12, 16, 3);
        ctx.fillRect(gx + 22, gy + 22, 10, 2);
      }

      // Obstacles
      for (const obs of g.obstacles) {
        if (obs.kind === 'cereal') {
          drawCerealBowl(ctx, obs);
        } else {
          drawBat(ctx, obs);
        }
      }

      // Player Ghost Sprite
      const bob =
        g.status === 'playing' && g.isGrounded ? Math.sin(g.frame * 0.35) * 2.5 : 0;
      const drawY = g.playerY + bob;
      if (spriteRef.current && spriteRef.current.complete && spriteRef.current.naturalWidth > 0) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(spriteRef.current, PLAYER_X, drawY, PLAYER_W, PLAYER_H);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(PLAYER_X + 8, drawY + 6, PLAYER_W - 16, PLAYER_H - 12);
      }

      // Score HUD
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e9d5ff';
      ctx.fillText(
        `HI ${String(g.highScore).padStart(5, '0')}   ${String(g.score).padStart(5, '0')}`,
        cw - 14,
        24
      );

      // Overlays
      if (g.status === 'ready') {
        ctx.fillStyle = 'rgba(15, 10, 28, 0.52)';
        ctx.fillRect(0, 0, cw, ch);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a';
        ctx.font = cw < 500 ? 'bold 16px monospace' : 'bold 18px monospace';
        ctx.fillText("GH0ST3CH's Bordem Game", cw / 2, ch / 2 - 14);
        ctx.fillStyle = '#f3e8ff';
        ctx.font = cw < 500 ? '12px monospace' : '13px monospace';
        ctx.fillText('Tap / Click or Press Spacebar to Start', cw / 2, ch / 2 + 14);
      } else if (g.status === 'gameover') {
        ctx.fillStyle = 'rgba(15, 10, 28, 0.6)';
        ctx.fillRect(0, 0, cw, ch);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 20px monospace';
        ctx.fillText('GAME OVER', cw / 2, ch / 2 - 16);
        ctx.fillStyle = '#fde68a';
        ctx.font = cw < 500 ? '12px monospace' : '13px monospace';
        ctx.fillText(
          `Score: ${g.score} — Tap or Spacebar to Retry`,
          cw / 2,
          ch / 2 + 14
        );
      }

      rafId = requestAnimationFrame(renderScene);
    };

    rafId = requestAnimationFrame(renderScene);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      style={{
        marginTop: '1rem',
        padding: canvasSize.width < 500 ? '0.6rem' : '0.9rem',
        borderRadius: '10px',
        background: 'rgba(22, 11, 43, 0.92)',
        border: '1px solid rgba(167, 139, 250, 0.35)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          marginBottom: '0.6rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#e9d5ff' }}>
          GH0ST3CH&apos;s Bordem Game
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setMuted((m) => !m)}
            title={muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {muted ? 'Muted' : 'SFX On'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const g = gameRef.current;
              g.status = 'ready';
              g.obstacles = [];
              g.score = 0;
              g.playerY = g.groundY - PLAYER_H;
              g.playerVy = 0;
              g.isGrounded = true;
              setUiState({ status: 'ready', score: 0, highScore: g.highScore });
            }}
          >
            <RotateCcw size={14} />
            Reset
          </button>
          {onClose && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Hide
            </button>
          )}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={canvasSize.width}
        height={canvasSize.height}
        onPointerDown={(e) => {
          e.preventDefault();
          triggerJumpOrRestart();
        }}
        style={{
          width: '100%',
          height: 'auto',
          display: 'block',
          borderRadius: '8px',
          border: '1px solid rgba(196, 181, 253, 0.3)',
          cursor: 'pointer',
          touchAction: 'manipulation',
          userSelect: 'none',
        }}
      />

      <p
        style={{
          margin: '0.55rem 0 0',
          fontSize: '0.8rem',
          color: '#c4b5fd',
          textAlign: 'center',
        }}
      >
        Controls: Press <strong>Spacebar</strong> (desktop) or <strong>Click / Tap</strong> the
        game window to jump. Dodge the bowls of cereal and flying bats!
      </p>
    </div>
  );
};
