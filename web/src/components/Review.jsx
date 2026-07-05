import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Review({ onProfileChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState(false);

  const load = (refresh = false) => {
    setBusy(true);
    setError('');
    return api.weeklyReview(refresh)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  };
  useEffect(() => { load(); }, []);

  async function applyAdjustment() {
    const adj = data.review.target_adjustment;
    setBusy(true);
    try {
      await api.applyAdjustment({
        target_kcal: adj.new_target_kcal,
        target_protein_g: adj.new_target_protein_g,
        target_carbs_g: adj.new_target_carbs_g,
        target_fat_g: adj.new_target_fat_g,
        reason: adj.reason,
      });
      setApplied(true);
      const p = await api.getProfile();
      onProfileChanged(p.profile);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="spread">
        <h1>Weekly review</h1>
        <button className="small ghost" disabled={busy} onClick={() => load(true)}>
          {busy ? '…' : 'Refresh'}
        </button>
      </div>
      <p className="sub">Plan vs. actual for last week, and whether your targets still fit.</p>
      {error && <div className="error-banner">{error}</div>}
      {!data && !error && <p className="sub">Loading…</p>}

      {data && (
        <>
          {data.mock && <p className="mock-note">Mock review — set ANTHROPIC_API_KEY on the server for a personalized coach review.</p>}

          <div className="card">
            <h2 style={{ marginTop: 0 }}>
              Week of {new Date(data.stats.week_start + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}
            </h2>
            <p>{data.review.summary}</p>
            <div className="row">
              <div>
                <div className="muted">Days logged</div>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{data.stats.days_logged}/7</div>
              </div>
              <div>
                <div className="muted">Avg kcal</div>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{data.stats.avg_kcal.toLocaleString()}</div>
              </div>
              <div>
                <div className="muted">Avg protein</div>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{data.stats.avg_protein_g}g</div>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Wins {'\u{1F389}'}</h3>
            <ul className="review-list">
              {data.review.wins.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
            <h3>Opportunities</h3>
            <ul className="review-list">
              {data.review.opportunities.map((o, i) => <li key={i}>{o}</li>)}
            </ul>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Targets</h3>
            {data.review.target_adjustment.recommended ? (
              <>
                <p className="sub">{data.review.target_adjustment.reason}</p>
                <p>
                  Suggested: <strong>{data.review.target_adjustment.new_target_kcal} kcal</strong> · P {data.review.target_adjustment.new_target_protein_g}g ·
                  C {data.review.target_adjustment.new_target_carbs_g}g · F {data.review.target_adjustment.new_target_fat_g}g
                </p>
                {applied
                  ? <p className="sub">Applied ✓ — new targets take effect immediately.</p>
                  : <button disabled={busy} onClick={applyAdjustment}>Apply new targets</button>}
              </>
            ) : (
              <p className="sub">{data.review.target_adjustment.reason || 'Your current targets still fit — no change recommended this week.'}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
