import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-4-8';

export const mockMode = () =>
  process.env.FOODY_MOCK === '1' || !process.env.ANTHROPIC_API_KEY;

let _client = null;
function client() {
  if (!_client) _client = new Anthropic();
  return _client;
}

// ---------- JSON schemas for structured outputs ----------

const itemSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Food item name, e.g. "Grilled chicken breast"' },
    grams: { type: 'number', description: 'Estimated portion size in grams (or ml for liquids)' },
    kcal: { type: 'number', description: 'Calories for this portion' },
    protein_g: { type: 'number' },
    carbs_g: { type: 'number' },
    fat_g: { type: 'number' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
  },
  required: ['name', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'confidence'],
  additionalProperties: false,
};

const analysisSchema = {
  type: 'object',
  properties: {
    meal_name: { type: 'string', description: 'Short name for the whole meal, e.g. "Chicken, rice & broccoli"' },
    items: { type: 'array', items: itemSchema },
    notes: { type: 'string', description: 'Brief note about scale references used or estimation caveats' },
  },
  required: ['meal_name', 'items', 'notes'],
  additionalProperties: false,
};

const suggestionSchema = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string', description: 'One-sentence description of the meal' },
          kcal: { type: 'number' },
          protein_g: { type: 'number' },
          carbs_g: { type: 'number' },
          fat_g: { type: 'number' },
          recipe: { type: 'string', description: 'Short preparation instructions (2-4 sentences)' },
        },
        required: ['name', 'description', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'recipe'],
        additionalProperties: false,
      },
    },
  },
  required: ['suggestions'],
  additionalProperties: false,
};

const weekPlanSchema = {
  type: 'object',
  properties: {
    days: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'YYYY-MM-DD' },
          meals: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                slot: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
                name: { type: 'string' },
                description: { type: 'string' },
                kcal: { type: 'number' },
                protein_g: { type: 'number' },
                carbs_g: { type: 'number' },
                fat_g: { type: 'number' },
                recipe: { type: 'string' },
              },
              required: ['slot', 'name', 'description', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'recipe'],
              additionalProperties: false,
            },
          },
        },
        required: ['date', 'meals'],
        additionalProperties: false,
      },
    },
  },
  required: ['days'],
  additionalProperties: false,
};

const reviewSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: '2-3 encouraging sentences reviewing the week' },
    wins: { type: 'array', items: { type: 'string' } },
    opportunities: { type: 'array', items: { type: 'string' } },
    target_adjustment: {
      type: 'object',
      properties: {
        recommended: { type: 'boolean' },
        reason: { type: 'string' },
        new_target_kcal: { type: 'number' },
        new_target_protein_g: { type: 'number' },
        new_target_carbs_g: { type: 'number' },
        new_target_fat_g: { type: 'number' },
      },
      required: ['recommended', 'reason', 'new_target_kcal', 'new_target_protein_g', 'new_target_carbs_g', 'new_target_fat_g'],
      additionalProperties: false,
    },
  },
  required: ['summary', 'wins', 'opportunities', 'target_adjustment'],
  additionalProperties: false,
};

// ---------- helpers ----------

function firstText(response) {
  const block = response.content.find((b) => b.type === 'text');
  if (!block) throw new Error('empty model response');
  return block.text;
}

async function structured({ system, content, schema, maxTokens = 4096 }) {
  const response = await client().messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content }],
    output_config: { format: { type: 'json_schema', schema } },
  });
  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined this request.');
  }
  return JSON.parse(firstText(response));
}

function profileContext(profile) {
  const restrictions = JSON.parse(profile.dietary_restrictions || '[]');
  return [
    `User goal: ${profile.goal}. Activity level: ${profile.activity_level}.`,
    `Daily targets: ${profile.target_kcal} kcal, ${profile.target_protein_g}g protein, ${profile.target_carbs_g}g carbs, ${profile.target_fat_g}g fat.`,
    restrictions.length
      ? `Dietary restrictions (must be respected): ${restrictions.join(', ')}.`
      : 'No dietary restrictions.',
  ].join('\n');
}

// ---------- photo analysis ----------

export async function analyzeMealPhoto({ imageBase64, mediaType, hint }) {
  if (mockMode()) return mockAnalysis();

  const content = [
    {
      type: 'image',
      source: { type: 'base64', media_type: mediaType, data: imageBase64 },
    },
    {
      type: 'text',
      text:
        'Identify every food and drink item in this meal photo and estimate portion sizes in grams ' +
        '(ml for liquids). Use visible scale references — plate diameter (~27cm dinner plate, ~21cm salad plate), ' +
        'cutlery, hands, or standard containers — to calibrate portions, and mention which reference you used in notes. ' +
        'Estimate calories and macros per item for the estimated portion using standard nutrition-database values ' +
        '(USDA-style). Be realistic rather than optimistic about portion sizes.' +
        (hint ? `\nUser hint about the meal: ${hint}` : ''),
    },
  ];

  return structured({
    system:
      'You are a nutritionist assistant estimating nutrition facts from meal photos. ' +
      'Estimates should be usable for daily calorie tracking: realistic portions, standard nutrition values.',
    content,
    schema: analysisSchema,
  });
}

// ---------- meal suggestions ----------

export async function suggestMeals({ profile, remaining, mealsSoFar, slotHint }) {
  if (mockMode()) return mockSuggestions(remaining);

  const content = [
    profileContext(profile),
    `Remaining for today: ${remaining.kcal} kcal, ${remaining.protein_g}g protein, ${remaining.carbs_g}g carbs, ${remaining.fat_g}g fat.`,
    mealsSoFar.length
      ? `Already eaten today: ${mealsSoFar.map((m) => `${m.name} (${Math.round(m.kcal)} kcal)`).join('; ')}.`
      : 'Nothing logged yet today.',
    slotHint ? `The user is looking for: ${slotHint}.` : '',
    'Suggest 3 realistic meals that fit the remaining budget (individually — each suggestion should roughly fill the gap ' +
      'if it is the last meal, or be a sensible next meal otherwise). Everyday ingredients, simple preparation.',
  ].join('\n');

  return structured({
    system: 'You are a practical meal-planning assistant. Respect dietary restrictions strictly.',
    content: [{ type: 'text', text: content }],
    schema: suggestionSchema,
  });
}

export async function generateWeekPlan({ profile, dates }) {
  if (mockMode()) return mockWeekPlan(dates, profile);

  const content = [
    profileContext(profile),
    `Create a meal plan for these dates: ${dates.join(', ')}.`,
    'Each day: breakfast, lunch, dinner and one snack. Daily totals should land within ~5% of the daily targets. ' +
      'Vary meals across the week, reuse ingredients sensibly to keep shopping simple, keep recipes short.',
  ].join('\n');

  return structured({
    system: 'You are a practical meal-planning assistant. Respect dietary restrictions strictly.',
    content: [{ type: 'text', text: content }],
    schema: weekPlanSchema,
    maxTokens: 16000,
  });
}

// ---------- weekly review ----------

export async function generateWeeklyReview({ profile, weekStats }) {
  if (mockMode()) return mockReview(profile, weekStats);

  const content = [
    profileContext(profile),
    `Week in review (${weekStats.week_start} to ${weekStats.week_end}):`,
    JSON.stringify(weekStats, null, 2),
    'Write a short, encouraging weekly review: summary, 2-4 wins, 1-3 opportunities. ' +
      'Tone: supportive coach, never guilt-driven — if the week was rough, be kind and forward-looking. ' +
      'Recommend a target adjustment ONLY if the data clearly supports it (e.g. weight trending faster/slower than the goal ' +
      'implies across at least a week of consistent logging); otherwise keep current targets and say why.',
  ].join('\n');

  return structured({
    system: 'You are a supportive nutrition coach reviewing a week of food logging.',
    content: [{ type: 'text', text: content }],
    schema: reviewSchema,
  });
}

// ---------- mock implementations (no API key / FOODY_MOCK=1) ----------

function mockAnalysis() {
  return {
    meal_name: 'Chicken, rice & broccoli',
    items: [
      { name: 'Grilled chicken breast', grams: 150, kcal: 248, protein_g: 46, carbs_g: 0, fat_g: 5, confidence: 'high' },
      { name: 'White rice, cooked', grams: 180, kcal: 234, protein_g: 4.8, carbs_g: 50, fat_g: 0.5, confidence: 'medium' },
      { name: 'Steamed broccoli', grams: 90, kcal: 31, protein_g: 2.5, carbs_g: 6, fat_g: 0.3, confidence: 'high' },
    ],
    notes: 'Mock analysis (no ANTHROPIC_API_KEY configured). Portions calibrated against a standard 27cm dinner plate.',
  };
}

function mockSuggestions(remaining) {
  const k = Math.max(remaining.kcal, 300);
  const scale = k / 600;
  const s = (v) => Math.round(v * scale);
  return {
    suggestions: [
      {
        name: 'Salmon with quinoa & greens',
        description: 'Pan-seared salmon over quinoa with a lemony green salad.',
        kcal: s(600), protein_g: s(42), carbs_g: s(45), fat_g: s(24),
        recipe: 'Season salmon, sear 3-4 min per side. Cook quinoa. Toss greens with lemon and olive oil. Plate together.',
      },
      {
        name: 'Turkey & black bean bowl',
        description: 'Lean ground turkey with black beans, rice and salsa.',
        kcal: s(580), protein_g: s(45), carbs_g: s(60), fat_g: s(14),
        recipe: 'Brown turkey with cumin and paprika. Warm beans. Serve over rice with salsa and a squeeze of lime.',
      },
      {
        name: 'Greek yogurt power bowl',
        description: 'Thick greek yogurt with berries, honey and granola.',
        kcal: s(450), protein_g: s(32), carbs_g: s(55), fat_g: s(10),
        recipe: 'Spoon yogurt into a bowl, top with berries, a drizzle of honey and a handful of granola.',
      },
    ],
  };
}

function mockWeekPlan(dates, profile) {
  const t = profile;
  const q = (frac, macroTotal) => Math.round(macroTotal * frac);
  const mealFor = (slot, i) => {
    const fracs = { breakfast: 0.25, lunch: 0.3, dinner: 0.35, snack: 0.1 };
    const f = fracs[slot];
    const names = {
      breakfast: ['Oatmeal with berries', 'Veggie omelette & toast', 'Greek yogurt parfait'],
      lunch: ['Chicken grain bowl', 'Tuna salad wrap', 'Lentil soup & bread'],
      dinner: ['Salmon, potatoes & greens', 'Beef stir-fry with rice', 'Chickpea curry'],
      snack: ['Apple & peanut butter', 'Cottage cheese & fruit', 'Trail mix'],
    };
    return {
      slot,
      name: names[slot][i % 3],
      description: `Balanced ${slot} sized to your daily targets.`,
      kcal: q(f, t.target_kcal),
      protein_g: q(f, t.target_protein_g),
      carbs_g: q(f, t.target_carbs_g),
      fat_g: q(f, t.target_fat_g),
      recipe: 'Mock recipe (no ANTHROPIC_API_KEY configured). Combine ingredients and cook simply.',
    };
  };
  return {
    days: dates.map((date, i) => ({
      date,
      meals: ['breakfast', 'lunch', 'dinner', 'snack'].map((slot) => mealFor(slot, i)),
    })),
  };
}

function mockReview(profile, weekStats) {
  return {
    summary:
      `You logged meals on ${weekStats.days_logged} of 7 days averaging ${Math.round(weekStats.avg_kcal || 0)} kcal ` +
      `against a ${profile.target_kcal} kcal target. Solid, consistent effort — keep the streak rolling.`,
    wins: ['Consistent logging habit', 'Protein intake close to target'],
    opportunities: ['Plan dinners ahead on busy days'],
    target_adjustment: {
      recommended: false,
      reason: 'Mock review (no ANTHROPIC_API_KEY configured); keeping current targets.',
      new_target_kcal: profile.target_kcal,
      new_target_protein_g: profile.target_protein_g,
      new_target_carbs_g: profile.target_carbs_g,
      new_target_fat_g: profile.target_fat_g,
    },
  };
}
