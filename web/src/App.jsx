import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import Onboarding from './components/Onboarding.jsx';
import Dashboard from './components/Dashboard.jsx';
import LogMeal from './components/LogMeal.jsx';
import Planner from './components/Planner.jsx';
import Trends from './components/Trends.jsx';
import Review from './components/Review.jsx';

const TABS = [
  { id: 'today', label: 'Today', icon: '○' },
  { id: 'log', label: 'Log', icon: '\u{1F4F7}' },
  { id: 'plan', label: 'Plan', icon: '\u{1F4C5}' },
  { id: 'trends', label: 'Trends', icon: '\u{1F4C8}' },
  { id: 'review', label: 'Review', icon: '✨' },
];

export default function App() {
  const [profile, setProfile] = useState(undefined); // undefined = loading, null = needs onboarding
  const [tab, setTab] = useState('today');
  const [error, setError] = useState('');

  useEffect(() => {
    api.getProfile()
      .then((r) => setProfile(r.profile))
      .catch((e) => { setProfile(null); setError(e.message); });
  }, []);

  if (profile === undefined) return <p className="sub">Loading…</p>;

  if (!profile) {
    return (
      <>
        {error && <div className="error-banner">{error}</div>}
        <Onboarding onDone={(p) => { setProfile(p); setError(''); }} />
      </>
    );
  }

  return (
    <>
      {tab === 'today' && <Dashboard onLog={() => setTab('log')} />}
      {tab === 'log' && <LogMeal onLogged={() => setTab('today')} />}
      {tab === 'plan' && <Planner />}
      {tab === 'trends' && <Trends />}
      {tab === 'review' && <Review onProfileChanged={(p) => setProfile(p)} />}

      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            <span className="icon" aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </>
  );
}
