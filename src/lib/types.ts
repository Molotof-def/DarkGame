// Shared types for DARKGAMES

export type RankTier = 'iron' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'grandmaster';

export interface Player {
  id: string;
  platform_id: string;
  username: string;
  avatar_url: string | null;
  level: number;
  exp: number;
  dark_tokens: number;
  rating: number;
  rank_tier: RankTier;
  games_played: number;
  wins: number;
  title: string;
  avatar_frame: string;
  profile_bg: string;
  created_at: string;
  last_seen: string;
}

export interface GameResult {
  gameId: GameId;
  score: number;
  expEarned: number;
  dtEarned: number;
  durationSec: number;
  won: boolean;
  meta?: Record<string, unknown>;
}

export type GameId = 'void_survivor' | 'shadow_heist' | 'tower_breaker' | 'echo_arena' | 'quantum_shift';

export interface GameMeta {
  id: GameId;
  title: string;
  tagline: string;
  genre: string;
  icon: string;
  accent: 'purple' | 'cyan';
  description: string;
  difficulty: string;
}

export interface Achievement {
  code: string;
  title: string;
  description: string;
  category: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'secret';
  icon: string;
  exp_reward: number;
  dt_reward: number;
}

export interface PlayerAchievement {
  achievement_code: string;
  unlocked_at: string;
}

export interface Task {
  code: string;
  title: string;
  description: string;
  type: string;
  target: number;
  dt_reward: number;
  exp_reward: number;
  kind: 'daily' | 'weekly';
}

export interface PlayerTask {
  id: string;
  task_code: string;
  period_key: string;
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  read: boolean;
  created_at: string;
}

export interface MatchHistoryItem {
  id: string;
  game_id: string;
  score: number;
  result: string;
  played_at: string;
}

export interface BestScore {
  game_id: string;
  best_score: number;
}

// EXP needed to go from `level` to `level+1`
export function expForLevel(level: number): number {
  // Smooth curve: 100 at L1, ~9900 at L99
  return Math.floor(100 + level * level * 8);
}

export function totalExpForLevel(level: number): number {
  let total = 0;
  for (let i = 1; i < level; i++) total += expForLevel(i);
  return total;
}

export function levelFromExp(exp: number): { level: number; expInto: number; expForNext: number } {
  let level = 1;
  let remaining = exp;
  while (level < 100) {
    const need = expForLevel(level);
    if (remaining < need) break;
    remaining -= need;
    level++;
  }
  return { level, expInto: remaining, expForNext: expForLevel(level) };
}

export function rankFromRating(rating: number): RankTier {
  if (rating >= 4000) return 'grandmaster';
  if (rating >= 3000) return 'master';
  if (rating >= 2200) return 'diamond';
  if (rating >= 1500) return 'platinum';
  if (rating >= 900) return 'gold';
  if (rating >= 400) return 'silver';
  return 'iron';
}

export const RANK_ORDER: RankTier[] = ['iron', 'silver', 'gold', 'platinum', 'diamond', 'master', 'grandmaster'];

export const RANK_INFO: Record<RankTier, { label: string; min: number; next: number | null }> = {
  iron: { label: 'Iron', min: 0, next: 400 },
  silver: { label: 'Silver', min: 400, next: 900 },
  gold: { label: 'Gold', min: 900, next: 1500 },
  platinum: { label: 'Platinum', min: 1500, next: 2200 },
  diamond: { label: 'Diamond', min: 2200, next: 3000 },
  master: { label: 'Master', min: 3000, next: 4000 },
  grandmaster: { label: 'Grandmaster', min: 4000, next: null },
};
