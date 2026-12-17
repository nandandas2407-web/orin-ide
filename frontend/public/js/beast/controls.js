/* ================================================================
   CONTROLS OVERLAY — on-screen joystick / d-pad / buttons (touch + mouse + keyboard)
   Used by the editor (draggable preview) and by the running game.
   ================================================================ */
const DEFAULT_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export class ControlsOverlay {
  constructor(container, input, { editable = false, onChange = null, onSelect = null, keyboard = true } = {}) {
    this.container = container; this.input = input; this.editable = editable; this.onChange = onChange; this.onSelect = onSelect;
    this.defs = []; this.selected = null; this.scale = 1; this.root = document.createElement('div');
    this.root.className = 'bc-root' + (editable ? ' bc-edit' : '');
    if (!editable) container.querySelectorAll(':scope > .bc-root').forEach(n => n.remove());
    container.appendChild(this.root);
    this._keys = new Set(); this._binds = new Map();
    if (keyboard && !editable) {
      this._kd = (e) => this._key(e, true); this._ku = (e) => this._key(e, false);
      window.addEventListener('keydown', this._kd); window.addEventListener('keyup', this._ku);
      this._blur = () => { this._keys.clear(); input.reset(); }; window.addEventListener('blur', this._blur);
      // drag / swipe on empty screen = turn the camera (touch + mouse)
      container.style.touchAction = 'none';
      let look = null;
      this._md = (e) => { if (look || e.target.closest('.bc-ctl, button')) return; look = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (e.pointerType === 'mouse' && e.button === 0) input.press('shoot'); };
      this._mm = (e) => { if (!look || e.pointerId !== look.id) return; input.drag.x += e.clientX - look.x; input.drag.y += e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; };
      this._mu = (e) => { if (look && e.pointerId === look.id) { look = null; input.release('shoot'); } };
      container.addEventListener('pointerdown', this._md); window.addEventListener('pointermove', this._mm); window.addEventListener('pointerup', this._mu); window.addEventListener('pointercancel', this._mu);
    }
  }

  setControls(defs, selectedId) { this.defs = defs || []; this.selected = selectedId || null; this.render(); }

  _key(e, down) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const c = e.code;
    if (DEFAULT_KEYS[c]) { down ? this._keys.add(c) : this._keys.delete(c); this._axis(); e.preventDefault(); return; }
    const names = this._binds.get(c);
    if (names) { for (const n of names) down ? this.input.press(n) : this.input.release(n); e.preventDefault(); return; }
    // sensible defaults when the user has not defined these buttons
    const fallback = { Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyE: 'action', KeyF: 'action', KeyJ: 'shoot' }[c];
    if (fallback) { down ? this.input.press(fallback) : this.input.release(fallback); e.preventDefault(); }
  }
  _axis() { let x = 0, y = 0; for (const k of this._keys) { x += DEFAULT_KEYS[k][0]; y += DEFAULT_KEYS[k][1]; } this.input.setKeyAxis(Math.sign(x), Math.sign(y)); }

  render() {
    this.root.innerHTML = ''; this._binds.clear();
    for (const d of this.defs) {
      const el = document.createElement('div');
      el.className = `bc-ctl bc-${d.type}` + (this.selected === d.id ? ' sel' : '');
      el.dataset.id = d.id;
      const sz = Math.round(d.size * this.scale);
      const m = Math.round(sz / 2 + 8);
      el.style.cssText = `left:clamp(${m}px,${d.x}%,calc(100% - ${m}px));top:clamp(${m}px,${d.y}%,calc(100% - ${m}px));width:${sz}px;height:${sz}px;--c:${d.color};opacity:${d.opacity}`;
      if (d.type === 'joystick') el.innerHTML = '<div class="bc-base"></div><div class="bc-knob"></div>';
      else if (d.type === 'dpad') el.innerHTML = '<i class="u"></i><i class="d"></i><i class="l"></i><i class="r"></i><b></b>';
      else el.innerHTML = `<span>${(d.label || '').replace(/</g, '&lt;')}</span>`;
      this.root.appendChild(el);
      if (this.editable) this._bindEdit(el, d);
      else if (d.type === 'joystick') this._bindJoystick(el, d);
      else if (d.type === 'dpad') this._bindDpad(el, d);
      else this._bindButton(el, d);
      if (d.key && d.type === 'button') { if (!this._binds.has(d.key)) this._binds.set(d.key, []); this._binds.get(d.key).push(d.action); }
    }
  }

  _bindJoystick(el, d) {
    const knob = el.querySelector('.bc-knob'); let pid = null;
    const set = (e) => {
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2 * 0.9;
      let dx = e.clientX - cx, dy = e.clientY - cy; const m = Math.hypot(dx, dy); if (m > R) { dx = dx / m * R; dy = dy / m * R; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      let x = dx / R, y = -dy / R; if (Math.hypot(x, y) < 0.12) { x = 0; y = 0; }     // dead zone
      d.action === 'look' ? this.input.setLook(x, y) : this.input.setJoystick(x, y);
    };
    el.addEventListener('pointerdown', e => { if (pid !== null) return; pid = e.pointerId; el.setPointerCapture(pid); el.classList.add('on'); set(e); e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (e.pointerId === pid) set(e); });
    const end = (e) => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('on'); knob.style.transform = 'translate(-50%,-50%)'; d.action === 'look' ? this.input.setLook(0, 0) : this.input.setJoystick(0, 0); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  }

  _bindDpad(el, d) {
    let pid = null;
    const set = (e) => {
      const r = el.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const m = Math.hypot(dx, dy); if (m < r.width * 0.12) return this.input.setJoystick(0, 0);
      const horiz = Math.abs(dx) > Math.abs(dy); this.input.setJoystick(horiz ? Math.sign(dx) : 0, horiz ? 0 : -Math.sign(dy));
    };
    el.addEventListener('pointerdown', e => { pid = e.pointerId; el.setPointerCapture(pid); el.classList.add('on'); set(e); e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (e.pointerId === pid) set(e); });
    const end = (e) => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('on'); this.input.setJoystick(0, 0); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  _bindButton(el, d) {
    let pid = null;
    el.addEventListener('pointerdown', e => { pid = e.pointerId; el.setPointerCapture(pid); el.classList.add('on'); this.input.press(d.action); if (navigator.vibrate) navigator.vibrate(8); e.preventDefault(); });
    const end = (e) => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('on'); this.input.release(d.action); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  _bindEdit(el, d) {
    let drag = null;
    el.addEventListener('pointerdown', e => {
      const r = this.container.getBoundingClientRect(); this.selected = d.id; this.onSelect && this.onSelect(d.id);
      this.root.querySelectorAll('.bc-ctl.sel').forEach(n => n.classList.remove('sel')); el.classList.add('sel');
      drag = { id: e.pointerId, ox: e.clientX - (r.left + d.x / 100 * r.width), oy: e.clientY - (r.top + d.y / 100 * r.height), moved: false };
      el.setPointerCapture(e.pointerId); e.preventDefault();
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const r = this.container.getBoundingClientRect();
      d.x = Math.round(Math.max(3, Math.min(97, (e.clientX - drag.ox - r.left) / r.width * 100)) * 10) / 10;
      d.y = Math.round(Math.max(3, Math.min(97, (e.clientY - drag.oy - r.top) / r.height * 100)) * 10) / 10;
      el.style.left = d.x + '%'; el.style.top = d.y + '%'; drag.moved = true;
    });
    const end = () => { if (drag && drag.moved && this.onChange) this.onChange(d); drag = null; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  destroy() {
    if (this._kd) { window.removeEventListener('keydown', this._kd); window.removeEventListener('keyup', this._ku); window.removeEventListener('blur', this._blur); }
    if (this._md) { this.container.removeEventListener('pointerdown', this._md); window.removeEventListener('pointermove', this._mm); window.removeEventListener('pointerup', this._mu); window.removeEventListener('pointercancel', this._mu); }
    this.root.remove(); this.input.reset();
  }
}
