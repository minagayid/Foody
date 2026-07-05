async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status} ${res.statusText}`);
  return data;
}

export const api = {
  getProfile: () => request('/profile'),
  saveProfile: (profile) => request('/profile', { method: 'PUT', body: JSON.stringify(profile) }),
  analyzePhoto: (file, hint) => {
    const form = new FormData();
    form.append('photo', file);
    if (hint) form.append('hint', hint);
    return request('/meals/analyze', { method: 'POST', body: form });
  },
  logMeal: (meal) => request('/meals', { method: 'POST', body: JSON.stringify(meal) }),
  deleteMeal: (id) => request(`/meals/${id}`, { method: 'DELETE' }),
  dashboard: () => request('/dashboard'),
  suggest: (slot) => request('/plan/suggest', { method: 'POST', body: JSON.stringify({ slot }) }),
  generateWeekPlan: (weekStart) =>
    request('/plan/week', { method: 'POST', body: JSON.stringify({ week_start: weekStart }) }),
  getPlan: (weekStart) => request(`/plan${weekStart ? `?week_start=${weekStart}` : ''}`),
  logPlanned: (id) => request(`/plan/${id}/log`, { method: 'POST' }),
  addWeight: (weight_kg) => request('/weights', { method: 'POST', body: JSON.stringify({ weight_kg }) }),
  trends: (days = 30) => request(`/trends?days=${days}`),
  weeklyReview: (refresh = false) => request(`/review/weekly${refresh ? '?refresh=1' : ''}`),
  applyAdjustment: (targets) =>
    request('/review/apply-adjustment', { method: 'POST', body: JSON.stringify(targets) }),
};
