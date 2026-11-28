import { useEffect, useRef, useState } from 'react';
import { GameShell, GameIntro, GameResultScreen, type GameProps } from '@/components/GameShell';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import type { GameResult } from '@/lib/types';

type Phase = 'intro' | 'playing' | 'paused' | 'over';
type Mode = 'classic' | 'endless';

const SYMBOLS = [
  { id: 0, color: '#A855F7', glow: 'rgba(168,85,247,0.7)' },
  { id: 1, color: '#22D3EE', glow: 'rgba(34,211,238,0.7)' },
  { id: 2, color: '#FF3D71', glow: 'rgba(255,61,113,0.7)' },
  { id: 3, color: '#FFD700', glow: 'rgba(255,215,0,0.7)' },
  { id: 4, color: '#4ADE80', glow: 'rgba(74,222,128,0.7)' },
  { id: 5, color: '#60A5FA', glow: 'rgba(96,165,250,0.7)' },
];

export function EchoArena({ onExit, onFinish }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [mode, setMode] = useState<Mode>('classic');
  const [result, setResult] = useState<{ score: number; dt: number; exp: number; leveledUp: boolean; newAchs: { code: string; title: string; description: string; rarity: string; icon: string }[]; best: number; won: boolean; duration: number } | null>(null);

  const [sequence, setSequence] = useState<number[]>([]);
  const [inputIdx, setInputIdx] = useState(0);
  const [showIdx, setShowIdx] = useState(-1);
  const [watching, setWatching] = useState(false);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [round, setRound] = useState(0);
  const [perfect, setPerfect] = useState(true);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [muted, setMuted] = useState(false);
  const [flash, setFlash] = useState<number | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const roundRef = useRef(0);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const perfectRef = useRef(true);
  const livesRef = useRef(3);
  const startTimeRef = useRef(0);
  const modeRef = useRef<Mode>('classic');

  const beep = (freq: number) => {
    if (muted) return;
    try {
      if (!audioRef.current) audioRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const ctx = audioRef.current;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = freq;
      o.type = 'sine';
      g.gain.setValueAtTime(0.15, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      o.start();
      o.stop(ctx.currentTime + 0.25);
    } catch { /* ignore */ }
  };

  const startGame = () => {
    setPhase('playing');
    setScore(0); scoreRef.current = 0;
    setCombo(0); comboRef.current = 0;
    setMaxCombo(0); maxComboRef.current = 0;
    setPerfect(true); perfectRef.current = true;
    setLives(mode === 'endless' ? 999 : 3); livesRef.current = mode === 'endless' ? 999 : 3;
    setRound(0); roundRef.current = 0;
    modeRef.current = mode;
    startTimeRef.current = performance.now();
    nextRound([]);
  };

  const nextRound = (prev: number[]) => {
    const len = prev.length + 1;
    const maxSym = Math.min(SYMBOLS.length, 3 + Math.floor(len / 3));
    const next = [...prev, Math.floor(Math.random() * maxSym)];
    roundRef.current = len;
    setRound(len);
    setSequence(next);
    setInputIdx(0);
    playSequence(next);
  };

  const playSequence = (seq: number[]) => {
    setWatching(true);
    let i = 0;
    const step = () => {
      if (i >= seq.length) {
        setShowIdx(-1);
        setWatching(false);
        return;
      }
      setShowIdx(seq[i]);
      setFlash(seq[i]);
      beep(300 + seq[i] * 80);
      setTimeout(() => { setFlash(null); }, 350);
      i++;
      setTimeout(step, 600);
    };
    setTimeout(step, 400);
  };

  const tap = (id: number) => {
    if (watching || phase !== 'playing') return;
    setFlash(id);
    beep(300 + id * 80);
    setTimeout(() => setFlash(null), 200);
    if (id === sequence[inputIdx]) {
      const newCombo = comboRef.current + 1;
      comboRef.current = newCombo;
      setCombo(newCombo);
      if (newCombo > maxComboRef.current) { maxComboRef.current = newCombo; setMaxCombo(newCombo); }
      const gain = 10 * (1 + Math.floor(newCombo / 5));
      scoreRef.current += gain;
      setScore(scoreRef.current);
      const ni = inputIdx + 1;
      setInputIdx(ni);
      if (ni >= sequence.length) {
        // round complete
        const bonus = perfectRef.current ? 50 : 0;
        scoreRef.current += bonus;
        setScore(scoreRef.current);
        setTimeout(() => nextRound(sequence), 600);
      }
    } else {
      // wrong
      perfectRef.current = false;
      setPerfect(false);
      comboRef.current = 0;
      setCombo(0);
      if (modeRef.current !== 'endless') {
        livesRef.current -= 1;
        setLives(livesRef.current);
        if (livesRef.current <= 0) {
          finish();
          return;
        }
      } else {
        // endless: just reset combo, replay sequence
        setInputIdx(0);
        playSequence(sequence);
        return;
      }
      setInputIdx(0);
      playSequence(sequence);
    }
  };

  const finish = async () => {
    const duration = Math.floor((performance.now() - startTimeRef.current) / 1000);
    const won = roundRef.current >= 10;
    const gameResult: GameResult = {
      gameId: 'echo_arena',
      score: scoreRef.current,
      expEarned: Math.floor(scoreRef.current / 8),
      dtEarned: 15 + Math.floor(scoreRef.current / 100),
      durationSec: duration,
      won,
      meta: { maxCombo: maxComboRef.current, perfect: perfectRef.current },
    };
    const res = await onFinish(gameResult);
    setResult({
      score: scoreRef.current,
      dt: gameResult.dtEarned,
      exp: gameResult.expEarned,
      leveledUp: res.leveledUp,
      newAchs: res.newAchievements as never,
      best: scoreRef.current,
      won,
      duration,
    });
    setPhase('over');
  };

  // Auto-finish on victory in classic at round 15
  useEffect(() => {
    if (phase === 'playing' && round >= 15 && modeRef.current === 'classic' && !watching) {
      finish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, watching, phase]);

  return (
    <GameShell gameId="echo_arena" phase={phase} onExit={onExit}>
      {phase === 'intro' && (
        <GameIntro
          gameId="echo_arena"
          onStart={startGame}
          onExit={onExit}
          accent="cyan"
          instructions={
            <>
              <div className="flex gap-2 mb-3">
                <button onClick={() => setMode('classic')} className={`flex-1 py-2 rounded-lg text-sm font-semibold ${mode === 'classic' ? 'bg-accent-cyan/20 border border-accent-cyan text-white' : 'bg-bg-elevated border border-white/10 text-white/60'}`}>Classic · 15 rounds</button>
                <button onClick={() => setMode('endless')} className={`flex-1 py-2 rounded-lg text-sm font-semibold ${mode === 'endless' ? 'bg-accent-cyan/20 border border-accent-cyan text-white' : 'bg-bg-elevated border border-white/10 text-white/60'}`}>Endless</button>
              </div>
              <ul className="space-y-1.5 text-sm text-white/70">
                <li className="flex gap-2"><span className="text-accent-cyan">•</span> Watch the sequence of glowing symbols.</li>
                <li className="flex gap-2"><span className="text-accent-cyan">•</span> Repeat it back by tapping the symbols in order.</li>
                <li className="flex gap-2"><span className="text-accent-cyan">•</span> Each correct tap builds your combo for bonus points.</li>
                <li className="flex gap-2"><span className="text-accent-cyan">•</span> A perfect round (no mistakes) gives +50 bonus. Survive 15 rounds to win.</li>
              </ul>
            </>
          }
        />
      )}
      {phase === 'playing' && (
        <div className="h-full flex flex-col">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="glass rounded-lg px-3 py-1.5 text-xs font-mono">
              <span className="text-white/50">Round </span><span className="text-accent-cyan font-bold">{round}</span>
              <span className="text-white/30 mx-2">|</span>
              <span className="text-yellow-400">{score}</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setMuted(!muted)} className="glass rounded-lg w-9 h-9 flex items-center justify-center">
                <Icon name={muted ? 'VolumeX' : 'Volume2'} size={16} />
              </button>
              <button onClick={() => setPhase('paused')} className="glass rounded-lg w-9 h-9 flex items-center justify-center">
                <Icon name="Pause" size={16} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-center gap-4 py-2">
            <div className="text-xs text-white/50">Combo <span className="text-accent-purple font-bold text-sm">{combo}x</span></div>
            {mode === 'classic' && (
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className={`w-2 h-2 rounded-full ${i < lives ? 'bg-accent-cyan' : 'bg-white/15'}`} />
                ))}
              </div>
            )}
            {!perfect && <span className="text-[10px] text-orange-400">no bonus</span>}
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-6">
            <div className="text-sm text-white/50 mb-6 h-5">
              {watching ? <span className="animate-pulse text-accent-cyan">Watch...</span> : <span className="text-accent-purple">Your turn — repeat the sequence</span>}
            </div>
            <div className="grid grid-cols-3 gap-3 w-full max-w-xs">
              {SYMBOLS.slice(0, 6).map((s) => {
                const lit = flash === s.id;
                return (
                  <button
                    key={s.id}
                    onTouchStart={(e) => { e.preventDefault(); tap(s.id); }}
                    onClick={() => tap(s.id)}
                    disabled={watching}
                    className="aspect-square rounded-2xl transition-all duration-150 disabled:cursor-default"
                    style={{
                      background: lit ? s.color : `${s.color}25`,
                      boxShadow: lit ? `0 0 30px ${s.glow}, 0 0 60px ${s.glow}` : 'none',
                      transform: lit ? 'scale(1.08)' : 'scale(1)',
                      opacity: watching && !lit ? 0.5 : 1,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 bg-bg-base/80 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="glass rounded-2xl p-5 w-full max-w-xs text-center">
            <Icon name="Pause" size={32} className="mx-auto text-accent-cyan mb-3" />
            <div className="text-lg font-extrabold mb-4">Paused</div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => { finish(); }} className="flex-1">Quit</Button>
              <Button variant="cyan" onClick={() => setPhase('playing')} className="flex-[2]">Resume</Button>
            </div>
          </div>
        </div>
      )}
      {phase === 'over' && result && (
        <GameResultScreen
          won={result.won}
          score={result.score}
          dt={result.dt}
          exp={result.exp}
          best={result.best}
          leveledUp={result.leveledUp}
          newAchievements={result.newAchs ?? []}
          onReplay={startGame}
          onExit={onExit}
        />
      )}
    </GameShell>
  );
}
