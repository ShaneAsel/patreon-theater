export const MODES = ['standard', 'theater', 'cinema'];
export const DEFAULTS = { mode: 'standard', width: 360 };
export function normalize(value = {}) {
  return {
    mode: MODES.includes(value?.mode) ? value.mode : DEFAULTS.mode,
    width: Number.isFinite(value?.width)
      ? Math.round(Math.max(280, Math.min(600, value.width)))
      : DEFAULTS.width,
  };
}
export function panelWidth(width, viewport) {
  return Math.min(normalize({ width }).width, Math.max(280, viewport * 0.45));
}
export function isPost(path) {
  return /\/posts\/[^/]+/.test(path);
}
