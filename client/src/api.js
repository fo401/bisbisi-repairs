export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message || `Request failed (${status})`);
    this.status = status;
    this.code = body?.error?.code;
    this.details = body?.error?.details;
  }
}

async function request(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new ApiError(0, { error: { message: 'No connection. Check your internet and try again.' } }); });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

/**
 * Load something a page can't work without, retrying every 3 s: one dropped request on mobile data
 * must not leave a gap. Returns a stop function for useEffect.
 */
export function loadWithRetry(fetchData, show) {
  let stop = false; let timer;
  const run = () => fetchData()
    .then((d) => { if (!stop) show(d); })
    .catch((e) => {
      const refused = e.status >= 400 && e.status < 500 && e.status !== 429; // asking again won't help
      if (!stop && !refused) timer = setTimeout(run, 3000);
    });
  run();
  return () => { stop = true; clearTimeout(timer); };
}

export const api = {
  search: (q) => request(`/api/search?q=${encodeURIComponent(q)}`),
  part: (id) => request(`/api/parts/${id}`),
  branches: () => request('/api/branches'),
  zones: () => request('/api/delivery-zones'),
  createOrder: (body) => request('/api/orders', { method: 'POST', body }),
  order: (ref) => request(`/api/orders/${ref}`),
  repairOptions: () => request('/api/repair-options'),
  bookRepair: (body) => request('/api/repairs', { method: 'POST', body }),
  repair: (ref) => request(`/api/repairs/${ref}`),
  answerQuote: (ref, approve) => request(`/api/repairs/${ref}/answer`, { method: 'POST', body: { approve } }),
  // kind: 'orders' or 'repairs'
  pay: (kind, ref) => request(`/api/${kind}/${ref}/pay`, { method: 'POST' }),
  answerPrompt: (kind, ref, answer) => request(`/api/${kind}/${ref}/prompt`, { method: 'POST', body: { answer } }),

  login: (username, password) => request('/api/admin/login', { method: 'POST', body: { username, password } }),
  admin: {
    summary: (t) => request('/api/admin/summary', { token: t }),
    orders: (t) => request('/api/admin/orders', { token: t }),
    ready: (t, id) => request(`/api/admin/orders/${id}/ready`, { method: 'POST', token: t }),
    dispatch: (t, id, body) => request(`/api/admin/orders/${id}/dispatch`, { method: 'POST', body, token: t }),
    complete: (t, id) => request(`/api/admin/orders/${id}/complete`, { method: 'POST', token: t }),
    resolve: (t, id, action) => request(`/api/admin/orders/${id}/resolve`, { method: 'POST', body: { action }, token: t }),
    repairs: (t) => request('/api/admin/repairs', { token: t }),
    repairParts: (t, id) => request(`/api/admin/repairs/${id}/parts`, { token: t }),
    // step: 'quote', 'finish', 'collect' or 'resolve'
    repairStep: (t, id, step, body) => request(`/api/admin/repairs/${id}/${step}`, { method: 'POST', body, token: t }),
    lowStock: (t) => request('/api/admin/stock/low', { token: t }),
    movements: (t) => request('/api/admin/stock/movements', { token: t }),
    adjust: (t, body) => request('/api/admin/stock/adjust', { method: 'POST', body, token: t }),
  },
};
