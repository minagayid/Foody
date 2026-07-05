import React, { useState } from 'react';
import { api } from '../api.js';

const GOALS = [
  { id: 'lose', label: 'Lose weight', desc: '≈0.5 kg per week' },
  { id: 'lose_slow', label: 'Lose weight, gently', desc: '≈0.25 kg per week' },
  { id: 'maintain', label: 'Maintain', desc: 'Hold steady' },
  { id: 'gain', label: 'Gain weight', desc: 'Steady surplus' },
  { id: 'build_muscle', label: 'Build muscle', desc: 'Lean bulk, high protein' },
];

const ACTIVITY = [
  { id: 'sedentary', label: 'Sedentary', desc: 'Desk job, little exercise' },
  { id: 'light', label: 'Lightly active', desc: '1–3 workouts / week' },
  { id: 'moderate', label: 'Moderately active', desc: '3–5 workouts / week' },
  { id: 'active', label: 'Active', desc: '6–7 workouts / week' },
  { id: 'very_active', label: 'Very active', desc: 'Physical job + training' },
];

const RESTRICTIONS = ['vegetarian', 'vegan', 'pescatarian', 'gluten-free', 'dairy-free', 'nut allergy', 'halal', 'kosher', 'low-FODMAP'];

export default function Onboarding({ onDone }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: '', sex: 'male', age: '', height_cm: '', weight_kg: '',
    activity_level: 'moderate', goal: 'maintain', dietary_restrictions: [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const toggleRestriction = (r) =>
    set('dietary_restrictions', form.dietary_restrictions.includes(r)
      ? form.dietary_restrictions.filter((x) => x !== r)
      : [...form.dietary_restrictions, r]);

  const statsValid = form.age && form.height_cm && form.weight_kg;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const r = await api.saveProfile(form);
      onDone(r.profile);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div>
      <h1>Welcome to Foody</h1>
      <p className="sub">Your food planner, architect and motivator. A few questions to set your daily targets.</p>
      {error && <div className="error-banner">{error}</div>}

      {step === 0 && (
        <div className="card">
          <h2>About you</h2>
          <label>Name (optional)</label>
          <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Alex" />
          <label>Biological sex (used for calorie math)</label>
          <div className="row">
            {['male', 'female'].map((s) => (
              <button key={s} className={form.sex === s ? '' : 'ghost'} onClick={() => set('sex', s)}>
                {s === 'male' ? 'Male' : 'Female'}
              </button>
            ))}
          </div>
          <div className="row">
            <div>
              <label>Age</label>
              <input type="number" inputMode="numeric" value={form.age} onChange={(e) => set('age', e.target.value)} placeholder="30" />
            </div>
            <div>
              <label>Height (cm)</label>
              <input type="number" inputMode="numeric" value={form.height_cm} onChange={(e) => set('height_cm', e.target.value)} placeholder="175" />
            </div>
            <div>
              <label>Weight (kg)</label>
              <input type="number" inputMode="decimal" value={form.weight_kg} onChange={(e) => set('weight_kg', e.target.value)} placeholder="75" />
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <button disabled={!statsValid} onClick={() => setStep(1)}>Next</button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="card">
          <h2>Activity level</h2>
          {ACTIVITY.map((a) => (
            <div key={a.id} className="spread" style={{ padding: '8px 0' }}>
              <div>
                <div style={{ fontWeight: 600 }}>{a.label}</div>
                <div className="muted">{a.desc}</div>
              </div>
              <button className={form.activity_level === a.id ? 'small' : 'small ghost'} onClick={() => set('activity_level', a.id)}>
                {form.activity_level === a.id ? 'Selected' : 'Select'}
              </button>
            </div>
          ))}
          <div className="row" style={{ marginTop: 16 }}>
            <button className="ghost" onClick={() => setStep(0)}>Back</button>
            <button onClick={() => setStep(2)}>Next</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <h2>Your goal</h2>
          {GOALS.map((g) => (
            <div key={g.id} className="spread" style={{ padding: '8px 0' }}>
              <div>
                <div style={{ fontWeight: 600 }}>{g.label}</div>
                <div className="muted">{g.desc}</div>
              </div>
              <button className={form.goal === g.id ? 'small' : 'small ghost'} onClick={() => set('goal', g.id)}>
                {form.goal === g.id ? 'Selected' : 'Select'}
              </button>
            </div>
          ))}
          <div className="row" style={{ marginTop: 16 }}>
            <button className="ghost" onClick={() => setStep(1)}>Back</button>
            <button onClick={() => setStep(3)}>Next</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <h2>Dietary restrictions</h2>
          <p className="sub">Meal suggestions will always respect these.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {RESTRICTIONS.map((r) => (
              <button key={r} className={form.dietary_restrictions.includes(r) ? 'small' : 'small ghost'} onClick={() => toggleRestriction(r)}>
                {r}
              </button>
            ))}
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="ghost" onClick={() => setStep(2)}>Back</button>
            <button disabled={busy} onClick={submit}>{busy ? 'Setting up…' : 'Set my targets'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
