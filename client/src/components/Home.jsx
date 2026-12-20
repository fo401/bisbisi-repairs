import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, loadWithRetry } from '../api.js';
import PartPhoto from './PartPhoto.jsx';

const KINDS = [
  ['Phone parts', [['screen', 'Screens', 'phone screen'], ['battery', 'Batteries', 'phone battery'], ['charging', 'Charging boards', 'charging board'], ['camera', 'Cameras', 'camera'],
    ['back-cover', 'Back covers', 'back cover'], ['frame', 'Frames', 'frame'], ['sim-tray', 'SIM trays', 'sim tray']]],
  ['Laptop parts', [['laptop-screen', 'Screens', 'laptop screen'], ['laptop-battery', 'Batteries', 'laptop battery'], ['keyboard', 'Keyboards', 'keyboard'], ['charger', 'Chargers', 'charger']]],
];

// What was typed, and what the search makes of it. Each one is a test case in server/test/search.test.js.
const EXAMPLES = [
  ['sumsang a05 skrini', 'Samsung Galaxy A05, screen', 'Spelling fixed, Swahili read'],
  ['ki7 kava', 'Tecno Spark 10 Pro, back cover', 'Code from the back of the phone'],
  ['840g3 betri', 'HP EliteBook 840 G3, battery', 'Missing space, short model name'],
  ['iphone11 lcd', 'iPhone 11, screen', 'Trade word for a screen'],
];

export default function Home() {
  const [branches, setBranches] = useState([]);
  useEffect(() => loadWithRetry(api.branches, setBranches), []);

  return (
    <div className="page">
      {KINDS.map(([title, kinds]) => (
        <section key={title}>
          <h2>{title}</h2>
          <ul className="kinds">
            {kinds.map(([photo, name, q]) => (
              <li key={photo}><Link to={`/?q=${q.replaceAll(' ', '+')}`}><PartPhoto name={photo} large /><span>{name}</span></Link></li>
            ))}
          </ul>
        </section>
      ))}

      <section>
        <h2>Type it the way you say it</h2>
        <ul className="examples">
          {EXAMPLES.map(([q, meaning, why]) => (
            <li key={q}>
              <Link to={`/?q=${encodeURIComponent(q)}`}>
                <span className="typed">{q}</span>
                <span className="read"><strong>{meaning}</strong><small>{why}</small></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {branches.length > 0 && (
        <section>
          <h2>Branches</h2>
          <ul className="branches">
            {branches.map((b) => (
              <li key={b.id}>
                <strong>{b.name}{b.town !== b.name && <span>, {b.town}</span>}</strong>
                <span>{b.hours}</span>
                <span>{b.partsInStock} parts in stock</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
