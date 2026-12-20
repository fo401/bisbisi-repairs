import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api } from '../api.js';
import { useTitle } from '../lib.js';

export const SESSION_KEY = 'bisbisi-staff-session';

// Public on purpose: these accounts only open demo data. They match `staff` in server/src/catalogue.js.
const DEMO = [
  ['office', 'office-demo', 'Head office', 'Sees every branch'],
  ['luthuli', 'luthuli-demo', 'Luthuli Avenue counter', 'Sees one branch, and the API refuses the rest'],
];

export default function StaffLogin() {
  useTitle('Staff');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const { search } = useLocation(); // which tab they were heading for

  async function signIn(username, password) {
    setBusy(true); setError(null);
    try {
      const s = await api.login(username, password);
      // sessionStorage: the token is gone when the shop PC's browser closes.
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
      nav(`/staff${search}`, { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    signIn(form.get('username'), form.get('password'));
  }

  return (
    <div className="page narrow">
      <h1>The staff side</h1>
      <p className="lead">Pick who to sign in as. Customer details are masked, and everything resets each night.</p>
      <ul className="accounts">
        {DEMO.map(([username, password, name, can]) => (
          <li key={username}>
            <button type="button" disabled={busy} onClick={() => signIn(username, password)}><strong>{name}</strong><span>{can}</span></button>
          </li>
        ))}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      <details>
        <summary>Sign in with a username</summary>
        <form onSubmit={submit}>
          <label>Username<input name="username" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="btn" disabled={busy}>Sign in</button>
        </form>
      </details>
    </div>
  );
}
