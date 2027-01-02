import { COLORS, cssColor, FONT } from '../view/colors.ts';

/** Made when it opens, because the colors may have changed. */
export function createDialogStyle(): string {
  return `
.dialog { box-sizing: border-box; width: min(420px, calc(100vw - 32px)); padding: 24px;
  border: 4px solid ${cssColor(COLORS.outline)}; border-radius: 24px; color: #fff;
  background: ${cssColor(COLORS.navy)}; font: 500 18px ${FONT}; text-align: center; }
.dialog::backdrop { background: rgb(20 32 63 / 0.6); }
.dialog label, .dialog h2 { display: block; margin: 0; font-size: 26px; font-weight: 800; }
.dialog input { box-sizing: border-box; width: 100%; margin: 16px 0 8px; padding: 12px;
  border: 0; border-radius: 14px; color: ${cssColor(COLORS.navy)}; background: #fff;
  font: 500 22px ${FONT}; text-align: center; }
.dialog p { min-height: 24px; margin: 0 0 16px; }
.dialog p.error { color: ${cssColor(COLORS.yellow)}; }
.dialog div { display: flex; gap: 12px; }
.dialog button { flex: 1; padding: 14px; border: 0; border-radius: 16px; cursor: pointer;
  color: ${cssColor(COLORS.navy)}; background: #fff; font: 800 18px ${FONT}; }
.dialog button[type=submit] { color: #fff; background: ${cssColor(COLORS.pink)}; }
.dialog :focus-visible { outline: 4px solid ${cssColor(COLORS.yellow)}; }
`;
}
