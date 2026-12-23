async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

export const api = {
  config: () => request('GET', '/api/config'),
  startSession: (info) => request('POST', '/api/sessions', info),
  attempt: (body) => request('POST', '/api/attempt', body),
  revise: (body) => request('POST', '/api/revise', body),
  event: (body) => request('POST', '/api/events', body),
  deleteSession: (code) => request('DELETE', `/api/sessions/${encodeURIComponent(code)}`),
  exportUrl: (code) => `/api/sessions/${encodeURIComponent(code)}/export`,
};
