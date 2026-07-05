import db from './db.js';

export const todayStr = () => new Date().toISOString().slice(0, 10);

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Monday of the week containing dateStr.
export function weekStart(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7; // Mon=0
  return addDays(dateStr, -dow);
}

export function getProfile() {
  return db.prepare('SELECT * FROM profile WHERE id = 1').get() || null;
}

export function dayTotals(date) {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(kcal),0) kcal, COALESCE(SUM(protein_g),0) protein_g,
              COALESCE(SUM(carbs_g),0) carbs_g, COALESCE(SUM(fat_g),0) fat_g,
              COUNT(*) meal_count
       FROM meals WHERE date = ?`
    )
    .get(date);
  return row;
}

// Consecutive days with at least one logged meal, ending today (or yesterday
// if today has no log yet — an in-progress day shouldn't break the streak).
export function currentStreak() {
  const dates = new Set(
    db.prepare('SELECT DISTINCT date FROM meals').all().map((r) => r.date)
  );
  let day = todayStr();
  if (!dates.has(day)) day = addDays(day, -1);
  let streak = 0;
  while (dates.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export function remainingFor(profile, totals) {
  return {
    kcal: Math.round(profile.target_kcal - totals.kcal),
    protein_g: Math.round(profile.target_protein_g - totals.protein_g),
    carbs_g: Math.round(profile.target_carbs_g - totals.carbs_g),
    fat_g: Math.round(profile.target_fat_g - totals.fat_g),
  };
}

export function sumItems(items) {
  const sum = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  for (const it of items) {
    sum.kcal += Number(it.kcal) || 0;
    sum.protein_g += Number(it.protein_g) || 0;
    sum.carbs_g += Number(it.carbs_g) || 0;
    sum.fat_g += Number(it.fat_g) || 0;
  }
  for (const k of Object.keys(sum)) sum[k] = Math.round(sum[k] * 10) / 10;
  return sum;
}
