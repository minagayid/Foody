// Daily calorie/macro target computation.
// BMR via Mifflin-St Jeor, TDEE via activity multiplier, goal adjustment,
// then macros: protein by g/kg bodyweight, fat as % of kcal, carbs the rest.

const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const GOALS = {
  lose: { kcalDelta: -500, proteinPerKg: 1.8 },
  lose_slow: { kcalDelta: -250, proteinPerKg: 1.8 },
  maintain: { kcalDelta: 0, proteinPerKg: 1.6 },
  gain: { kcalDelta: +300, proteinPerKg: 1.8 },
  build_muscle: { kcalDelta: +250, proteinPerKg: 2.0 },
};

export const ACTIVITY_LEVELS = Object.keys(ACTIVITY_MULTIPLIERS);
export const GOAL_KEYS = Object.keys(GOALS);

export function computeTargets({ sex, age, height_cm, weight_kg, activity_level, goal }) {
  const mult = ACTIVITY_MULTIPLIERS[activity_level];
  const goalCfg = GOALS[goal];
  if (!mult) throw new Error(`unknown activity_level: ${activity_level}`);
  if (!goalCfg) throw new Error(`unknown goal: ${goal}`);

  const bmr =
    10 * weight_kg +
    6.25 * height_cm -
    5 * age +
    (sex === 'male' ? 5 : -161);

  const tdee = bmr * mult;
  // Floor at 1200 kcal so aggressive deficits stay safe.
  const kcal = Math.max(1200, Math.round(tdee + goalCfg.kcalDelta));

  const protein_g = Math.round(goalCfg.proteinPerKg * weight_kg);
  const fat_g = Math.round((kcal * 0.25) / 9);
  const carbs_g = Math.max(0, Math.round((kcal - protein_g * 4 - fat_g * 9) / 4));

  return {
    target_kcal: kcal,
    target_protein_g: protein_g,
    target_carbs_g: carbs_g,
    target_fat_g: fat_g,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
  };
}
