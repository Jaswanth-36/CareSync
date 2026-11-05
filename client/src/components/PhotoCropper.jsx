import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';

const VIEW = 280; // crop window size in px (shown as a circle)
const OUT = 512; // saved photo size in px (square; the app displays it round)

/* Lets the person move and zoom a picked photo inside a round window, then returns a square JPEG blob.
 * Drag (mouse or finger) to move, slider or +/- to zoom. */
export default function PhotoCropper({ src, onCancel, onDone }) {
  const imgRef = useRef(null);
  const drag = useRef(null);
  const [nat, setNat] = useState(null); // natural size of the picture
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // top-left corner of the picture inside the window
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const base = nat ? Math.max(VIEW / nat.w, VIEW / nat.h) : 1; // scale that just covers the window
  const scale = base * zoom;

  // The picture must always cover the whole window (no empty corners).
  const clamp = (p, sc = scale) => {
    if (!nat) return p;
    return { x: Math.min(0, Math.max(VIEW - nat.w * sc, p.x)), y: Math.min(0, Math.max(VIEW - nat.h * sc, p.y)) };
  };

  const onLoad = (e) => {
    const w = e.target.naturalWidth;
    const h = e.target.naturalHeight;
    const b = Math.max(VIEW / w, VIEW / h);
    setNat({ w, h });
    setPos({ x: (VIEW - w * b) / 2, y: (VIEW - h * b) / 2 });
  };

  const changeZoom = (z) => {
    const nz = Math.min(4, Math.max(1, z));
    const ns = base * nz;
    // keep whatever is in the middle of the window in the middle
    const cx = (VIEW / 2 - pos.x) / scale;
    const cy = (VIEW / 2 - pos.y) / scale;
    setZoom(nz);
    setPos(clamp({ x: VIEW / 2 - cx * ns, y: VIEW / 2 - cy * ns }, ns));
  };

  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
  };
  const move = (e) => {
    if (!drag.current) return;
    setPos(clamp({ x: drag.current.ox + e.clientX - drag.current.sx, y: drag.current.oy + e.clientY - drag.current.sy }));
  };
  const up = () => { drag.current = null; };

  const onKey = (e) => {
    const step = 12;
    const d = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (d) { e.preventDefault(); setPos((p) => clamp({ x: p.x + d[0], y: p.y + d[1] })); }
  };

  useEffect(() => () => { drag.current = null; }, []);

  const apply = () => {
    if (!nat) return;
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUT;
      canvas.height = OUT;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background
      ctx.fillRect(0, 0, OUT, OUT);
      ctx.imageSmoothingQuality = 'high';
      const sw = VIEW / scale;
      ctx.drawImage(imgRef.current, -pos.x / scale, -pos.y / scale, sw, sw, 0, 0, OUT, OUT);
      canvas.toBlob(
        (blob) => {
          setBusy(false);
          if (!blob) return setError('Could not prepare this photo. Try another image.');
          onDone(blob);
        },
        'image/jpeg',
        0.9
      );
    } catch {
      setBusy(false);
      setError('Could not prepare this photo. Try another image.');
    }
  };

  return (
    <Modal title="Adjust your photo" onClose={onCancel}>
      <div style={{ display: 'grid', gap: 14, justifyItems: 'center' }}>
        <div
          tabIndex={0}
          role="application"
          aria-label="Photo position. Drag or use arrow keys to move."
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={onKey}
          style={{ position: 'relative', width: VIEW, height: VIEW, maxWidth: '100%', overflow: 'hidden', borderRadius: 16, background: '#111', touchAction: 'none', cursor: 'grab', userSelect: 'none' }}
        >
          <img
            ref={imgRef}
            src={src}
            alt=""
            onLoad={onLoad}
            onError={() => setError('This image could not be opened. Try another one.')}
            draggable={false}
            style={{ position: 'absolute', left: pos.x, top: pos.y, width: nat ? nat.w * scale : 'auto', height: nat ? nat.h * scale : 'auto', maxWidth: 'none', pointerEvents: 'none' }}
          />
          {/* round guide: everything outside the circle is dimmed */}
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', boxShadow: '0 0 0 400px rgba(0,0,0,.55)', border: '2px solid #fff', pointerEvents: 'none' }} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: VIEW, maxWidth: '100%' }}>
          <button type="button" className="btn ghost sm" onClick={() => changeZoom(zoom - 0.25)} aria-label="Zoom out">-</button>
          <input type="range" min="1" max="4" step="0.01" value={zoom} onChange={(e) => changeZoom(Number(e.target.value))} aria-label="Zoom" style={{ flex: 1 }} />
          <button type="button" className="btn ghost sm" onClick={() => changeZoom(zoom + 0.25)} aria-label="Zoom in">+</button>
        </div>
        <small className="muted">Drag the photo to move it, use the slider to zoom.</small>
        {error && <p className="error" role="alert">{error}</p>}

        <div className="row gap" style={{ width: '100%', justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn primary" onClick={apply} disabled={!nat || busy}>{busy ? 'Preparing...' : 'Use photo'}</button>
        </div>
      </div>
    </Modal>
  );
}
