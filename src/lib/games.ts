import type { GameMeta } from './types';

export const GAMES: GameMeta[] = [
  {
    id: 'void_survivor',
    title: 'Void Survivor',
    tagline: 'Survive the endless swarm',
    genre: 'Arena Survival',
    icon: 'Crosshair',
    accent: 'purple',
    description:
      'Pilot a lone drone through an endless void. Auto-firing weapons blast nearby threats — your only job is to survive. Collect XP orbs, pick upgrades, and outlast the bosses.',
    difficulty: 'Medium',
  },
  {
    id: 'echo_arena',
    title: 'Echo Arena',
    tagline: 'Match the pulse, hold the rhythm',
    genre: 'Rhythm / Memory',
    icon: 'Radio',
    accent: 'cyan',
    description:
      'Neon symbols light up in sequence. Memorize and repeat them back in perfect time. Build combos for huge multipliers. How long can you keep the rhythm alive?',
    difficulty: 'Easy',
  },
  {
    id: 'quantum_shift',
    title: 'Quantum Shift',
    tagline: 'Two worlds, one mind',
    genre: 'Spatial Puzzle',
    icon: 'Atom',
    accent: 'purple',
    description:
      'Navigate a grid that exists in two dimensions at once. Flip between them to pass through walls, ride platforms, and reach the exit. Every move counts.',
    difficulty: 'Hard',
  },
  {
    id: 'shadow_heist',
    title: 'Shadow Heist',
    tagline: 'Infiltrate. Extract. Vanish.',
    genre: 'Tactical Stealth',
    icon: 'Eye',
    accent: 'cyan',
    description:
      'A grid of corridors, patrolling guards, and watchful cameras. Plan every step, use your action points wisely, grab the objective, and slip out unseen.',
    difficulty: 'Hard',
  },
  {
    id: 'tower_breaker',
    title: 'Tower Breaker',
    tagline: 'Bring it all crashing down',
    genre: 'Physics Arcade',
    icon: 'Hammer',
    accent: 'purple',
    description:
      'Aim and launch projectiles at stacked towers of mixed materials. Topple the structure to the ground with limited ammo. Chain destruction for combo bonuses.',
    difficulty: 'Medium',
  },
];

export function getGame(id: string): GameMeta | undefined {
  return GAMES.find((g) => g.id === id);
}
