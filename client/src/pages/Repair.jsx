import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api, loadWithRetry } from '../api.js';
import { useRequestId, useTitle } from '../lib.js';

export default function Repair() {
  useTitle('Book a laptop repair');
  const [params] = useSearchParams();
  const nav = useNavigate();
  const withId = useRequestId();
  const [options, setOptions] = useState(null); // { laptops, faults }
  const [branches, setBranches] = useState([]);
  // Filled in so a visitor can book without giving real details.
  const [form, setForm] = useState({ laptop: params.get('laptop') || 'HP EliteBook 840 G3', fault: params.get('fault') || '', branchId: '', name: 'Joy Wanjiku', phone: '0700 000 000' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const stops = [loadWithRetry(api.repairOptions, setOptions), loadWithRetry(api.branches, setBranches)];
    return () => stops.forEach((stop) => stop());
  }, []);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      const { ref } = await api.bookRepair(withId({ ...form, laptop: form.laptop || null, branchId: Number(form.branchId) || branches[0].id }));
      nav(`/repair/${ref}`);
    } catch (err) { setError(err.message); setBusy(false); }
  }
  if (!options || !branches.length) return <p className="page meta">Loading</p>;
  const branch = branches.find((b) => String(b.id) === form.branchId) || branches[0];
  const brands = [...new Set(options.laptops.map((l) => l.brand))]; // Map.groupBy is missing on older iPhones

  return (
    <form className="page checkout" onSubmit={submit}>
      <h1>Book a laptop repair</h1>
      <div className="checkout-main">
        <section className="panel">
          <h2>What is wrong?</h2>
          <fieldset className="choices">
            <legend className="sr-only">Fault</legend>
            {options.faults.map((f) => (
              <label key={f.code}><input type="radio" name="fault" required value={f.code} checked={form.fault === f.code} onChange={set('fault')} /><span>{f.name}</span></label>
            ))}
          </fieldset>
        </section>
        <section className="panel">
          <h2>Laptop and branch</h2>
          <div className="fields">
            <label>Laptop model
              <select value={form.laptop} onChange={set('laptop')}>
                {brands.map((brand) => <optgroup key={brand} label={brand}>{options.laptops.filter((l) => l.brand === brand).map((l) => <option key={l.name}>{l.name}</option>)}</optgroup>)}
                <option value="">Another model</option>
              </select>
            </label>
            <label>Bring it to
              <select value={branch.id} onChange={set('branchId')}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            </label>
          </div>
          <p className="hint">{branch.town}. {branch.hours}.{!form.laptop && " We don't stock parts for other models, so the price covers labour only."}</p>
        </section>
        <section className="panel">
          <h2>Customer</h2>
          <p className="hint">This customer is made up. You don't need to enter your own details.</p>
          <div className="fields">
            <label>Name<input required minLength="2" maxLength="80" value={form.name} onChange={set('name')} autoComplete="off" /></label>
            <label>M-Pesa number<input required inputMode="tel" value={form.phone} onChange={set('phone')} autoComplete="off" /></label>
          </div>
        </section>
      </div>
      <section className="panel totals">
        <h2>What happens next</h2>
        <ol className="plain">
          <li>Bring the laptop and its charger.</li>
          <li>A technician checks it and sends you a price.</li>
          <li>Work starts only if you approve.</li>
          <li>Pay when it is fixed, then collect it.</li>
        </ol>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Booking' : 'Book the repair'}</button>
        <p className="hint">Nothing to pay now.</p>
      </section>
    </form>
  );
}
