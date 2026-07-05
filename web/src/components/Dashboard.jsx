import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

const MACROS = [
  { key: 'protein_g', label: 'Protein', color: 'var(--series-2)' },
  { key: 'carbs_g', label: 'Carbs', color: 'var(--series-1)' },
  { key: 'fat_g', label: 'Fat', color: 'var(--warning)' },
];

export default function Dashboard({ onLog }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.dashboard().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (error) return <div className="error-banner">{error}</div>;
  if (!data) return <p className="sub">Loading…</p>;

  const { targets, totals, remaining, streak, meals } = data;
  const eaten = Math.round(totals.kcal);
  const left = Math.max(0, remaining.kcal);
  const over = remaining.kcal < 0 ? -remaining.kcal : 0;

  async function removeMeal(id) {
    await api.deleteMeal(id);
    load();
  }

  return (
    <div>
      <div className="spread">
        <h1>Today</h1>
        <span className="streak-chip" title="Consecutive days with at least one logged meal">
          {'\u{1F525}'} {streak} day{streak === 1 ? '' : 's'}
        </span>
      </div>

      <div className="card">
        <div className="spread">
          <div>
            <div className="hero-number">
              {over ? over.toLocaleString() : left.toLocaleString()}{' '}
              <span className="hero-unit">kcal {over ? 'over' : 'left'}</span>
            </div>
            <div className="muted">
              {eaten.toLocaleString()} eaten of {targets.kcal.toLocaleString()} kcal target
            </div>
          </div>
        </div>

        {MACROS.map((m) => {
          const done = Math.round(totals[m.key]);
          const target = targets[m.key];
          const pct = Math.min(100, (done / target) * 100);
          return (
            <div className="macro-bar" key={m.key}>
              <div className="meta">
                <span>{m.label}</span>
                <span>{done}g / {target}g</span>
              </div>
              <div className="track">
                <div className="fill" style={{ width: `${pct}%`, background: m.color }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="spread">
          <h2 style={{ margin: 0 }}>Meals</h2>
          <button className="small" onClick={onLog}>+ Log a meal</button>
        </div>
        {meals.length === 0 && (
          <p className="sub" style={{ marginTop: 10 }}>
            Nothing logged yet. Snap a photo of your next meal and Foody will handle the numbers.
          </p>
        )}
        {meals.map((m) => (
          <div className="meal-row" key={m.id}>
            <div>
              <div className="name">{m.name}</div>
              <div className="muted">
                {m.items.length} item{m.items.length === 1 ? '' : 's'} · P {Math.round(m.protein_g)}g · C {Math.round(m.carbs_g)}g · F {Math.round(m.fat_g)}g
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="kcal">{Math.round(m.kcal)} kcal</span>
              <button className="danger small" onClick={() => removeMeal(m.id)} aria-label={`Delete ${m.name}`}>×</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
