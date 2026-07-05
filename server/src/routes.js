import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import db, { UPLOADS_DIR } from './db.js';
import { computeTargets, ACTIVITY_LEVELS, GOAL_KEYS } from './targets.js';
import * as ai from './claude.js';
import {
  todayStr, addDays, weekStart, getProfile, dayTotals,
  currentStreak, remainingFor, sumItems,
} from './util.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = Router();

const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function requireProfile(res) {
  const profile = getProfile();
  if (!profile) {
    res.status(409).json({ error: 'No profile yet. Complete onboarding first.' });
    return null;
  }
  return profile;
}

// ---------------- profile / onboarding ----------------

router.get('/profile', (req, res) => {
  const profile = getProfile();
  if (!profile) return res.json({ profile: null });
  res.json({ profile: { ...profile, dietary_restrictions: JSON.parse(profile.dietary_restrictions) } });
});

router.put('/profile', (req, res) => {
  const { name = '', sex, age, height_cm, weight_kg, activity_level, goal, dietary_restrictions = [] } = req.body || {};

  if (!['male', 'female'].includes(sex)) return res.status(400).json({ error: 'sex must be male or female' });
  if (!ACTIVITY_LEVELS.includes(activity_level)) return res.status(400).json({ error: `activity_level must be one of ${ACTIVITY_LEVELS.join(', ')}` });
  if (!GOAL_KEYS.includes(goal)) return res.status(400).json({ error: `goal must be one of ${GOAL_KEYS.join(', ')}` });
  const nAge = Number(age), nH = Number(height_cm), nW = Number(weight_kg);
  if (!(nAge > 10 && nAge < 120)) return res.status(400).json({ error: 'age out of range' });
  if (!(nH > 100 && nH < 250)) return res.status(400).json({ error: 'height_cm out of range' });
  if (!(nW > 30 && nW < 350)) return res.status(400).json({ error: 'weight_kg out of range' });

  const targets = computeTargets({ sex, age: nAge, height_cm: nH, weight_kg: nW, activity_level, goal });
  const restrictions = JSON.stringify(Array.isArray(dietary_restrictions) ? dietary_restrictions : []);

  db.prepare(
    `INSERT INTO profile (id, name, sex, age, height_cm, weight_kg, activity_level, goal, dietary_restrictions,
                          target_kcal, target_protein_g, target_carbs_g, target_fat_g, updated_at)
     VALUES (1, @name, @sex, @age, @height_cm, @weight_kg, @activity_level, @goal, @restrictions,
             @target_kcal, @target_protein_g, @target_carbs_g, @target_fat_g, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       name=@name, sex=@sex, age=@age, height_cm=@height_cm, weight_kg=@weight_kg,
       activity_level=@activity_level, goal=@goal, dietary_restrictions=@restrictions,
       target_kcal=@target_kcal, target_protein_g=@target_protein_g,
       target_carbs_g=@target_carbs_g, target_fat_g=@target_fat_g, updated_at=datetime('now')`
  ).run({ name, sex, age: nAge, height_cm: nH, weight_kg: nW, activity_level, goal, restrictions, ...targets });

  db.prepare(
    `INSERT INTO target_history (reason, target_kcal, target_protein_g, target_carbs_g, target_fat_g)
     VALUES ('profile update', ?, ?, ?, ?)`
  ).run(targets.target_kcal, targets.target_protein_g, targets.target_carbs_g, targets.target_fat_g);

  // Seed a weigh-in so trends start from onboarding weight.
  db.prepare(`INSERT INTO weights (date, weight_kg) VALUES (?, ?)
              ON CONFLICT(date) DO UPDATE SET weight_kg = excluded.weight_kg`).run(todayStr(), nW);

  res.json({ profile: { ...getProfile(), dietary_restrictions: JSON.parse(restrictions) }, computed: targets });
});

// ---------------- photo analysis & meal logging ----------------

router.post('/meals/analyze', upload.single('photo'), asyncH(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'photo file is required (multipart field "photo")' });
  const okTypes = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
  const ext = okTypes[req.file.mimetype];
  if (!ext) return res.status(400).json({ error: `unsupported image type ${req.file.mimetype}` });

  const filename = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), req.file.buffer);

  const analysis = await ai.analyzeMealPhoto({
    imageBase64: req.file.buffer.toString('base64'),
    mediaType: req.file.mimetype,
    hint: req.body?.hint || '',
  });

  res.json({ photo: filename, analysis, totals: sumItems(analysis.items), mock: ai.mockMode() });
}));

router.post('/meals', (req, res) => {
  const { name, items, date = todayStr(), slot = 'meal', photo = null, source = 'photo' } = req.body || {};
  if (!name || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'name and non-empty items[] are required' });
  }
  const totals = sumItems(items);
  const info = db.prepare(
    `INSERT INTO meals (date, slot, name, items, kcal, protein_g, carbs_g, fat_g, photo, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(date, slot, name, JSON.stringify(items), totals.kcal, totals.protein_g, totals.carbs_g, totals.fat_g, photo, source);
  res.json({ id: info.lastInsertRowid, date, totals });
});

router.get('/meals', (req, res) => {
  const date = req.query.date || todayStr();
  const meals = db.prepare('SELECT * FROM meals WHERE date = ? ORDER BY created_at').all(date)
    .map((m) => ({ ...m, items: JSON.parse(m.items) }));
  res.json({ date, meals, totals: dayTotals(date) });
});

router.put('/meals/:id', (req, res) => {
  const meal = db.prepare('SELECT * FROM meals WHERE id = ?').get(req.params.id);
  if (!meal) return res.status(404).json({ error: 'meal not found' });
  const items = Array.isArray(req.body?.items) ? req.body.items : JSON.parse(meal.items);
  const name = req.body?.name || meal.name;
  const totals = sumItems(items);
  db.prepare(
    `UPDATE meals SET name = ?, items = ?, kcal = ?, protein_g = ?, carbs_g = ?, fat_g = ? WHERE id = ?`
  ).run(name, JSON.stringify(items), totals.kcal, totals.protein_g, totals.carbs_g, totals.fat_g, meal.id);
  res.json({ id: meal.id, totals });
});

router.delete('/meals/:id', (req, res) => {
  db.prepare('DELETE FROM meals WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------------- dashboard ----------------

router.get('/dashboard', (req, res) => {
  const profile = requireProfile(res);
  if (!profile) return;
  const date = req.query.date || todayStr();
  const totals = dayTotals(date);
  const meals = db.prepare('SELECT * FROM meals WHERE date = ? ORDER BY created_at').all(date)
    .map((m) => ({ ...m, items: JSON.parse(m.items) }));
  res.json({
    date,
    targets: {
      kcal: profile.target_kcal,
      protein_g: profile.target_protein_g,
      carbs_g: profile.target_carbs_g,
      fat_g: profile.target_fat_g,
    },
    totals,
    remaining: remainingFor(profile, totals),
    streak: currentStreak(),
    meals,
  });
});

// ---------------- planner ----------------

router.post('/plan/suggest', asyncH(async (req, res) => {
  const profile = requireProfile(res);
  if (!profile) return;
  const date = req.body?.date || todayStr();
  const totals = dayTotals(date);
  const mealsSoFar = db.prepare('SELECT name, kcal FROM meals WHERE date = ? ORDER BY created_at').all(date);
  const result = await ai.suggestMeals({
    profile,
    remaining: remainingFor(profile, totals),
    mealsSoFar,
    slotHint: req.body?.slot || '',
  });
  res.json({ ...result, mock: ai.mockMode() });
}));

router.post('/plan/week', asyncH(async (req, res) => {
  const profile = requireProfile(res);
  if (!profile) return;
  const start = req.body?.week_start || weekStart(todayStr());
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  const plan = await ai.generateWeekPlan({ profile, dates });

  const del = db.prepare('DELETE FROM plan_meals WHERE date = ?');
  const ins = db.prepare(
    `INSERT INTO plan_meals (date, slot, name, description, kcal, protein_g, carbs_g, fat_g, recipe)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const tx = db.transaction(() => {
    for (const day of plan.days) {
      del.run(day.date);
      for (const m of day.meals) {
        ins.run(day.date, m.slot, m.name, m.description, m.kcal, m.protein_g, m.carbs_g, m.fat_g, m.recipe);
      }
    }
  });
  tx();
  res.json({ week_start: start, days: plan.days, mock: ai.mockMode() });
}));

router.get('/plan', (req, res) => {
  const start = req.query.week_start || weekStart(todayStr());
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const stmt = db.prepare('SELECT * FROM plan_meals WHERE date = ? ORDER BY CASE slot WHEN \'breakfast\' THEN 0 WHEN \'lunch\' THEN 1 WHEN \'dinner\' THEN 2 ELSE 3 END');
  res.json({ week_start: start, days: dates.map((date) => ({ date, meals: stmt.all(date) })) });
});

// Log a planned meal as eaten.
router.post('/plan/:id/log', (req, res) => {
  const pm = db.prepare('SELECT * FROM plan_meals WHERE id = ?').get(req.params.id);
  if (!pm) return res.status(404).json({ error: 'planned meal not found' });
  const item = { name: pm.name, grams: 0, kcal: pm.kcal, protein_g: pm.protein_g, carbs_g: pm.carbs_g, fat_g: pm.fat_g };
  const info = db.prepare(
    `INSERT INTO meals (date, slot, name, items, kcal, protein_g, carbs_g, fat_g, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'plan')`
  ).run(todayStr(), pm.slot, pm.name, JSON.stringify([item]), pm.kcal, pm.protein_g, pm.carbs_g, pm.fat_g);
  res.json({ id: info.lastInsertRowid });
});

// ---------------- weights & trends ----------------

router.post('/weights', (req, res) => {
  const { date = todayStr(), weight_kg } = req.body || {};
  const w = Number(weight_kg);
  if (!(w > 20 && w < 400)) return res.status(400).json({ error: 'weight_kg out of range' });
  db.prepare(`INSERT INTO weights (date, weight_kg) VALUES (?, ?)
              ON CONFLICT(date) DO UPDATE SET weight_kg = excluded.weight_kg`).run(date, w);
  res.json({ ok: true, date, weight_kg: w });
});

router.get('/trends', (req, res) => {
  const days = Math.min(Number(req.query.days) || 30, 180);
  const from = addDays(todayStr(), -(days - 1));
  const calories = db.prepare(
    `SELECT date, SUM(kcal) kcal, SUM(protein_g) protein_g, SUM(carbs_g) carbs_g, SUM(fat_g) fat_g
     FROM meals WHERE date >= ? GROUP BY date ORDER BY date`
  ).all(from);
  const weights = db.prepare('SELECT date, weight_kg FROM weights WHERE date >= ? ORDER BY date').all(from);
  const profile = getProfile();
  res.json({
    from,
    to: todayStr(),
    target_kcal: profile ? profile.target_kcal : null,
    calories,
    weights,
    streak: currentStreak(),
  });
});

// ---------------- weekly review ----------------

function collectWeekStats(profile, start) {
  const end = addDays(start, 6);
  const daily = db.prepare(
    `SELECT date, SUM(kcal) kcal, SUM(protein_g) protein_g FROM meals
     WHERE date >= ? AND date <= ? GROUP BY date ORDER BY date`
  ).all(start, end);
  const planned = db.prepare(
    `SELECT date, SUM(kcal) kcal FROM plan_meals WHERE date >= ? AND date <= ? GROUP BY date`
  ).all(start, end);
  const weights = db.prepare(
    `SELECT date, weight_kg FROM weights WHERE date <= ? ORDER BY date DESC LIMIT 8`
  ).all(end).reverse();

  const daysLogged = daily.length;
  const avgKcal = daysLogged ? daily.reduce((s, d) => s + d.kcal, 0) / daysLogged : 0;
  const avgProtein = daysLogged ? daily.reduce((s, d) => s + d.protein_g, 0) / daysLogged : 0;

  return {
    week_start: start,
    week_end: end,
    days_logged: daysLogged,
    avg_kcal: Math.round(avgKcal),
    avg_protein_g: Math.round(avgProtein),
    target_kcal: profile.target_kcal,
    target_protein_g: profile.target_protein_g,
    daily_actual: daily,
    daily_planned: planned,
    recent_weights: weights,
    goal: profile.goal,
  };
}

router.get('/review/weekly', asyncH(async (req, res) => {
  const profile = requireProfile(res);
  if (!profile) return;
  const start = req.query.week_start || weekStart(addDays(todayStr(), -7)); // default: last full week
  const refresh = req.query.refresh === '1';

  const cached = db.prepare('SELECT payload FROM reviews WHERE week_start = ?').get(start);
  if (cached && !refresh) {
    return res.json({ week_start: start, cached: true, ...JSON.parse(cached.payload) });
  }

  const weekStats = collectWeekStats(profile, start);
  const review = await ai.generateWeeklyReview({ profile, weekStats });
  const payload = { stats: weekStats, review, mock: ai.mockMode() };
  db.prepare(`INSERT INTO reviews (week_start, payload) VALUES (?, ?)
              ON CONFLICT(week_start) DO UPDATE SET payload = excluded.payload, generated_at = datetime('now')`)
    .run(start, JSON.stringify(payload));
  res.json({ week_start: start, cached: false, ...payload });
}));

// Apply the review's recommended target adjustment.
router.post('/review/apply-adjustment', (req, res) => {
  const profile = requireProfile(res);
  if (!profile) return;
  const { target_kcal, target_protein_g, target_carbs_g, target_fat_g, reason = 'weekly review adjustment' } = req.body || {};
  const vals = [target_kcal, target_protein_g, target_carbs_g, target_fat_g].map(Number);
  if (vals.some((v) => !(v > 0))) return res.status(400).json({ error: 'all four targets must be positive numbers' });
  db.prepare(
    `UPDATE profile SET target_kcal = ?, target_protein_g = ?, target_carbs_g = ?, target_fat_g = ?, updated_at = datetime('now') WHERE id = 1`
  ).run(...vals);
  db.prepare(
    `INSERT INTO target_history (reason, target_kcal, target_protein_g, target_carbs_g, target_fat_g) VALUES (?, ?, ?, ?, ?)`
  ).run(reason, ...vals);
  res.json({ ok: true });
});

export default router;
