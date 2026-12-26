// QR codes: drawing one as SVG, and reading one with the camera. The picture never leaves the device.
import qrcode from "../vendor/qrcode-generator-2.0.4.mjs";

export function qr(text) {
  const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg class="qr" viewBox="-3 -3 ${n + 6} ${n + 6}" role="img" aria-label="QR code" shape-rendering="crispEdges"><rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path d="${d}" fill="#15123F"/></svg>`;
}
const reader = () => globalThis.jsQR ? Promise.resolve() : new Promise((ok, no) => document.head.append(Object.assign(document.createElement("script"), { src: "vendor/jsqr-1.4.0.js", onload: ok, onerror: no })));

/** Opens the camera until `found(text)` returns true or the person closes it. */
export async function scan(found) {
  const box = document.createElement("dialog"); box.className = "scan"; box.innerHTML = `<video playsinline muted></video><p>Point the camera at a QR code with a Stellar address.</p><button class="btn sun">Close</button>`;
  document.body.append(box); box.showModal(); const v = box.querySelector("video"), p = box.querySelector("p"); let stream, on = true;
  const stop = () => { on = false; stream?.getTracks().forEach(t => t.stop()); box.remove(); }; box.onclose = stop; box.querySelector("button").onclick = () => box.close();
  try { [stream] = await Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }), reader()]); if (!on) return stream.getTracks().forEach(t => t.stop()); v.srcObject = stream; await v.play(); } catch { p.textContent = "The camera isn’t available. Allow it in your browser’s settings, or paste the address instead."; return; }
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  (function look() {
    if (!on) return;
    if (v.videoWidth) { const k = Math.min(1, 640 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; g.drawImage(v, 0, 0, c.width, c.height); const r = globalThis.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (r?.data) { if (found(r.data)) return box.close(); p.textContent = "That code has no Stellar address in it."; } }
    setTimeout(look, 120);
  })();
}
