import { useEffect, useState } from 'react';
import { usePlayer } from '@/lib/usePlayer';
import { BottomNav, type Tab } from '@/components/BottomNav';
import { LoadingScreen } from '@/components/LoadingScreen';
import { Toaster, toastAchievement, toastLevelUp, toastReward } from '@/components/Toaster';
import { Dashboard } from '@/pages/Dashboard';
import { GamesHub } from '@/pages/GamesHub';
import { Leaderboard } from '@/pages/Leaderboard';
import { Achievements } from '@/pages/Achievements';
import { Profile } from '@/pages/Profile';
import { VoidSurvivor } from '@/games/VoidSurvivor';
import { EchoArena } from '@/games/EchoArena';
import { QuantumShift } from '@/games/QuantumShift';
import { ShadowHeist } from '@/games/ShadowHeist';
import { TowerBreaker } from '@/games/TowerBreaker';
import type { GameId, GameResult } from '@/lib/types';
import { isInsideTelegram } from '@/lib/telegram';
import { Icon } from '@/components/Icon';

type View = { tab: Tab } | { game: GameId };

export default function App() {
  const ctx = usePlayer();
  const [view, setView] = useState<View>({ tab: 'home' });
  const [showTelegramNotice, setShowTelegramNotice] = useState(false);

  useEffect(() => {
    if (!ctx.loading && !isInsideTelegram()) {
      const dismissed = sessionStorage.getItem('tg_notice_dismissed');
      if (!dismissed) setShowTelegramNotice(true);
    }
  }, [ctx.loading]);

  const playGame = (id: string) => setView({ game: id as GameId });
  const exitGame = () => setView({ tab: 'games' });

  const handleFinish = async (result: GameResult) => {
    const res = await ctx.submitGameResult(result);
    toastReward(result.dtEarned, result.expEarned);
    if (res.leveledUp) toastLevelUp(ctx.player.level);
    for (const a of res.newAchievements) toastAchievement({ code: a.code, title: a.title, description: a.description, category: '', rarity: a.rarity as 'common', icon: a.icon, exp_reward: 0, dt_reward: 0 });
    return res;
  };

  if (ctx.loading) return <><LoadingScreen /><Toaster /></>;

  // Game view
  if ('game' in view) {
    const props = { onExit: exitGame, onFinish: handleFinish };
    return (
      <>
        {view.game === 'void_survivor' && <VoidSurvivor {...props} />}
        {view.game === 'echo_arena' && <EchoArena {...props} />}
        {view.game === 'quantum_shift' && <QuantumShift {...props} />}
        {view.game === 'shadow_heist' && <ShadowHeist {...props} />}
        {view.game === 'tower_breaker' && <TowerBreaker {...props} />}
        <Toaster />
      </>
    );
  }

  const tab = view.tab;
  const navigate = (t: Tab) => setView({ tab: t });

  return (
    <div className="app-bg min-h-screen text-white">
      <div className="relative z-10 mx-auto max-w-md px-4 pt-3 pb-24 min-h-screen">
        {tab === 'home' && <Dashboard ctx={ctx} onPlay={playGame} onNavigate={navigate} />}
        {tab === 'games' && <GamesHub ctx={ctx} onPlay={playGame} />}
        {tab === 'leaderboard' && <Leaderboard playerId={ctx.player.id} />}
        {tab === 'achievements' && <Achievements ctx={ctx} />}
        {tab === 'profile' && <Profile ctx={ctx} onPlay={playGame} />}
      </div>
      <BottomNav active={tab} onChange={navigate} />
      <Toaster />
      {showTelegramNotice && <TelegramNotice onClose={() => { setShowTelegramNotice(false); sessionStorage.setItem('tg_notice_dismissed', '1'); }} />}
    </div>
  );
}

function TelegramNotice({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed bottom-24 inset-x-0 z-50 px-4 animate-slide-up">
      <div className="mx-auto max-w-md glass rounded-2xl p-4 shadow-glow border-accent-cyan/30">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent-cyan/15 text-accent-cyan flex items-center justify-center shrink-0">
            <Icon name="Send" size={20} />
          </div>
          <div className="flex-1">
            <div className="font-bold text-sm">Running outside Telegram</div>
            <div className="text-xs text-white/55 mt-1">DARKGAMES is built for Telegram Mini Apps. Open it inside Telegram for the full experience (auto-login, avatar, haptics). Your progress is saved either way.</div>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white shrink-0"><Icon name="X" size={18} /></button>
        </div>
      </div>
    </div>
  );
}
