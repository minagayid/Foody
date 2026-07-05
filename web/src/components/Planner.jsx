import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Planner() {
  const [suggestions, setSuggestions] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [slotHint, setSlotHint] = useState('');
  const [mock, setMock] = useState(false);

  useEffect(() => { api.getPlan().then(setPlan).catch(() => {}); }, []);

  async function suggest() {
    setBusy('suggest');
    setError('');
    try {
      const r = await api.suggest(slotHint);
      setSuggestions(r.suggestions);
      setMock(!!r.mock);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function generateWeek() {
    setBusy('week');
    setError('');
    try {
      const r = await api.generateWeekPlan();
      setMock(!!r.mock);
      setPlan(await api.getPlan(r.week_start));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function logSuggestion(s) {
    await api.logMeal({
      name: s.name,
      slot: slotHint || 'meal',
      source: 'plan',
      items: [{ name: s.name, grams: 0, kcal: s.kcal, protein_g: s.protein_g, carbs_g: s.carbs_g, fat_g: s.fat_g }],
    });
    setSuggestions(null);
  }

  async function logPlanned(id) {
    await api.logPlanned(id);
  }

  const hasPlan = plan && plan.days.some((d) => d.meals.length > 0);

  return (
    <div>
      <h1>Plan</h1>
      <p className="sub">Foody the architect: meals sized to what's left of your day, and a week planned ahead.</p>
      {error && <div className="error-banner">{error}</div>}
      {mock && <p className="mock-note">Mock suggestions — set ANTHROPIC_API_KEY on the server for personalized planning.</p>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>What should I eat next?</h2>
        <p className="sub">Suggestions fit your remaining calories and macros for today, and respect your dietary restrictions.</p>
        <div className="row">
          <select value={slotHint} onChange={(e) => setSlotHint(e.target.value)}>
            <option value="">Any meal</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </select>
          <button disabled={busy === 'suggest'} onClick={suggest}>
            {busy === 'suggest' ? 'Thinking…' : 'Suggest meals'}
          </button>
        </div>

        {suggestions && suggestions.map((s, i) => (
          <div className="suggestion" key={i}>
            <div className="spread">
              <strong>{s.name}</strong>
              <span className="muted">{Math.round(s.kcal)} kcal</span>
            </div>
            <div className="muted">P {Math.round(s.protein_g)}g · C {Math.round(s.carbs_g)}g · F {Math.round(s.fat_g)}g</div>
            <p className="sub" style={{ margin: '6px 0' }}>{s.description}</p>
            <details>
              <summary className="muted" style={{ cursor: 'pointer' }}>Recipe</summary>
              <p className="sub">{s.recipe}</p>
            </details>
            <button className="small ghost" onClick={() => logSuggestion(s)}>I ate this</button>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="spread">
          <h2 style={{ margin: 0 }}>This week</h2>
          <button className="small" disabled={busy === 'week'} onClick={generateWeek}>
            {busy === 'week' ? 'Planning…' : hasPlan ? 'Regenerate' : 'Generate week plan'}
          </button>
        </div>
        {!hasPlan && <p className="sub" style={{ marginTop: 10 }}>No plan yet. Generate one and adjust as your week actually unfolds.</p>}
        {hasPlan && plan.days.map((d) => (
          d.meals.length > 0 && (
            <details className="plan-day" key={d.date}>
              <summary>
                {new Date(d.date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                <span className="muted"> · {Math.round(d.meals.reduce((s, m) => s + m.kcal, 0))} kcal planned</span>
              </summary>
              {d.meals.map((m) => (
                <div className="suggestion" key={m.id}>
                  <div className="spread">
                    <div>
                      <span className="badge">{m.slot}</span>
                      <strong>{m.name}</strong>
                    </div>
                    <span className="muted">{Math.round(m.kcal)} kcal</span>
                  </div>
                  <div className="muted">P {Math.round(m.protein_g)}g · C {Math.round(m.carbs_g)}g · F {Math.round(m.fat_g)}g</div>
                  {m.recipe && (
                    <details>
                      <summary className="muted" style={{ cursor: 'pointer' }}>Recipe</summary>
                      <p className="sub">{m.recipe}</p>
                    </details>
                  )}
                  <button className="small ghost" onClick={() => logPlanned(m.id)}>I ate this</button>
                </div>
              ))}
            </details>
          )
        ))}
      </div>
    </div>
  );
}
