// Draws a web of trust as orbits: seeds (stars) in the centre, trusted accounts on the ring of their hop count,
// strangers (hollow) and known bots (red) drifting outside the last ring. Used by the home page, the app and the lab.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const THEMES = {
  sun: { ink: "#15123F", line: "rgba(21,18,63,.22)", seed: "#15123F", ok: "#5B3DF5", bad: "#E5372B", paper: "#FFDA1F" },
  sky: { ink: "#15123F", line: "rgba(21,18,63,.2)", seed: "#FFDA1F", ok: "#5B3DF5", bad: "#E5372B", paper: "#DDE4FF" },
  space: { ink: "#F3F1FF", line: "rgba(200,196,255,.24)", seed: "#FFDA1F", ok: "#8FA2FF", bad: "#FF6A5C", paper: "#0D0A2E" },
};
const TAU = Math.PI * 2;

export class OrbitView {
  constructor(canvas, { theme = "sky", labels = true, fit = 1 } = {}) {
    Object.assign(this, { canvas, c: canvas.getContext("2d"), t: THEMES[theme], labels, fit, nodes: new Map(), edges: [], fx: [], clock: 0, last: 0, visible: false });
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.loop(); }).observe(canvas);
    canvas.addEventListener("pointermove", e => { const b = canvas.getBoundingClientRect(); this.mouse = [e.clientX - b.left, e.clientY - b.top]; if (still) this.frame(0); });
    canvas.addEventListener("pointerleave", () => { this.mouse = null; });
    this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2), w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.canvas.width = w * d; this.canvas.height = h * d; this.c.setTransform(d, 0, 0, d, 0, 0);
    this.w = w; this.h = h; this.R = (Math.min(w, h) / 2) * 0.72 * this.fit; // radius of the last trusted ring
    this.frame(0);
  }
  ring(h) { return this.R * (0.2 + 0.2 * h); }
  radius(n) { return n.hops < 0 ? this.R * (1.2 + 0.1 * (n.k % 2)) : n.hops === 0 ? (this.count[0] > 1 ? this.R * 0.17 : 0) : this.ring(n.hops); }

  /** nodes: [{ id, label, hops, bot }] (bot only changes how an untrusted account is drawn), edges: [[voucher id, vouchee id]] */
  set(nodes, edges) {
    const keep = new Map(); this.count = {};
    nodes.forEach(n => (this.count[n.hops] = (this.count[n.hops] ?? 0) + 1));
    const seen = {};
    nodes.forEach(n => {
      const old = this.nodes.get(n.id), k = (seen[n.hops] = (seen[n.hops] ?? -1) + 1);
      const home = (k / this.count[n.hops]) * TAU + n.hops * 1.9 + 0.5;
      keep.set(n.id, { ...n, k, home: old && old.hops === n.hops && old.of === this.count[n.hops] ? old.home : home, of: this.count[n.hops], a: old?.a ?? home, r: old?.r ?? null, flash: old && old.hops !== n.hops ? 1 : old?.flash ?? 0 });
    });
    this.nodes = keep; this.edges = edges.filter(([a, b]) => keep.has(a) && keep.has(b));
    if (still) { this.nodes.forEach(n => { n.r = null; n.a = n.home; }); this.frame(0); }
  }
  /** A coin flies from one account to another; when refused it bounces off the last ring. */
  pay(from, to, ok) { this.fx.push({ kind: "pay", from, to, ok, t: 0 }); if (still) this.fx = []; }

  loop() { if (this.running || still) return; this.running = true; this.last = performance.now(); requestAnimationFrame(t => this.tick(t)); }
  tick(now) {
    if (!this.visible) { this.running = false; return; }
    const dt = Math.min((now - this.last) / 1000, 0.05); this.last = now; this.clock += dt;
    this.frame(dt); requestAnimationFrame(t => this.tick(t));
  }
  frame(dt) {
    const { c, w, h, t, R } = this; if (!w) return;
    const cx = w / 2, cy = h / 2; c.clearRect(0, 0, w, h);
    // rings with hop numbers
    c.lineWidth = 1.25;
    for (let i = 1; i <= 4; i++) {
      c.strokeStyle = t.line; c.beginPath(); c.arc(cx, cy, this.ring(i), 0, TAU); c.stroke();
      // a slow bright arc on each ring gives the sense of rotation
      const s = this.clock * (0.32 / i) + i * 1.7; c.strokeStyle = t.ink; c.globalAlpha = 0.5; c.beginPath(); c.arc(cx, cy, this.ring(i), s, s + 0.5 / i + 0.12); c.stroke(); c.globalAlpha = 1;
    }
    // the border: everything beyond it is untrusted
    c.save(); c.setLineDash([2, 9]); c.lineCap = "round"; c.lineWidth = 2.5; c.strokeStyle = t.bad; c.globalAlpha = 0.75; c.lineDashOffset = -this.clock * 6; c.beginPath(); c.arc(cx, cy, R * 1.09, 0, TAU); c.stroke(); c.restore();

    const pos = {};
    this.nodes.forEach(n => {
      const speed = n.hops < 0 ? -0.05 : n.hops === 0 ? 0.22 : 0.16 / n.hops;
      n.home += speed * dt; let d = ((n.home - n.a + Math.PI) % TAU + TAU) % TAU - Math.PI; n.a += d * Math.min(1, dt * 3) + (still ? d : 0);
      const target = this.radius(n); n.r = n.r === null ? target : n.r + (target - n.r) * Math.min(1, dt * 2.6);
      n.flash = Math.max(0, n.flash - dt * 0.7);
      // an untrusted account keeps probing the border and is pushed back
      let r = n.r; if (n.hops < 0 && !still) { const p = (this.clock * 0.28 + n.k * 0.37) % 1; if (n.bot && p < 0.24) { const q = Math.sin((p / 0.24) * Math.PI); r -= (n.r - R * 1.13) * q; n.hit = p > 0.1 && p < 0.16 ? 1 : (n.hit ?? 0) * 0.93; } else n.hit = (n.hit ?? 0) * 0.95; }
      n.x = cx + Math.cos(n.a) * r; n.y = cy + Math.sin(n.a) * r; pos[n.id] = n;
      if (n.hit > 0.05) { c.strokeStyle = t.bad; c.globalAlpha = n.hit; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, R * 1.09, n.a - 0.2, n.a + 0.2); c.stroke(); c.globalAlpha = 1; }
    });
    // vouches: a curve from voucher to vouchee with a dot travelling along it
    this.edges.forEach(([a, b], i) => {
      const p = pos[a], q = pos[b], live = p.hops >= 0; const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, k = p.hops < 0 && q.hops < 0 ? 1.12 : 0.9;
      const ux = cx + (mx - cx) * k, uy = cy + (my - cy) * k;
      c.strokeStyle = live ? t.ok : t.bad; c.globalAlpha = live ? 0.75 : 0.4; c.lineWidth = live ? 1.8 : 1.2; c.beginPath(); c.moveTo(p.x, p.y); c.quadraticCurveTo(ux, uy, q.x, q.y); c.stroke();
      const s = still ? 0.6 : (this.clock * 0.35 + i * 0.29) % 1, m = 1 - s; c.globalAlpha = live ? 1 : 0.6; c.fillStyle = live ? t.ok : t.bad; c.beginPath(); c.arc(m * m * p.x + 2 * m * s * ux + s * s * q.x, m * m * p.y + 2 * m * s * uy + s * s * q.y, 2.6, 0, TAU); c.fill(); c.globalAlpha = 1;
    });
    const size = Math.max(7, Math.min(13, R / 19)); let hot = null;
    this.nodes.forEach(n => {
      if (this.mouse && Math.hypot(this.mouse[0] - n.x, this.mouse[1] - n.y) < size * 2) hot = n;
      if (n.flash > 0) { c.strokeStyle = n.hops < 0 ? t.bad : t.ok; c.globalAlpha = n.flash; c.lineWidth = 2.5; c.beginPath(); c.arc(n.x, n.y, size + (1 - n.flash) * 34, 0, TAU); c.stroke(); c.globalAlpha = 1; }
      if (n.hops === 0) this.star(n.x, n.y, size * 1.75, t.seed);
      else if (n.hops > 0) { c.fillStyle = t.paper; c.beginPath(); c.arc(n.x, n.y, size + 3, 0, TAU); c.fill(); c.fillStyle = t.ok; c.beginPath(); c.arc(n.x, n.y, size, 0, TAU); c.fill(); }
      else if (!n.bot) { c.fillStyle = t.paper; c.strokeStyle = t.ink; c.lineWidth = 2.5; c.beginPath(); c.arc(n.x, n.y, size, 0, TAU); c.fill(); c.stroke(); }
      else this.shard(n.x, n.y, size * 1.15, this.clock * 0.7 + n.k, t.bad);
      if (this.labels) { c.font = `500 ${Math.max(12, Math.min(15, R / 17))}px "Space Grotesk", sans-serif`; c.fillStyle = t.ink; const out = n.hops <= 0 ? (n.hops ? 1 : -1) : 1; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 4; c.strokeStyle = t.paper; c.lineJoin = "round"; const ly = n.y + (n.hops === 0 && Math.sin(n.a) < 0 ? -1 : 1) * (size + 14) * Math.abs(out); const half = c.measureText(n.label).width / 2 + 5, lx = Math.max(half, Math.min(w - half, n.x)), y = Math.min(h - 10, ly); c.strokeText(n.label, lx, y); c.fillText(n.label, lx, y); }
    });
    this.canvas.title = hot ? `${hot.label}: ${hot.hops < 0 ? "not trusted" : hot.hops === 0 ? "seed" : `trusted, ${hot.hops} hop${hot.hops > 1 ? "s" : ""}`}` : "";
    // payments
    this.fx = this.fx.filter(f => (f.t += dt * 0.75) < 1.35);
    this.fx.forEach(f => {
      const p = pos[f.from], q = pos[f.to]; if (!p || !q) return;
      const s = Math.min(f.t, 1), turn = 0.72; let u = s; if (!f.ok) u = s < turn ? s : turn - (s - turn) * 1.5;
      const x = p.x + (q.x - p.x) * u, y = p.y + (q.y - p.y) * u - Math.sin(Math.min(u, 1) * Math.PI) * 26;
      c.globalAlpha = f.t > 1 ? Math.max(0, 1 - (f.t - 1) * 3) : 1; c.fillStyle = "#FFDA1F"; c.strokeStyle = f.ok || s < turn ? t.ink : t.bad; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill(); c.stroke();
      this.star(x, y, 7, "#15123F"); c.globalAlpha = 1;
    });
  }
  star(x, y, r, fill) { const c = this.c, k = r * 0.16; c.fillStyle = fill; c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x + k, y - k, x + r, y); c.quadraticCurveTo(x + k, y + k, x, y + r); c.quadraticCurveTo(x - k, y + k, x - r, y); c.quadraticCurveTo(x - k, y - k, x, y - r); c.fill(); }
  shard(x, y, r, a, fill) { const c = this.c; c.fillStyle = fill; c.beginPath(); [[1, 0], [0.55, 0.8], [-0.5, 0.95], [-1, 0.1], [-0.4, -0.9], [0.6, -0.75]].forEach(([p, q], i) => { const X = x + r * (p * Math.cos(a) - q * Math.sin(a)), Y = y + r * (p * Math.sin(a) + q * Math.cos(a)); i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.fill(); }
}
