import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase';
import { getTelegramUser, readyTelegram, isInsideTelegram } from './telegram';
import {
  type Player,
  type GameResult,
  type Achievement,
  type PlayerAchievement,
  type Task,
  type PlayerTask,
  type NotificationItem,
  type MatchHistoryItem,
  type BestScore,
  type RankTier,
  levelFromExp,
  rankFromRating,
} from './types';

const LOCAL_KEY = 'darkgames_player_v2';

interface LocalState {
  player: Player;
  achievements: string[];
  tasks: PlayerTask[];
  notifications: NotificationItem[];
}

function makeGuestPlayer(): Player {
  const tgUser = getTelegramUser();
  const id = tgUser?.id ? `tg_${tgUser.id}` : `local_${Math.random().toString(36).slice(2, 10)}`;
  return {
    id: '00000000-0000-0000-0000-000000000000',
    platform_id: id,
    username: tgUser?.username || tgUser?.first_name || 'Operator',
    avatar_url: tgUser?.photo_url ?? null,
    level: 1,
    exp: 0,
    dark_tokens: 50,
    rating: 0,
    rank_tier: 'iron',
    games_played: 0,
    wins: 0,
    title: 'Rookie',
    avatar_frame: 'default',
    profile_bg: 'default',
    created_at: new Date().toISOString(),
    last_seen: new Date().toISOString(),
  };
}

function loadLocal(): LocalState | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LocalState;
  } catch {
    return null;
  }
}

function saveLocal(state: LocalState) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export interface PlayerContext {
  player: Player;
  loading: boolean;
  inTelegram: boolean;
  // live computed
  levelInfo: { level: number; expInto: number; expForNext: number };
  // data
  unlockedAchievements: string[];
  allAchievements: Achievement[];
  tasks: Task[];
  playerTasks: PlayerTask[];
  notifications: NotificationItem[];
  matchHistory: MatchHistoryItem[];
  bestScores: BestScore[];
  // actions
  submitGameResult: (result: GameResult) => Promise<{ dtEarned: number; expEarned: number; leveledUp: boolean; newAchievements: Achievement[] }>;
  claimTask: (taskCode: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  clearNotifications: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<Player, 'username' | 'title' | 'avatar_frame' | 'profile_bg' | 'avatar_url' | 'dark_tokens' | 'exp'>>) => Promise<void>;
  refresh: () => Promise<void>;
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}
function weekKey(): string {
  const d = new Date();
  const first = d.getDate() - d.getDay();
  return new Date(d.setDate(first)).toISOString().slice(0, 10);
}

export function usePlayer(): PlayerContext {
  const [player, setPlayer] = useState<Player>(() => loadLocal()?.player ?? makeGuestPlayer());
  const [loading, setLoading] = useState(true);
  const [unlockedAchievements, setUnlocked] = useState<string[]>(() => loadLocal()?.achievements ?? []);
  const [allAchievements, setAllAchievements] = useState<Achievement[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [playerTasks, setPlayerTasks] = useState<PlayerTask[]>(() => loadLocal()?.tasks ?? []);
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => loadLocal()?.notifications ?? []);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryItem[]>([]);
  const [bestScores, setBestScores] = useState<BestScore[]>([]);
  const playerRef = useRef(player);
  playerRef.current = player;

  const inTelegram = isInsideTelegram();

  // Init telegram + load player
  useEffect(() => {
    let mounted = true;
    readyTelegram();
    (async () => {
      if (!isSupabaseConfigured) {
        setLoading(false);
        return;
      }
      await ensurePlayer(mounted);
      await loadAll(mounted);
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensurePlayer = useCallback(async (mounted: boolean) => {
    const tgUser = getTelegramUser();
    const platformId = tgUser?.id ? `tg_${tgUser.id}` : `local_guest`;
    const { data: existing } = await supabase
      .from('players')
      .select('*')
      .eq('platform_id', platformId)
      .maybeSingle();

    if (existing) {
      if (mounted) setPlayer(existing as Player);
      // bump last_seen
      supabase.from('players').update({ last_seen: new Date().toISOString() }).eq('id', existing.id).then(() => {});
      return;
    }
    // create new
    const fresh = makeGuestPlayer();
    const { data: created, error } = await supabase
      .from('players')
      .insert({
        platform_id: platformId,
        username: fresh.username,
        avatar_url: fresh.avatar_url,
        dark_tokens: fresh.dark_tokens,
      })
      .select()
      .single();
    if (error) {
      // eslint-disable-next-line no-console
      console.warn('player create failed', error.message);
      return;
    }
    if (mounted) setPlayer(created as Player);
  }, []);

  const loadAll = useCallback(async (mounted: boolean) => {
    const pid = playerRef.current.id;
    if (!pid || pid === '00000000-0000-0000-0000-000000000000') return;
    const [ach, t, pt, notif, hist, best] = await Promise.all([
      supabase.from('achievements').select('*').order('category').order('rarity'),
      supabase.from('tasks').select('*').order('kind').order('code'),
      supabase.from('player_tasks').select('*').eq('player_id', pid).order('updated_at', { ascending: false }),
      supabase.from('notifications').select('*').eq('player_id', pid).order('created_at', { ascending: false }).limit(30),
      supabase.from('match_history').select('*').eq('player_id', pid).order('played_at', { ascending: false }).limit(20),
      supabase.from('best_scores').select('*').eq('player_id', pid),
    ]);
    if (!mounted) return;
    if (ach.data) setAllAchievements(ach.data as Achievement[]);
    if (t.data) setTasks(t.data as Task[]);
    if (pt.data) setPlayerTasks(pt.data as PlayerTask[]);
    if (notif.data) setNotifications(notif.data as NotificationItem[]);
    if (hist.data) setMatchHistory(hist.data as MatchHistoryItem[]);
    if (best.data) setBestScores(best.data as BestScore[]);

    // unlocked achievements
    const { data: unlocked } = await supabase.from('player_achievements').select('achievement_code').eq('player_id', pid);
    if (unlocked) setUnlocked(unlocked.map((u: { achievement_code: string }) => u.achievement_code));
  }, []);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const pid = playerRef.current.id;
    if (!pid || pid === '00000000-0000-0000-0000-000000000000') return;
    const { data } = await supabase.from('players').select('*').eq('id', pid).maybeSingle();
    if (data) setPlayer(data as Player);
    await loadAll(true);
  }, [loadAll]);

  // Persist to localStorage whenever state changes (fallback / offline safety)
  useEffect(() => {
    saveLocal({ player, achievements: unlockedAchievements, tasks: playerTasks, notifications });
  }, [player, unlockedAchievements, playerTasks, notifications]);

  const submitGameResult = useCallback<PlayerContext['submitGameResult']>(
    async (result) => {
      const pid = playerRef.current.id;
      const current = playerRef.current;
      const newAchs: Achievement[] = [];

      // Compute level-up
      const newExp = current.exp + result.expEarned;
      const beforeLevel = current.level;
      const after = levelFromExp(newExp);
      const leveledUp = after.level > beforeLevel;

      const newRating = current.rating + (result.won ? 25 : 5);
      const newRank: RankTier = rankFromRating(newRating);

      const newPlayer: Player = {
        ...current,
        exp: newExp,
        level: after.level,
        dark_tokens: current.dark_tokens + result.dtEarned,
        rating: newRating,
        rank_tier: newRank,
        games_played: current.games_played + 1,
        wins: current.wins + (result.won ? 1 : 0),
        last_seen: new Date().toISOString(),
      };
      setPlayer(newPlayer);

      if (isSupabaseConfigured && pid && pid !== '00000000-0000-0000-0000-000000000000') {
        await Promise.all([
          supabase.from('players').update({
            exp: newPlayer.exp,
            level: newPlayer.level,
            dark_tokens: newPlayer.dark_tokens,
            rating: newPlayer.rating,
            rank_tier: newPlayer.rank_tier,
            games_played: newPlayer.games_played,
            wins: newPlayer.wins,
            last_seen: newPlayer.last_seen,
          }).eq('id', pid),
          supabase.from('game_sessions').insert({
            player_id: pid,
            game_id: result.gameId,
            score: result.score,
            exp_earned: result.expEarned,
            dt_earned: result.dtEarned,
            duration_sec: result.durationSec,
            meta: result.meta ?? null,
          }),
          supabase.from('match_history').insert({
            player_id: pid,
            game_id: result.gameId,
            score: result.score,
            result: result.won ? 'win' : 'completed',
          }),
          supabase.from('rating_history').insert({
            player_id: pid,
            delta: result.won ? 25 : 5,
            reason: result.gameId,
          }),
          // best score upsert
          supabase.from('best_scores').upsert({
            player_id: pid,
            game_id: result.gameId,
            best_score: result.score,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'player_id,game_id' }),
        ]);

        // advance best_score only if greater (upsert above sets blindly; correct it)
        const prevBest = (await supabase.from('best_scores').select('*').eq('player_id', pid).eq('game_id', result.gameId).maybeSingle()).data as BestScore | null;
        if (prevBest && result.score < prevBest.best_score) {
          await supabase.from('best_scores').update({ best_score: prevBest.best_score }).eq('player_id', pid).eq('game_id', result.gameId);
        }

        // task progress
        await advanceTasks(pid, result);

        // achievement check
        newAchs.push(...(await checkAchievements(pid, newPlayer, result, leveledUp)));

        // notifications for level up + new achievements
        const notifInserts: { player_id: string; type: string; title: string; body: string | null }[] = [];
        if (leveledUp) notifInserts.push({ player_id: pid, type: 'level', title: `Level ${after.level} reached!`, body: 'Your operator rank has increased.' });
        for (const a of newAchs) notifInserts.push({ player_id: pid, type: 'achievement', title: `Achievement: ${a.title}`, body: a.description });
        if (notifInserts.length) {
          await supabase.from('notifications').insert(notifInserts);
          const { data: freshNotif } = await supabase.from('notifications').select('*').eq('player_id', pid).order('created_at', { ascending: false }).limit(30);
          if (freshNotif) setNotifications(freshNotif as NotificationItem[]);
        }

        // refresh unlocked + player tasks
        await loadAll(true);
      } else {
        // offline: still check achievement catalog if loaded
        const catalog = allAchievementsRef.current;
        const newlyUnlocked = checkAchievementsOffline(catalog, unlockedAchievements, newPlayer, result, leveledUp);
        if (newlyUnlocked.length) {
          setUnlocked((prev) => [...prev, ...newlyUnlocked.map((a) => a.code)]);
          newAchs.push(...newlyUnlocked);
        }
      }

      return { dtEarned: result.dtEarned, expEarned: result.expEarned, leveledUp, newAchievements: newAchs };
    },
    [loadAll],
  );

  // keep a ref of allAchievements for offline path
  const allAchievementsRef = useRef<Achievement[]>([]);
  allAchievementsRef.current = allAchievements;

  const advanceTasks = async (pid: string, result: GameResult) => {
    const today = todayKey();
    const week = weekKey();
    const { data: allTasks } = await supabase.from('tasks').select('*');
    if (!allTasks) return;
    for (const t of allTasks as Task[]) {
      const periodKey = t.kind === 'daily' ? today : week;
      const { data: existing } = await supabase.from('player_tasks').select('*').eq('player_id', pid).eq('task_code', t.code).eq('period_key', periodKey).maybeSingle();
      let progress = existing?.progress ?? 0;
      if (t.type === 'play') progress += 1;
      else if (t.type === 'score') progress += result.score;
      else if (t.type === 'win') progress += result.won ? 1 : 0;
      else if (t.type === 'allgames') {
        // count distinct games played today
        const { data: hist } = await supabase.from('match_history').select('game_id').eq('player_id', pid).gte('played_at', periodKey);
        const distinct = new Set(hist?.map((h: { game_id: string }) => h.game_id) ?? []);
        progress = distinct.size;
      }
      const completed = progress >= t.target;
      if (existing) {
        await supabase.from('player_tasks').update({ progress, completed, updated_at: new Date().toISOString() }).eq('id', existing.id);
      } else {
        await supabase.from('player_tasks').insert({ player_id: pid, task_code: t.code, period_key: periodKey, progress, completed, claimed: false });
      }
    }
  };

  const checkAchievements = async (pid: string, p: Player, result: GameResult, leveledUp: boolean): Promise<Achievement[]> => {
    const { data: catalog } = await supabase.from('achievements').select('*');
    if (!catalog) return [];
    const { data: unlockedRows } = await supabase.from('player_achievements').select('achievement_code').eq('player_id', pid);
    const unlocked = new Set((unlockedRows ?? []).map((r: { achievement_code: string }) => r.achievement_code));
    const toUnlock: Achievement[] = [];
    const c = catalog as Achievement[];
    const check = (code: string, cond: boolean) => {
      if (cond && !unlocked.has(code)) {
        const a = c.find((x) => x.code === code);
        if (a) toUnlock.push(a);
      }
    };
    check('first_blood', p.games_played >= 1);
    check('play_10', p.games_played >= 10);
    check('play_50', p.games_played >= 50);
    check('play_100', p.games_played >= 100);
    check('win_10', p.wins >= 10);
    check('win_50', p.wins >= 50);
    check('level_10', p.level >= 10);
    check('level_25', p.level >= 25);
    check('level_50', p.level >= 50);
    check('level_100', p.level >= 100);
    check('rich_100', p.dark_tokens >= 100);
    check('rich_1000', p.dark_tokens >= 1000);
    check('rich_10000', p.dark_tokens >= 10000);
    const hour = new Date().getHours();
    check('night_owl', hour >= 0 && hour < 4);
    check('early_bird', hour >= 4 && hour < 7);
    check('speedrun', result.durationSec > 0 && result.durationSec < 30);
    check('no_damage', result.won && (result.meta?.noDamage as boolean));
    if (result.gameId === 'void_survivor') {
      const dur = result.durationSec;
      check('survivor_1', dur >= 60);
      check('survivor_5', dur >= 300);
      check('survivor_boss', Boolean(result.meta?.bossKilled));
    }
    if (result.gameId === 'echo_arena') {
      check('echo_combo_10', (result.meta?.maxCombo as number) >= 10);
      check('echo_combo_25', (result.meta?.maxCombo as number) >= 25);
      check('echo_perfect', Boolean(result.meta?.perfect));
    }
    if (result.gameId === 'shadow_heist') {
      check('shadow_ghost', Boolean(result.meta?.undetected));
      check('shadow_master', (result.meta?.missionsCompleted as number) >= 5);
    }
    if (result.gameId === 'tower_breaker') {
      check('tower_destroyer', Boolean(result.meta?.oneShot));
      check('tower_combo', (result.meta?.maxCombo as number) >= 3);
    }
    if (result.gameId === 'quantum_shift') {
      check('quantum_solver', result.won);
      check('quantum_perfect', result.won && Boolean(result.meta?.underPar));
    }
    // streaks
    const { data: recent } = await supabase.from('match_history').select('result').eq('player_id', pid).order('played_at', { ascending: false }).limit(5);
    const streak = (recent ?? []).filter((r: { result: string }) => r.result === 'win').length;
    check('streak_3', streak >= 3);
    check('streak_5', streak >= 5);
    // all games
    const { data: distinctGames } = await supabase.from('match_history').select('game_id').eq('player_id', pid);
    check('all_games', new Set((distinctGames ?? []).map((r: { game_id: string }) => r.game_id)).size >= 5);

    for (const a of toUnlock) {
      await supabase.from('player_achievements').insert({ player_id: pid, achievement_code: a.code });
      // grant rewards
      await supabase.from('players').update({
        exp: p.exp + a.exp_reward,
        dark_tokens: p.dark_tokens + a.dt_reward,
      }).eq('id', pid);
      p.exp += a.exp_reward;
      p.dark_tokens += a.dt_reward;
    }
    setUnlocked((prev) => [...prev, ...toUnlock.map((a) => a.code)]);
    return toUnlock;
  };

  const checkAchievementsOffline = (catalog: Achievement[], alreadyUnlocked: string[], p: Player, result: GameResult, leveledUp: boolean): Achievement[] => {
    const unlocked = new Set(alreadyUnlocked);
    const toUnlock: Achievement[] = [];
    const check = (code: string, cond: boolean) => {
      if (cond && !unlocked.has(code)) {
        const a = catalog.find((x) => x.code === code);
        if (a) toUnlock.push(a);
      }
    };
    check('first_blood', p.games_played >= 1);
    check('level_10', p.level >= 10);
    check('level_25', p.level >= 25);
    check('rich_100', p.dark_tokens >= 100);
    check('rich_1000', p.dark_tokens >= 1000);
    check('play_10', p.games_played >= 10);
    void leveledUp;
    void result;
    return toUnlock;
  };

  const claimTask = useCallback<PlayerContext['claimTask']>(async (taskCode) => {
    const pid = playerRef.current.id;
    const t = tasks.find((x) => x.code === taskCode);
    if (!t) return;
    setPlayerTasks((prev) => prev.map((pt) => pt.task_code === taskCode ? { ...pt, claimed: true } : pt));
    setPlayer((p) => ({ ...p, dark_tokens: p.dark_tokens + t.dt_reward, exp: p.exp + t.exp_reward }));
    if (isSupabaseConfigured && pid) {
      await supabase.from('player_tasks').update({ claimed: true }).eq('player_id', pid).eq('task_code', taskCode);
      await supabase.from('players').update({ dark_tokens: playerRef.current.dark_tokens + t.dt_reward, exp: playerRef.current.exp + t.exp_reward }).eq('id', pid);
      await refresh();
    }
  }, [tasks, refresh]);

  const markNotificationRead = useCallback<PlayerContext['markNotificationRead']>(async (id) => {
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));
    if (isSupabaseConfigured) await supabase.from('notifications').update({ read: true }).eq('id', id);
  }, []);

  const clearNotifications = useCallback<PlayerContext['clearNotifications']>(async () => {
    const pid = playerRef.current.id;
    setNotifications([]);
    if (isSupabaseConfigured && pid) await supabase.from('notifications').delete().eq('player_id', pid);
  }, []);

  const updateProfile = useCallback<PlayerContext['updateProfile']>(async (patch) => {
    setPlayer((p) => ({ ...p, ...patch }));
    const pid = playerRef.current.id;
    if (isSupabaseConfigured && pid) {
      await supabase.from('players').update(patch).eq('id', pid);
    }
  }, []);

  const levelInfo = levelFromExp(player.exp);

  return {
    player,
    loading,
    inTelegram,
    levelInfo,
    unlockedAchievements,
    allAchievements,
    tasks,
    playerTasks,
    notifications,
    matchHistory,
    bestScores,
    submitGameResult,
    claimTask,
    markNotificationRead,
    clearNotifications,
    updateProfile,
    refresh,
  };
}
