import { useEffect, useState } from 'react';
import { Card, Badge } from '@/components/ui';
import { Icon, Avatar } from '@/components/Icon';
import { supabase } from '@/lib/supabase';
import { RANK_INFO, type RankTier } from '@/lib/types';
import { formatNumber } from '@/lib/utils';

type Leader = { id: string; username: string; avatar_url: string | null; rating: number; level: number; rank_tier: RankTier; games_played: number };
type Tab = 'global' | 'weekly' | 'friends';

export function Leaderboard({ playerId }: { playerId: string }) {
  const [tab, setTab] = useState<Tab>('global');
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [loading, setLoading] = useState(true);
  const [myRank, setMyRank] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      let rows: Leader[] = [];
      if (tab === 'global') {
        const { data } = await supabase.from('players').select('id, username, avatar_url, rating, level, rank_tier, games_played').order('rating', { ascending: false }).limit(50);
        rows = (data ?? []) as Leader[];
      } else if (tab === 'weekly') {
        const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
        const { data: sess } = await supabase.from('match_history').select('player_id, score').gte('played_at', weekAgo);
        const totals = new Map<string, number>();
        (sess ?? []).forEach((s: { player_id: string; score: number }) => totals.set(s.player_id, (totals.get(s.player_id) ?? 0) + s.score));
        const ids = [...totals.keys()];
        if (ids.length) {
          const { data: p } = await supabase.from('players').select('id, username, avatar_url, rating, level, rank_tier, games_played').in('id', ids);
          rows = ((p ?? []) as Leader[]).map((pl) => ({ ...pl, rating: totals.get(pl.id) ?? 0 })).sort((a, b) => b.rating - a.rating);
        }
      } else {
        const { data: fr } = await supabase.from('friends').select('friend_id').eq('player_id', playerId);
        const friendIds = (fr ?? []).map((f: { friend_id: string }) => f.friend_id);
        const ids = [playerId, ...friendIds];
        const { data } = await supabase.from('players').select('id, username, avatar_url, rating, level, rank_tier, games_played').in('id', ids).order('rating', { ascending: false });
        rows = (data ?? []) as Leader[];
      }
      setLeaders(rows);
      setMyRank(rows.findIndex((r) => r.id === playerId) + 1 || null);
      setLoading(false);
    })();
  }, [tab, playerId]);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'global', label: 'Global Top' },
    { id: 'weekly', label: 'Weekly Top' },
    { id: 'friends', label: 'Friends Top' },
  ];

  return (
    <div className="space-y-4 pb-4">
      <header className="pt-2">
        <h1 className="text-2xl font-extrabold flex items-center gap-2"><Icon name="Trophy" className="text-yellow-400" /> Leaderboard</h1>
        <p className="text-sm text-white/50 mt-1">Climb the ranks. Earn glory.</p>
      </header>

      <div className="flex gap-1.5 p-1 rounded-xl bg-bg-card border border-white/8">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${tab === t.id ? 'bg-accent-purple text-white shadow-neon' : 'text-white/50 hover:text-white/80'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {myRank && myRank > 0 && (
        <Card className="p-3 flex items-center gap-3 border-accent-purple/30">
          <span className="text-sm font-bold text-accent-purple w-8 text-center">#{myRank}</span>
          <span className="text-xs text-white/60">Your position</span>
        </Card>
      )}

      <div className="space-y-2">
        {loading && <Card className="p-4 text-center text-white/40 text-sm">Loading ranks...</Card>}
        {!loading && leaders.length === 0 && <Card className="p-4 text-center text-white/40 text-sm">No entries yet.</Card>}
        {leaders.map((l, i) => {
          const rank = i + 1;
          const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : null;
          return (
            <Card key={l.id} className={`p-3 flex items-center gap-3 ${rank <= 3 ? 'border-yellow-500/20' : ''}`}>
              <span className={`w-7 text-center font-extrabold ${rank === 1 ? 'text-yellow-400' : rank === 2 ? 'text-white/70' : rank === 3 ? 'text-orange-400' : 'text-white/40'}`}>
                {medal ?? `#${rank}`}
              </span>
              <Avatar name={l.username} url={l.avatar_url} size={36} />
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{l.username}</div>
                <div className="flex items-center gap-2 text-[10px] text-white/45">
                  <span>L{l.level}</span>
                  <span style={{ color: rankColor(l.rank_tier) }}>{RANK_INFO[l.rank_tier].label}</span>
                  <span>{l.games_played} games</span>
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono font-bold text-accent-cyan">{formatNumber(l.rating)}</div>
                <div className="text-[9px] text-white/40 uppercase">points</div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function rankColor(t: RankTier): string {
  return { iron: '#8B8B8B', silver: '#C0C0C0', gold: '#FFD700', platinum: '#7FFFD4', diamond: '#22D3EE', master: '#A855F7', grandmaster: '#FF3D71' }[t];
}
