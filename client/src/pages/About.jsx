import { Link } from 'react-router';
import { SHOP, useTitle } from '../lib.js';
import { CREDITS } from '../photos.js';

const TRY = [
  ['Misspell something', <>Search <Link to="/?q=sumsang+a05+skrini">sumsang a05 skrini</Link>. The brand is corrected and the Swahili word for screen is understood. Model numbers are never corrected, because an A15 screen does not fit an A14.</>],
  ['Repair a laptop', <><Link to="/repair">Book a repair</Link>, then play both sides: send a price as staff, approve it as the customer, mark it fixed, and pay.</>],
  ['Refuse the payment', 'Answer the prompt with Not enough balance. Nothing is charged, no order stock moves, and you can send the prompt again.'],
  ['Sell the last one', 'On the staff side, one order is paid but its part ran out first. Receive stock, then prepare it, or cancel it. If another visitor got there first, it is back after 03:00.'],
];

const DECISIONS = [
  ['One small computer holds the shop', 'The app and its database run together in one Cloudflare Durable Object, which does one thing at a time. A payment, its order and the stock change in one transaction, so two people paying for the last screen cannot both get it. The second order is flagged for staff instead of being lost.'],
  ['Stock moves at one clear moment', 'For an order, when the money arrives. For a repair, when the part goes into the laptop. Each change is recorded with who made it and why.'],
  ['The price comes before the work', 'A repair cannot start until the customer approves, and the approved price is frozen. If the catalogue price changes the next day, the customer still pays what they agreed to.'],
  ['The same callback twice is normal', 'M-Pesa can deliver one result more than once, late, or never. Each payment is settled only once. A late success is kept for staff to check, and a missing one is asked for again.'],
  ['The simulator uses the real path', 'The buttons on the payment prompt build the same message Safaricom would send and pass it to the same handler. With sandbox keys, the code asks Safaricom instead and nothing after that changes.'],
  ['Public logins, private visitors', 'Anyone can open the staff side, so it shows initials and part of a phone number. Faults and laptops are picked from lists and the delivery town is not kept, so nobody can leave a message there. Everything is cleared at 03:00 Nairobi time.'],
];

export default function About() {
  useTitle("How it's built");
  return (
    <article className="page prose">
      <h1>How it's built</h1>
      <p className="lead">{SHOP} is an invented shop, named after bisibisi, Swahili for screwdriver. The problems are real: which part fits, which branch has it, what the repair will cost, and whether the money arrived.</p>

      <h2>Four things to try</h2>
      <dl>{TRY.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>

      <h2>Decisions worth explaining</h2>
      <dl>{DECISIONS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>

      <h2>What it runs on</h2>
      <dl>
        <div><dt>Browser</dt><dd>React 19, React Router 8 and Vite 8. Plain CSS, no component library.</dd></div>
        <div><dt>Server</dt><dd>Cloudflare Workers and a Durable Object with SQLite. Hono for routes, and Zod checks every request. Written in SQL, without an ORM.</dd></div>
        <div><dt>Tests</dt><dd>Search, payments, repairs, stock, branch access and the nightly reset run against an in-memory SQLite, with nothing to install or start.</dd></div>
      </dl>

      <h2>What it doesn't do</h2>
      <p>Refunds are made in M-Pesa by hand, and the app says so. Prices, stock and which part fits which model are made up, so please don't order from it.</p>

      <h2 id="photos">Photos</h2>
      <p>Cropped from pictures shared on Wikimedia Commons. The charger's background was replaced and a serial number on the opened phone was blurred. The cropped versions carry the same licences.</p>
      <ul className="credits">
        {CREDITS.map(([what, who, [licence, licenceUrl], source]) => (
          <li key={what}><a href={source}>{what}</a><span>{who}</span><a href={licenceUrl}>{licence}</a></li>
        ))}
      </ul>
      <p><Link className="btn primary" to="/">Find a part</Link></p>
    </article>
  );
}
