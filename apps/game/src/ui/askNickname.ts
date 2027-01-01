import { NICKNAME_MAX, NICKNAME_MIN } from '@nailed/contracts';
import { TEXTS } from '../config/texts.ts';
import { COLORS, cssColor, FONT } from '../view/colors.ts';

/** Made when it opens, because the colors may have changed. */
const createStyle = () => `
.nickname { box-sizing: border-box; width: min(420px, calc(100vw - 32px)); padding: 24px;
  border: 4px solid ${cssColor(COLORS.outline)}; border-radius: 24px; color: #fff;
  background: ${cssColor(COLORS.navy)}; font: 500 18px ${FONT}; text-align: center; }
.nickname::backdrop { background: rgb(20 32 63 / 0.6); }
.nickname label { display: block; font-size: 26px; font-weight: 800; }
.nickname input { box-sizing: border-box; width: 100%; margin: 16px 0 8px; padding: 12px;
  border: 0; border-radius: 14px; color: ${cssColor(COLORS.navy)}; background: #fff;
  font: 500 22px ${FONT}; text-align: center; }
.nickname p { min-height: 24px; margin: 0 0 16px; }
.nickname p.error { color: ${cssColor(COLORS.yellow)}; }
.nickname div { display: flex; gap: 12px; }
.nickname button { flex: 1; padding: 14px; border: 0; border-radius: 16px; cursor: pointer;
  color: ${cssColor(COLORS.navy)}; background: #fff; font: 800 18px ${FONT}; }
.nickname button[type=submit] { color: #fff; background: ${cssColor(COLORS.pink)}; }
.nickname :focus-visible { outline: 4px solid ${cssColor(COLORS.yellow)}; }
`;

let isOpen = false;

/**
 * The only part of the interface with HTML: phones need a real input to show their keyboard.
 * `save` returns what is wrong with the nickname, and the dialog closes when it returns nothing.
 */
export function askNickname(
  current: string,
  save: (nickname: string) => Promise<string | undefined>,
): void {
  if (isOpen) return;
  isOpen = true;
  const dialog = document.createElement('dialog');
  dialog.className = 'nickname';
  const element = <T extends HTMLElement>(node: T, properties: Partial<T>): T =>
    Object.assign(node, properties);

  const style = element(document.createElement('style'), { textContent: createStyle() });
  const form = element(document.createElement('form'), { noValidate: true });
  const label = element(document.createElement('label'), {
    textContent: TEXTS.yourNickname,
    htmlFor: 'nickname',
  });
  const input = element(document.createElement('input'), {
    id: 'nickname',
    value: current,
    minLength: NICKNAME_MIN,
    maxLength: NICKNAME_MAX,
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'done',
  });
  const message = element(document.createElement('p'), {
    textContent: TEXTS.nicknameRules,
    role: 'status',
  });
  const cancel = element(document.createElement('button'), {
    type: 'button',
    textContent: TEXTS.cancel,
  });
  const accept = element(document.createElement('button'), {
    type: 'submit',
    textContent: TEXTS.save,
  });
  const buttons = document.createElement('div');
  buttons.append(cancel, accept);
  form.append(label, input, message, buttons);
  dialog.append(style, form);

  cancel.addEventListener('click', () => dialog.close());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    accept.disabled = true;
    void save(input.value).then((error) => {
      accept.disabled = false;
      if (error === undefined) return dialog.close();
      message.textContent = error;
      message.className = 'error';
      input.focus();
    });
  });
  dialog.addEventListener('close', () => {
    isOpen = false;
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
  input.select();
}
