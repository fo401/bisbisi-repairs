import { useState } from 'react';
import { Link } from 'react-router';

// Points are measured on the photo itself, as a share of its width and height.
const DEVICES = {
  phone: {
    title: 'Phone', alt: 'A phone with its back cover taken off', width: 1660, height: 1844,
    points: [
      ['Cameras', .555, .108, '/?q=phone+camera'],
      ['Frames', .962, .27, '/?q=phone+frame'],
      ['Batteries', .83, .45, '/?q=phone+battery'],
      ['Back covers', .3, .67, '/?q=phone+back+cover'],
      ['Charging boards', .69, .925, '/?q=charging+board'],
    ],
  },
  laptop: {
    title: 'Laptop', alt: 'A laptop with its base taken off', width: 1229, height: 1366,
    points: [
      ['Screen', .86, .035, '/repair?fault=SCREEN'],
      ['Battery', .76, .105, '/repair?fault=BATTERY'],
      ['Charging', .06, .165, '/repair?fault=CHARGING'],
      ['Fan', .28, .345, '/repair?fault=HEAT'],
      ['Keyboard', .69, .48, '/repair?fault=KEYS'],
      ['Power', .46, .67, '/repair?fault=POWER'],
    ],
  },
};
const W = 640;
const PHOTO_W = 432; // of W. The names stand in the rest.
const H = 480;

/** A device taken apart. On the phone each name opens that kind of part; on the laptop it starts a repair. */
export default function Opened() {
  const [device, setDevice] = useState('phone');
  const [active, setActive] = useState(null);
  const d = DEVICES[device];
  const labelY = (i) => 40 + i * ((H - 80) / (d.points.length - 1));
  return (
    <div className="opened">
      <fieldset className="segmented">
        <legend className="sr-only">Device on the bench</legend>
        {Object.entries(DEVICES).map(([key, x]) => (
          <label key={key}><input type="radio" name="device" checked={device === key} onChange={() => { setDevice(key); setActive(null); }} /><span>{x.title}</span></label>
        ))}
      </fieldset>
      <div className={`bench ${active ? 'picking' : ''}`}>
        <img src={`/photos/${device}-open-1120.webp`} srcSet={`/photos/${device}-open-560.webp 560w, /photos/${device}-open-1120.webp 1120w`} sizes="(min-width: 900px) 420px, 66vw" alt={d.alt} width={d.width} height={d.height} />
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {d.points.map(([name, x, y], i) => {
            const path = `M${x * PHOTO_W} ${y * H}L${PHOTO_W + 12} ${labelY(i)}H${PHOTO_W + 24}`;
            return (
              <g key={name} className={`leader ${active === name ? 'on' : ''}`}>
                <path className="edge" d={path} /><path d={path} /><circle cx={x * PHOTO_W} cy={y * H} r="6" />
              </g>
            );
          })}
        </svg>
        <ul>
          {d.points.map(([name, , , to], i) => (
            <li key={name} style={{ top: `${(labelY(i) / H) * 100}%` }}>
              <Link to={to} aria-label={device === 'laptop' ? `${name}: book a repair` : undefined} onMouseEnter={() => setActive(name)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(name)} onBlur={() => setActive(null)}>{name}</Link>
            </li>
          ))}
        </ul>
      </div>
      <p>{device === 'phone' ? 'Choose a part to see what fits your phone' : 'Choose what is wrong to book a repair'}</p>
    </div>
  );
}
