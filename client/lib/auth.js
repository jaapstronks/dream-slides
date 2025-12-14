export async function me() {
  const res = await fetch('/api/auth/me', { headers: { 'Content-Type': 'application/json' } });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error((await res.text()) || `Request failed (${res.status})`);
  const body = await res.json();
  return body?.user || null;
}

export async function login(email, password) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error((await res.text()) || `Login failed (${res.status})`);
  const body = await res.json();
  return body?.user || null;
}

export async function logout() {
  const res = await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error((await res.text()) || `Logout failed (${res.status})`);
  return true;
}


