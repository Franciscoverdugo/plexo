/* Foto de zoom: el microscopio en vivo o una foto ya tomada. Un microscopio USB, o uno HDMI con capturadora, el navegador lo ve como una cámara. */
(function () {
  'use strict';
  const { h, clear, icon, btn, select, dialog, toast } = UI, KEY = 'placalab-microscopio', PARECE = /micros|usb|uvc|hdmi|capture|cam ?link|digital/i;
  const lee = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }, guarda = x => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(lee(), x))); } catch (e) { /* sin memoria local */ } };
  UI.hayCamara = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  /* Imagen en vivo; devuelve la captura como dataURL, o null */
  UI.microscopio = async function () {
    const video = h('video', { autoplay: true, muted: true, playsinline: true }), cv = h('canvas', { role: 'img', 'aria-label': 'Imagen en vivo' }), aviso = h('p', { class: 'hint', role: 'status' }, 'Abriendo la cámara…'), cual = h('div'), g = cv.getContext('2d'); video.muted = true;
    let flujo = null, viva = true, turno = 0, id = lee().id || '', giro = lee().giro || 0, foto = null;
    const para = () => { if (flujo) flujo.getTracks().forEach(t => t.stop()); flujo = null; }, tam = () => giro % 2 ? [video.videoHeight, video.videoWidth] : [video.videoWidth, video.videoHeight];
    const pinta = (c, k, W, H) => { c.save(); c.translate(W / 2, H / 2); c.rotate(giro * Math.PI / 2); c.drawImage(video, -video.videoWidth * k / 2, -video.videoHeight * k / 2, video.videoWidth * k, video.videoHeight * k); c.restore(); };
    const cuadro = () => { if (!viva) return; if (video.videoWidth) { const [W, H] = tam(), k = Math.min(1, 1280 / Math.max(W, H)), w = Math.round(W * k), hh = Math.round(H * k); if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; } pinta(g, k, w, hh); } requestAnimationFrame(cuadro); };
    async function abre(quiero) {
      const yo = ++turno, grande = { width: { ideal: 3840 }, height: { ideal: 2160 } }, pide = v => navigator.mediaDevices.getUserMedia({ audio: false, video: Object.assign(v, grande) }); para(); let f;
      try { try { f = await pide(quiero ? { deviceId: { exact: quiero } } : { facingMode: { ideal: 'environment' } }); } catch (e) { if (!quiero || e.name === 'NotAllowedError') throw e; f = await pide({ facingMode: { ideal: 'environment' } }); } }
      catch (e) { if (viva && yo === turno) aviso.textContent = e.name === 'NotAllowedError' ? 'El navegador no tiene permiso para usar la cámara. Actívalo en el candado de la dirección y vuelve a abrir.' : e.name === 'NotReadableError' ? 'Otro programa está usando la cámara. Ciérralo y vuelve a abrir.' : 'No aparece ninguna cámara. Conecta el microscopio por USB.'; return; }
      if (!viva || yo !== turno) { f.getTracks().forEach(t => t.stop()); return; } flujo = f; video.srcObject = f; video.play().catch(() => {}); const s = f.getVideoTracks()[0].getSettings(); id = s.deviceId || quiero || ''; aviso.textContent = ''; await camaras(!quiero);
    }
    /* La primera vez se prefiere lo que parece microscopio o capturadora; después, la que se eligió */
    async function camaras(primera) {
      const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId); if (!viva) return;
      if (primera && !lee().id) { const m = l.find(d => PARECE.test(d.label) && !/facetime|integrated|integrada|front|back/i.test(d.label)); if (m && m.deviceId !== id) { await abre(m.deviceId); return; } }
      clear(cual); if (l.length > 1) { const s = select(l.map((d, i) => [d.deviceId, d.label || 'Cámara ' + (i + 1)]), id, { 'aria-label': 'Qué cámara usar' }); s.setAttribute('translate', 'no'); s.addEventListener('change', () => { guarda({ id: s.value }); abre(s.value); }); cual.append(s); }
    }
    const cambio = () => { if (flujo) camaras(false).catch(() => {}); else abre(lee().id || ''); }; navigator.mediaDevices.addEventListener('devicechange', cambio); cuadro(); abre(id);
    try {
      await dialog({ title: 'Microscopio o cámara', wide: true, body: h('div', { class: 'form micro' }, h('div', { class: 'micro-v' }, cv), aviso, h('div', { class: 'row row-tight' }, cual, btn('Girar', { small: true, icon: 'girar', on: () => { giro = (giro + 1) % 4; guarda({ giro }); } }))), actions: [{ label: 'Cancelar' }, { label: 'Capturar', kind: 'primary', before: () => { if (!flujo || !video.videoWidth) { toast('Todavía no hay imagen', 'bad'); return false; } const [W, H] = tam(), c = document.createElement('canvas'); c.width = W; c.height = H; pinta(c.getContext('2d'), 1, W, H); foto = c.toDataURL('image/jpeg', .92); return true; } }] });
    } finally { viva = false; para(); video.srcObject = null; navigator.mediaDevices.removeEventListener('devicechange', cambio); } return foto;
  };
  /* Los dos caminos, con los mismos botones en todos lados. listo(dataUrl) */
  UI.traeZoom = (listo, falla) => h('div', { class: 'row' }, UI.hayCamara() ? btn('Microscopio o cámara', { kind: 'primary', icon: 'camara', on: async () => { const f = await UI.microscopio(); if (f) listo(f); } }) : null, btn('Elegir una foto', { kind: UI.hayCamara() ? '' : 'primary', icon: 'file', on: async () => { const f = await UI.pickFile('image/png,image/jpeg,image/webp'); if (!f) return; try { const r = await UI.files.readBoardFile(f); if (!r.dataUrl) throw new Error('Elige una foto JPG, PNG o WebP.'); listo(r.dataUrl); } catch (e) { falla(e.message); } } }));
  /* El recuadro toma la proporción de la foto, con el mismo centro y la misma área: así lo que se señala cae en su lugar */
  UI.zonaDe = (z, url) => new Promise((ok, mal) => { const im = new Image(); im.onload = () => { const a = im.naturalWidth / im.naturalHeight, s = z.w * z.h; ok({ at: z.at.map(Math.round), w: Math.max(4, Math.round(Math.sqrt(s * a))), h: Math.max(4, Math.round(Math.sqrt(s / a))), n: [im.naturalWidth, im.naturalHeight] }); }; im.onerror = () => mal(new Error('La imagen está dañada o no se puede abrir.')); im.src = url; });
})();
