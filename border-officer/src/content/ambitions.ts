import type { AchievementDef, Ambitions, GoalDef } from '@/engine';

const goal = (id: string, counter: string, target: number, fromDay: number): GoalDef => ({ id, counter, target, fromDay });
const achievement = (id: string, counter: string, target: number): AchievementDef => ({ id, counter, target });

/** Texts: `goal.<id>`, `achievement.<id>.name|text`, `trophy.<id>`. The counters come from `engine/profile.ts`. */
export const ambitions: Ambitions = {
  goals: [
    goal('correct', 'correct', 30, 4),
    goal('perfect', 'perfect', 2, 4),
    goal('nervous', 'nervous', 4, 4),
    goal('lies', 'lies', 5, 7),
    goal('arrests', 'arrests', 6, 7),
    goal('dailies', 'dailies', 3, 9),
    goal('pairs', 'pairs', 5, 11),
  ],
  achievements: [
    achievement('first_shift', 'shifts', 1),
    achievement('first_perfect', 'perfect', 1),
    achievement('ten_perfect', 'perfect', 10),
    achievement('on_a_roll', 'streak', 12),
    achievement('unstoppable', 'streak', 40),
    achievement('hundred', 'correct', 100),
    achievement('five_hundred', 'correct', 500),
    achievement('are_you_sure', 'lies', 10),
    achievement('lie_detector', 'lies', 50),
    achievement('handcuffs', 'arrests', 25),
    achievement('calm_eyes', 'nervous', 25),
    achievement('backbone', 'refused', 3),
    achievement('early_bird', 'dailies', 7),
    achievement('perfect_daily', 'perfectDailies', 1),
    achievement('all_types', 'types', 12),
    achievement('all_friends', 'stories', 5),
    achievement('all_items', 'items', 40),
    achievement('interior', 'decorations', 8),
    achievement('two_weeks', 'days', 15),
    achievement('a_month', 'days', 30),
  ],
  trophies: ['globe', 'model_plane', 'cuckoo_clock', 'medal', 'disco_ball'],
  goalPay: 150,
};
