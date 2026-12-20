import { useEffect } from 'react';
import { Link, Route, Routes, useLocation, useParams } from 'react-router';
import { CartProvider, useCart } from './cart.jsx';
import { SHOP, useTitle } from './lib.js';
import Shop from './pages/Shop.jsx';
import Part from './pages/Part.jsx';
import Checkout from './pages/Checkout.jsx';
import OrderStatus from './pages/OrderStatus.jsx';
import Repair from './pages/Repair.jsx';
import RepairStatus from './pages/RepairStatus.jsx';
import About from './pages/About.jsx';
import StaffLogin from './pages/StaffLogin.jsx';
import StaffDashboard from './pages/StaffDashboard.jsx';

/** The head of a screw: bisibisi is Swahili for screwdriver. */
function Logo() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M12 6.5v11M6.5 12h11" transform="rotate(24 12 12)" stroke="#1d5570" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

function Header() {
  const { count } = useCart();
  return (
    <header className="topbar">
      <div className="wrap">
        <Link to="/" className="brand"><Logo />{SHOP}</Link>
        <nav aria-label="Main">
          <Link to="/repair">Repairs</Link>
          <Link to="/staff">Staff</Link>
          <Link to="/checkout" aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>Cart{count > 0 && <span className="count">{count}</span>}</Link>
        </nav>
      </div>
    </header>
  );
}

/** A fresh page for each part, order or repair, so going Back never shows one under another's address. */
function Fresh({ page: Page }) {
  const { id, ref } = useParams();
  return <Page key={id || ref} />;
}

function NotFound() {
  useTitle('Page not found');
  return (
    <div className="page narrow">
      <h1>That page isn't here</h1>
      <p className="lead">The address may be mistyped. Orders and repairs in this demo are cleared every night, so an old link stops working too.</p>
      <Link className="btn primary" to="/">Find a part</Link>
    </div>
  );
}

export default function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView(); else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (
    <CartProvider>
      <p className="notice">
        <span className="wrap">Portfolio demo. The shop is fictional and payments are simulated. <Link to="/about">How it's built</Link></span>
      </p>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Shop />} />
          <Route path="/part/:id" element={<Fresh page={Part} />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/order/:ref" element={<Fresh page={OrderStatus} />} />
          <Route path="/repair" element={<Repair />} />
          <Route path="/repair/:ref" element={<Fresh page={RepairStatus} />} />
          <Route path="/about" element={<About />} />
          <Route path="/staff/login" element={<StaffLogin />} />
          <Route path="/staff" element={<StaffDashboard />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="footer">
        <div className="wrap">
          <span>Designed and built by Ian</span>
          <Link to="/about">How it's built</Link>
        </div>
      </footer>
    </CartProvider>
  );
}
