import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import LineChart from './LineChart.jsx';

export default function Trends() {
  const [data, setData] = useState(null);
  const [days, setDays] = useState(30);
  const [error, setError] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [busy, setBusy] = useState(false);

  const load = (d = days) => api.trends(d).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(days); }, [days]);

  if (error) return <div className="error-banner">{error}</div>;
  if (!data) return <p className="sub">Loading…</p>;

  const kcalPoints = data.calories.map((c) => ({ x: c.date, y: c.kcal }));
  const weightPoints = data.weights.map((w) => ({ x: w.date, y: w.weight_kg }));

  async function addWeight() {
    const w = Number(weightInput);
    if (!w) return;
    setBusy(true);
    try {
      await api.addWeight(w);
      setWeightInput('');
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="spread">
        <h1>Trends</h1>
        <span className="streak-chip">{'\u{1F525}'} {data.streak} day{data.streak === 1 ? '' : 's'}</span>
      </div>
      <p className="sub">Progress is a trend, not a single day.</p>

      <div className="row" style={{ marginBottom: 12 }}>
        {[7, 30, 90].map((d) => (
          <button key={d} className={days === d ? 'small' : 'small ghost'} onClick={() => setDays(d)}>
            Last {d} days
          </button>
        ))}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Daily calories</h2>
        <LineChart
          points={kcalPoints}
          refLine={data.target_kcal ? { value: data.target_kcal, label: `Target ${data.target_kcal.toLocaleString()}` } : null}
          color="var(--series-1)"
          unit="kcal"
        />
        {kcalPoints.length > 0 && (
          <details>
            <summary className="muted" style={{ cursor: 'pointer' }}>View as table</summary>
            <table className="data">
              <thead><tr><th>Date</th><th>kcal</th><th>Protein</th><th>Carbs</th><th>Fat</th></tr></thead>
              <tbody>
                {data.calories.map((c) => (
                  <tr key={c.date}>
                    <td>{c.date}</td><td>{Math.round(c.kcal)}</td><td>{Math.round(c.protein_g)}g</td>
                    <td>{Math.round(c.carbs_g)}g</td><td>{Math.round(c.fat_g)}g</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Weight</h2>
        <LineChart
          points={weightPoints}
          color="var(--series-1)"
          unit="kg"
          formatValue={(v) => (Math.round(v * 10) / 10).toLocaleString()}
        />
        <div className="row" style={{ marginTop: 12 }}>
          <input type="number" inputMode="decimal" step="0.1" placeholder="Today's weight (kg)"
                 value={weightInput} onChange={(e) => setWeightInput(e.target.value)} />
          <button className="small" disabled={busy || !weightInput} onClick={addWeight}>Add weigh-in</button>
        </div>
        {weightPoints.length > 0 && (
          <details>
            <summary className="muted" style={{ cursor: 'pointer' }}>View as table</summary>
            <table className="data">
              <thead><tr><th>Date</th><th>Weight</th></tr></thead>
              <tbody>
                {data.weights.map((w) => (
                  <tr key={w.date}><td>{w.date}</td><td>{w.weight_kg} kg</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </div>
    </div>
  );
}
