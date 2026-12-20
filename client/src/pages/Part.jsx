import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api.js';
import { useCart } from '../cart.jsx';
import { GRADES, kes, useTitle } from '../lib.js';
import { photoFor } from '../photos.js';
import PartPhoto from '../components/PartPhoto.jsx';
import Qty from '../components/Qty.jsx';

export default function Part() {
  const { id } = useParams();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const { items } = useCart();
  useTitle(p?.name);

  useEffect(() => { setP(null); api.part(id).then(setP).catch((e) => setError(e.message)); }, [id]);
  if (error) return <div className="page narrow"><h1>{error}</h1><Link className="btn" to="/">Find a part</Link></div>;
  if (!p) return <p className="page meta">Loading</p>;
  const inCart = items.some((i) => i.partId === p.id);

  return (
    <article className="page part">
      <figure className="plate"><PartPhoto name={photoFor(p)} large /><figcaption className="hint">Shows this kind of part, not the exact item. <Link to="/about#photos">Photo credits</Link></figcaption></figure>
      <div className="part-text">
        <Link className="back" to={`/?q=${encodeURIComponent(`${p.device} ${p.category.slug.replace('-', ' ')}`.toLowerCase())}`}>All {p.device.toLowerCase()} {p.category.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</Link>
        <h1>{p.name}</h1>
        <p className="meta">{GRADES[p.grade]} · {p.sku}</p>
        <p className="price big">{kes(p.price)}</p>
        <div className="actions">
          <Qty part={p} primary />
          {inCart && <Link className="btn primary" to="/checkout">Go to checkout</Link>}
        </div>

        <h2>Fits</h2>
        <ul className="fits">
          {p.fits.map((f) => <li key={f.brand + f.model}>{f.brand} {f.model}{f.code && <span>{f.code}</span>}</li>)}
        </ul>

        {p.device === 'LAPTOP' && <p className="fit-it">Want us to fit it? <Link to={`/repair?laptop=${encodeURIComponent(`${p.fits[0].brand} ${p.fits[0].model}`)}`}>Book a repair</Link></p>}

        <h2>In stock</h2>
        <table className="stock-table">
          <tbody>
            {p.stock.map((s) => (
              <tr key={s.branchId}>
                <th scope="row">{s.branch}</th>
                <td className={`stock ${s.qty === 0 ? 'out' : s.qty <= 2 ? 'low' : 'ok'}`}>{s.qty === 0 ? 'None' : s.qty <= 2 ? `${s.qty} left` : s.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
