// MUSICTOOL tactile feedback: native haptics first, browser vibration as a best-effort fallback.
const STORAGE_KEY = 'musictool.haptics';
const STEP_FALLBACK = 1;
let enabled = localStorage.getItem(STORAGE_KEY) !== 'off';
let lastTickAt = 0;
let lastValues = new WeakMap();

function nativeImpact(style = 'light') {
  const cap = window.Capacitor?.Plugins?.Haptics;
  if (!cap) return false;
  try {
    const impactStyle = style === 'medium' ? 'MEDIUM' : style === 'heavy' ? 'HEAVY' : 'LIGHT';
    cap.impact({ style: impactStyle });
    return true;
  } catch { return false; }
}

function pulse(style = 'light') {
  if (!enabled) return;
  if (nativeImpact(style)) return;
  // Vibration API is not implemented by iOS Safari; keep this as a fallback for supported browsers.
  if (typeof navigator.vibrate === 'function') {
    const duration = style === 'medium' ? 12 : style === 'heavy' ? 18 : 7;
    navigator.vibrate(duration);
  }
}

function tick(value, step = STEP_FALLBACK, source) {
  if (!enabled || !Number.isFinite(value)) return;
  const now = performance.now();
  if (now - lastTickAt < 28) return;
  const quantized = Math.round(value / Math.max(step, 0.000001));
  if (source && lastValues.get(source) === quantized) return;
  if (source) lastValues.set(source, quantized);
  lastTickAt = now;
  pulse('light');
}

function attach() {
  // Native range controls: one tactile detent per meaningful value step.
  document.addEventListener('input', (event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement) || el.type !== 'range') return;
    const min = Number(el.min || 0), max = Number(el.max || 100);
    const step = el.step === 'any' ? (max - min) / 100 : Number(el.step || 1);
    tick(Number(el.value) - min, step, el);
  }, { passive: true });

  // Rotary controls can expose data-haptic-step and data-value for exact detents.
  document.addEventListener('pointermove', (event) => {
    const knob = event.target.closest?.('[data-knob], .knob, [role="slider"]');
    if (!knob || !(event.buttons & 1)) return;
    const raw = knob.dataset.value ?? knob.getAttribute('aria-valuenow');
    const value = Number(raw);
    const step = Number(knob.dataset.hapticStep || 1);
    if (Number.isFinite(value)) tick(value, step, knob);
  }, { passive: true });

  document.addEventListener('click', (event) => {
    const control = event.target.closest?.('[data-haptic], .track-toggle, .compact-toggle');
    if (!control) return;
    const kind = control.dataset.haptic || 'light';
    pulse(kind === 'confirm' ? 'medium' : kind);
  }, { passive: true });
}

export function initHaptics() {
  attach();
  window.MusicToolHaptics = {
    pulse,
    tick,
    setEnabled(value) {
      enabled = Boolean(value);
      localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
      if (enabled) pulse('medium');
    },
    isEnabled: () => enabled
  };
  document.documentElement.dataset.haptics = enabled ? 'on' : 'off';
}

document.addEventListener('DOMContentLoaded', initHaptics, { once: true });
