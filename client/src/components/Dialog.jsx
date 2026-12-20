import { useEffect, useRef } from 'react';

/** A native modal with a form: focus, Escape and the backdrop come from the browser. */
export default function Dialog({ title, confirm, dismiss = 'Not now', onConfirm, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  function submit(e) {
    e.preventDefault();
    onConfirm(Object.fromEntries(new FormData(e.currentTarget)));
    ref.current.close(); // gives focus back to the button that opened it, then calls onClose
  }
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title">
      <form onSubmit={submit}>
        <h2 id="dialog-title">{title}</h2>
        {children}
        <div className="dialog-buttons">
          <button type="button" className="btn" onClick={() => ref.current.close()}>{dismiss}</button>
          <button className="btn primary">{confirm}</button>
        </div>
      </form>
    </dialog>
  );
}
