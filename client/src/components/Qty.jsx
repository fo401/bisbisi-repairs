import { useRef } from 'react';
import { useCart } from '../cart.jsx';

/** "Add" until the part is in the cart, then minus, count, plus. */
export default function Qty({ part, primary = false }) {
  const cart = useCart();
  const tapped = useRef(false); // keep keyboard focus here when Add turns into minus and plus, and back
  const inCart = cart.items.find((i) => i.partId === part.id);
  if (!inCart) {
    return (
      <button type="button" className={`btn ${primary ? 'primary' : ''}`} disabled={part.totalStock === 0} autoFocus={tapped.current} onClick={() => { tapped.current = true; cart.add(part); }} aria-label={`Add ${part.name} to cart`}>
        {primary ? 'Add to cart' : 'Add'}
      </button>
    );
  }
  return (
    <span className="qty">
      <button type="button" onClick={() => { tapped.current = true; cart.setQty(part.id, inCart.qty - 1); }} aria-label={`One less ${part.name}`}>−</button>
      <output aria-label={`${part.name} in cart`}>{inCart.qty}</output>
      <button type="button" autoFocus={tapped.current} onClick={() => cart.setQty(part.id, inCart.qty + 1)} aria-label={`One more ${part.name}`}>+</button>
    </span>
  );
}
