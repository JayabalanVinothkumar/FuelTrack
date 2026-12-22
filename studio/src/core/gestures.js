// Pointer-based gesture recogniser: horizontal pan (with velocity), pinch (scale + centre) and long-press.
// Works with touch on iPhone; on desktop, ctrl+wheel emulates pinch for testing.

export function gestures(el, h = {}) {
  const pts = new Map();
  let mode = null; // 'pan' | 'pinch' | null
  let start = null, lastX = 0, lastT = 0, vx = 0, pinch0 = 0, lpTimer = 0, moved = false;

  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const centre = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      start = { x: e.clientX, y: e.clientY, t: performance.now(), target: e.target };
      lastX = e.clientX; lastT = start.t; vx = 0; moved = false; mode = null;
      if (h.longPress) {
        clearTimeout(lpTimer);
        lpTimer = setTimeout(() => { if (!moved && pts.size === 1) { mode = "long"; h.longPress(start.target, start); } }, 420);
      }
    } else if (pts.size === 2 && h.pinchStart) {
      clearTimeout(lpTimer);
      if (mode === "pan") h.panEnd?.({ dx: 0, vx: 0, cancelled: true });
      mode = "pinch"; pinch0 = dist();
      h.pinchStart(centre());
    }
  }, { passive: true });

  el.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode === "pinch") { h.pinchMove?.({ scale: dist() / pinch0, ...centre() }); return; }
    if (!start || mode === "long") return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) > 8) { moved = true; clearTimeout(lpTimer); }
    if (!mode && moved) {
      if (Math.abs(dx) > Math.abs(dy) * 1.2 && h.panStart && h.panStart(start) !== false) mode = "pan";
      else mode = "scroll";
    }
    if (mode === "pan") {
      const now = performance.now();
      const inst = (e.clientX - lastX) / Math.max(1, now - lastT) * 1000;
      vx = vx * 0.6 + inst * 0.4; lastX = e.clientX; lastT = now;
      h.panMove?.({ dx, dy });
    }
  }, { passive: true });

  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    clearTimeout(lpTimer);
    if (mode === "pinch" && pts.size < 2) { mode = "pinch-done"; h.pinchEnd?.(); return; }
    if (pts.size === 0) {
      if (mode === "pan") h.panEnd?.({ dx: e.clientX - start.x, vx });
      if (mode === "long") h.longPressEnd?.();
      mode = null; start = null;
    }
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);

  // Desktop / trackpad pinch emulation (ctrl + wheel), handy for testing.
  let wheelScale = 1, wheelT = 0;
  el.addEventListener("wheel", (e) => {
    if (!e.ctrlKey || !h.pinchStart) return;
    e.preventDefault();
    if (!wheelT) { wheelScale = 1; h.pinchStart({ x: e.clientX, y: e.clientY }); }
    wheelScale *= Math.exp(-e.deltaY / 200);
    h.pinchMove?.({ scale: wheelScale, x: e.clientX, y: e.clientY });
    clearTimeout(wheelT);
    wheelT = setTimeout(() => { wheelT = 0; h.pinchEnd?.(); }, 160);
  }, { passive: false });

  // iOS Safari native gesture events (pinch on trackpad-less devices still uses pointers; these block page zoom)
  el.addEventListener("gesturestart", (e) => e.preventDefault());
  el.addEventListener("gesturechange", (e) => e.preventDefault());
}
