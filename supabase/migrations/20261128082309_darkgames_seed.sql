/*
# DARKGAMES seed data: achievements, tasks, season, bot players

## Achievements (35)
Catalog across categories: gameplay, progression, highscore, activity, streak, secret.
Rarities: common, rare, epic, legendary, secret.

## Tasks
Daily + weekly mission templates with DT/EXP rewards.

## Season
One active season: "Neon Eclipse".

## Bot players
Synthetic players with fixed uuids so leaderboards aren't empty on first load. Idempotent.
*/

INSERT INTO achievements (code, title, description, category, rarity, icon, exp_reward, dt_reward) VALUES
('first_blood', 'First Blood', 'Complete your first game', 'gameplay', 'common', 'Swords', 50, 10),
('survivor_1', 'Void Initiate', 'Survive 60 seconds in Void Survivor', 'gameplay', 'common', 'Shield', 80, 15),
('survivor_5', 'Void Adept', 'Survive 300 seconds in Void Survivor', 'gameplay', 'rare', 'Shield', 200, 40),
('survivor_boss', 'Boss Slayer', 'Defeat a boss in Void Survivor', 'gameplay', 'rare', 'Skull', 250, 50),
('echo_combo_10', 'Pulse Chain', 'Hit a 10x combo in Echo Arena', 'gameplay', 'rare', 'Music', 150, 30),
('echo_combo_25', 'Resonance Master', 'Hit a 25x combo in Echo Arena', 'gameplay', 'epic', 'Music', 400, 80),
('echo_perfect', 'Flawless Pulse', 'Complete a perfect sequence in Echo Arena', 'gameplay', 'epic', 'Music', 300, 60),
('shadow_ghost', 'Ghost', 'Complete a Shadow Heist mission undetected', 'gameplay', 'epic', 'Eye', 300, 60),
('shadow_master', 'Infiltrator', 'Complete 5 Shadow Heist missions', 'gameplay', 'rare', 'Eye', 200, 40),
('tower_destroyer', 'Demolitionist', 'Destroy a tower in one shot in Tower Breaker', 'gameplay', 'rare', 'Hammer', 200, 40),
('tower_combo', 'Cascade', 'Achieve a 3x combo in Tower Breaker', 'gameplay', 'rare', 'Hammer', 200, 40),
('quantum_solver', 'Dimensional Thinker', 'Solve a Quantum Shift level', 'gameplay', 'common', 'Atom', 80, 15),
('quantum_perfect', 'Elegant Mind', 'Solve a Quantum Shift level under par', 'gameplay', 'epic', 'Atom', 350, 70),
('level_10', 'Rising Operator', 'Reach level 10', 'progression', 'common', 'TrendingUp', 100, 20),
('level_25', 'Veteran', 'Reach level 25', 'progression', 'rare', 'TrendingUp', 300, 60),
('level_50', 'Elite', 'Reach level 50', 'progression', 'epic', 'TrendingUp', 600, 120),
('level_100', 'Apex', 'Reach level 100', 'progression', 'legendary', 'Crown', 2000, 500),
('rich_100', 'Pocket Change', 'Hold 100 DarkTokens', 'progression', 'common', 'Coins', 50, 0),
('rich_1000', 'Wealthy', 'Hold 1000 DarkTokens', 'progression', 'rare', 'Coins', 200, 0),
('rich_10000', 'Tycoon', 'Hold 10000 DarkTokens', 'progression', 'legendary', 'Gem', 1000, 0),
('play_10', 'Dedicated', 'Play 10 games', 'activity', 'common', 'Gamepad2', 100, 20),
('play_50', 'Regular', 'Play 50 games', 'activity', 'rare', 'Gamepad2', 300, 60),
('play_100', 'Addicted', 'Play 100 games', 'activity', 'epic', 'Gamepad2', 700, 140),
('win_10', 'Winner', 'Win 10 games', 'highscore', 'common', 'Trophy', 100, 20),
('win_50', 'Champion', 'Win 50 games', 'highscore', 'epic', 'Trophy', 600, 120),
('streak_3', 'On Fire', '3-game win streak', 'streak', 'rare', 'Flame', 200, 40),
('streak_5', 'Unstoppable', '5-game win streak', 'streak', 'epic', 'Flame', 500, 100),
('daily_3', 'Consistent', 'Complete 3 daily missions', 'activity', 'common', 'Calendar', 100, 20),
('daily_10', 'Relentless', 'Complete 10 daily missions', 'activity', 'rare', 'Calendar', 300, 60),
('all_games', 'Versatile', 'Play all 5 games', 'gameplay', 'epic', 'Layers', 500, 100),
('night_owl', 'Night Owl', 'Play a game after midnight', 'activity', 'common', 'Moon', 50, 10),
('early_bird', 'Early Bird', 'Play a game before 7am', 'activity', 'common', 'Sunrise', 50, 10),
('no_damage', 'Untouchable', 'Win a game without taking damage', 'secret', 'secret', 'Sparkles', 300, 60),
('speedrun', 'Lightning', 'Finish a game in under 30 seconds', 'secret', 'secret', 'Zap', 300, 60),
('whisper', 'The Whisper', 'Unknown', 'secret', 'secret', 'HelpCircle', 500, 100)
ON CONFLICT (code) DO NOTHING;

INSERT INTO tasks (code, title, description, type, target, dt_reward, exp_reward, kind) VALUES
('d_play1', 'Daily Grind', 'Play 1 game', 'play', 1, 20, 40, 'daily'),
('d_play3', 'Triple Threat', 'Play 3 games', 'play', 3, 40, 80, 'daily'),
('d_score500', 'Score Hunter', 'Reach 500 total score', 'score', 500, 30, 60, 'daily'),
('d_win1', 'Daily Victory', 'Win 1 game', 'win', 1, 50, 100, 'daily'),
('w_play10', 'Weekly Warrior', 'Play 10 games', 'play', 10, 100, 200, 'weekly'),
('w_score5000', 'High Roller', 'Reach 5000 total score', 'score', 5000, 200, 400, 'weekly'),
('w_win5', 'Weekly Champion', 'Win 5 games', 'win', 5, 250, 500, 'weekly'),
('w_allgames', 'Explorer', 'Play all 5 games', 'allgames', 5, 150, 300, 'weekly')
ON CONFLICT (code) DO NOTHING;

INSERT INTO seasons (id, name, theme, starts_at, ends_at, active)
VALUES ('11111111-1111-1111-1111-111111111111', 'Neon Eclipse', 'cyan',
  now() - interval '6 days', now() + interval '22 days', true)
ON CONFLICT (id) DO UPDATE SET active = true;

INSERT INTO players (id, platform_id, username, avatar_url, level, exp, dark_tokens, rating, rank_tier, games_played, wins, title, avatar_frame, profile_bg) VALUES
('22222222-2222-2222-2222-222222222222', 'bot_nova', 'Nova', NULL, 42, 8400, 1240, 2150, 'diamond', 318, 240, 'Phantom', 'neon', 'cyber'),
('33333333-3333-3333-3333-333333333333', 'bot_razor', 'Razor', NULL, 67, 21000, 4300, 3120, 'master', 511, 401, 'Voidwalker', 'gold', 'nebula'),
('44444444-4444-4444-4444-444444444444', 'bot_echo', 'Echo', NULL, 28, 5600, 680, 980, 'platinum', 142, 88, 'Neon Specter', 'silver', 'grid'),
('55555555-5555-5555-5555-555555555555', 'bot_vex', 'Vex', NULL, 15, 1800, 210, 420, 'silver', 47, 22, 'Cipher', 'default', 'default'),
('66666666-6666-6666-6666-666666666666', 'bot_kai', 'Kai', NULL, 88, 41000, 9800, 4870, 'grandmaster', 802, 611, 'Eclipse Lord', 'legend', 'void')
ON CONFLICT (id) DO NOTHING;
