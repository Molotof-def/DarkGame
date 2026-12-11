import { TOUCH_GAMES } from './touch-meta.mjs';
import { FRONTIER } from './frontier-meta.mjs';

const runDescriptions = {
  orbit_flick:'Собирай кольца цепочкой одним броском.',
  patch_bay:'Соединяй гнёзда через реле, пока хватает ходов.',
  crate_shift:'Доставляй пронумерованные контейнеры на свои платформы.',
  crystal_sort:'Сортируй кристаллы и набирай комбо на движущейся ленте.',
  dive_veil:'Сканируй маяки у термальных гейзеров и доставь реликвию к бую.',
  hex_bloom:'Расширяй сад, пробирайся к воде и собирай семена.',
};

const foldline=['FOLDLINE','Пространственная головоломка','Сгибай секции станции, открывай путь к шлюзу и забирай груз.','#ffd39e','games'];
const deadFrequency=['DEAD FREQUENCY','Стелс-головоломка','Спаси капсулы в тёмной станции. Импульс проявляет путь и выдаёт твою позицию.','#a9f6df','games'];
export const GAMES = Object.freeze({
  dead_frequency:deadFrequency,dead_frequency_run:deadFrequency,
  foldline,foldline_run:foldline,
  ...Object.fromEntries(Object.entries(TOUCH_GAMES).map(([id,[name,genre,desc,color]])=>[id+'_run',[name,genre,runDescriptions[id]||desc,color,'games']])),
  ...Object.fromEntries(Object.entries(TOUCH_GAMES).map(([id,[name,genre,desc,color]])=>[id,[name+' · Архив',genre,desc,color,'games']])),
  ...Object.fromEntries(Object.entries(FRONTIER).map(([id,[name,genre,description,color]])=>[id,[name,genre,description,color,'games']])),
  void_survivor: ['VOID SURVIVOR', 'Roguelite', 'Выживи в волнах существ и собери билд, способный остановить Смотрителя.', '#ba9bff', 'void_survivor'],
  gravity_lab: ['GRAVITY LAB', 'Физическая головоломка', 'Поворачивай поле, проводи сферу через порталы и открой выход.', '#76e5ff', 'gravity_lab'],
  time_loop: ['TIME LOOP', 'Временная головоломка', 'Запиши свой маршрут. Призрачная копия удержит переключатель в следующей петле.', '#ffc578', 'time_loop'],
  orbital_colony: ['ORBITAL COLONY', 'Стратегия', 'Построй автономную станцию и исследуй систему до следующей аномалии.', '#88aaff', 'orbital_colony'],
  neon_drift: ['NEON DRIFT', 'Гонки', 'Держи машину на трассе, проходи повороты в дрифте и улучшай время.', '#fa8bd1', 'neon_drift'],
  quantum_shift: ['QUANTUM SHIFT', 'Пространственная головоломка', 'Переключай параллельные миры, чтобы проложить маршрут через меняющийся лабиринт.', '#b59aff', 'quantum_shift'],
  abyss_explorer: ['ABYSS EXPLORER', 'Исследование', 'Собирай находки с морского дна, следи за зарядом и возвращайся к станции.', '#78e1d3', 'abyss_explorer'],
  circuit_architect: ['CIRCUIT ARCHITECT', 'Инженерная головоломка', 'Собери логическую цепь и проверь её на нескольких комбинациях входов.', '#ffb37a', 'circuit_architect'],
  echo_arena: ['ECHO ARENA', 'Ритм', 'Лови ноты на четырёх дорожках и собирай серии точных попаданий.', '#fa9ac9', 'echo_arena'],
  terra_forge: ['TERRA FORGE', 'Симулятор', 'Поднимай материки, прокладывай русла рек и создай устойчивую экосистему.', '#acde82', 'terra_forge'],
  glitch_dungeon: ['GLITCH DUNGEON', 'Пошаговая RPG', 'Пройди подземелье, найди экипировку и победи хранителей.', '#ff9d98', 'glitch_dungeon'],
  mirror_world: ['MIRROR WORLD', 'Зеркальная головоломка', 'Управляй двумя героями одновременно и приведи их к парным выходам.', '#8de8d0', 'mirror_world'],
});
export const GAME_IDS = Object.freeze(Object.keys(GAMES));

export const SPOTLIGHT = Object.freeze(['dead_frequency_run','foldline_run',...['magnet_rift','comet_relay', ...Object.keys(TOUCH_GAMES).filter(id=>!['magnet_rift','comet_relay'].includes(id))].map(id=>id+'_run')]);
