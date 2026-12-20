import { Link } from 'react-router';
import { GRADES, kes } from '../lib.js';
import { photoFor } from '../photos.js';
import PartPhoto from './PartPhoto.jsx';
import Qty from './Qty.jsx';

function stockLine(stock) {
  const have = stock.filter((s) => s.qty > 0);
  if (!have.length) return ['out', 'Out of stock'];
  if (have.length === 1) return ['low', `Only at ${have[0].branch}, ${have[0].qty} left`];
  if (have.length <= 3) return ['ok', `In stock at ${have.map((s) => s.branch).join(', ')}`];
  return ['ok', `In stock at ${have.length} of ${stock.length} branches`];
}

const fitsLine = (p) => {
  const shown = p.matchedModel || `${p.fits[0].brand} ${p.fits[0].model}`;
  const others = p.fits.length - 1;
  return `Fits ${shown}${others ? ` and ${others} more` : ''}`;
};

export default function PartList({ parts }) {
  return (
    <ul className="parts">
      {parts.map((p) => {
        const [level, text] = stockLine(p.stock);
        return (
          <li key={p.id} className="part-row">
            <span className="thumb"><PartPhoto name={photoFor(p)} /></span>
            <div className="what">
              <Link to={`/part/${p.id}`}>{p.name}</Link>
              <p>{fitsLine(p)} · {GRADES[p.grade]}</p>
              <p className={`stock ${level}`}>{text}</p>
            </div>
            <strong className="price">{kes(p.price)}</strong>
            <Qty part={p} />
          </li>
        );
      })}
    </ul>
  );
}
