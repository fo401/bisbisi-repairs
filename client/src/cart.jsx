import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { photoFor } from './photos.js';

const CartContext = createContext(null);
const KEY = 'bisbisi-cart';
const MAX_QTY = 50; // same limit as the API

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(load); // [{ partId, name, photo, price, qty }]
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* private mode */ } }, [items]);

  const value = useMemo(() => ({
    items,
    count: items.reduce((s, i) => s + i.qty, 0),
    subtotal: items.reduce((s, i) => s + i.qty * i.price, 0),
    add: (part, qty = 1) => setItems((cur) => {
      const found = cur.find((i) => i.partId === part.id);
      if (found) return cur.map((i) => (i.partId === part.id ? { ...i, qty: Math.min(i.qty + qty, MAX_QTY) } : i));
      return [...cur, { partId: part.id, name: part.name, photo: photoFor(part), price: part.price, qty }];
    }),
    setQty: (partId, qty) => setItems((cur) => cur.map((i) => (i.partId === partId ? { ...i, qty: Math.min(qty, MAX_QTY) } : i)).filter((i) => i.qty > 0)),
    refresh: (p) => setItems((cur) => cur.map((i) => (i.partId === p.id ? { ...i, name: p.name, photo: photoFor(p), price: p.price } : i))),
    clear: () => setItems([]),
  }), [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
