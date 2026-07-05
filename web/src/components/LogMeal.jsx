import React, { useRef, useState } from 'react';
import { api } from '../api.js';

// Editing grams rescales that item's macros proportionally — the per-100g
// nutrition stays fixed, the portion changes.
function rescale(item, grams) {
  const factor = item.grams > 0 ? grams / item.grams : 0;
  return {
    ...item,
    grams,
    kcal: Math.round(item.kcal * factor * 10) / 10,
    protein_g: Math.round(item.protein_g * factor * 10) / 10,
    carbs_g: Math.round(item.carbs_g * factor * 10) / 10,
    fat_g: Math.round(item.fat_g * factor * 10) / 10,
  };
}

const sum = (items, k) => Math.round(items.reduce((s, it) => s + (Number(it[k]) || 0), 0));

export default function LogMeal({ onLogged }) {
  const fileRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [file, setFile] = useState(null);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // {photo, analysis, mock}
  const [name, setName] = useState('');
  const [items, setItems] = useState([]);
  const [slot, setSlot] = useState('meal');

  function pick(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setResult(null);
    setItems([]);
    setError('');
  }

  async function analyze() {
    setBusy(true);
    setError('');
    try {
      const r = await api.analyzePhoto(file, hint);
      setResult(r);
      setName(r.analysis.meal_name);
      setItems(r.analysis.items);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await api.logMeal({ name, items, slot, photo: result?.photo || null, source: 'photo' });
      onLogged();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  const editItem = (i, patch) => setItems((arr) => arr.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  return (
    <div>
      <h1>Log a meal</h1>
      <p className="sub">Snap a photo — Foody identifies the food, estimates portions and does the math. You get the final say.</p>
      {error && <div className="error-banner">{error}</div>}

      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />

      {!preview && (
        <div className="photo-drop" onClick={() => fileRef.current.click()}>
          <div style={{ fontSize: 40 }}>{'\u{1F4F7}'}</div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Take or choose a photo</div>
          <div className="muted">JPEG, PNG or WebP</div>
        </div>
      )}

      {preview && (
        <div className="card">
          <img className="photo-preview" src={preview} alt="Your meal" />
          {!result && (
            <>
              <label>Optional hint</label>
              <input value={hint} onChange={(e) => setHint(e.target.value)} placeholder='e.g. "the sauce is olive oil based"' />
              <div className="row" style={{ marginTop: 12 }}>
                <button className="ghost" onClick={() => fileRef.current.click()}>Retake</button>
                <button disabled={busy} onClick={analyze}>{busy ? 'Analyzing…' : 'Analyze photo'}</button>
              </div>
            </>
          )}
        </div>
      )}

      {result && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Check the estimate</h2>
          <p className="muted">{result.analysis.notes}</p>
          {result.mock && <p className="mock-note">Mock analysis — set ANTHROPIC_API_KEY on the server for real photo analysis.</p>}

          <label>Meal name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} />

          <label>Meal slot</label>
          <select value={slot} onChange={(e) => setSlot(e.target.value)}>
            {['breakfast', 'lunch', 'dinner', 'snack', 'meal'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>

          <h3>Items — adjust grams if the portions look off</h3>
          {items.map((it, i) => (
            <div className="item-edit" key={i}>
              <input value={it.name} onChange={(e) => editItem(i, { name: e.target.value })} aria-label="Item name" />
              <input
                type="number"
                inputMode="numeric"
                value={Math.round(it.grams)}
                onChange={(e) => setItems((arr) => arr.map((x, j) => (j === i ? rescale(x, Number(e.target.value) || 0) : x)))}
                aria-label="Grams"
              />
              <span className="kcal">{Math.round(it.kcal)} kcal</span>
              <button className="remove" onClick={() => setItems((arr) => arr.filter((_, j) => j !== i))} aria-label="Remove item">×</button>
            </div>
          ))}

          <p className="sub" style={{ marginTop: 12 }}>
            Total: <strong>{sum(items, 'kcal')} kcal</strong> · P {sum(items, 'protein_g')}g · C {sum(items, 'carbs_g')}g · F {sum(items, 'fat_g')}g
          </p>

          <button disabled={busy || items.length === 0 || !name} onClick={confirm} style={{ width: '100%' }}>
            {busy ? 'Logging…' : 'Looks right — log it'}
          </button>
        </div>
      )}
    </div>
  );
}
