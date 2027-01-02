import { NICKNAME_MAX, NICKNAME_MIN } from '@nailed/contracts';
import { TEXTS } from '../config/texts.ts';
import { createDialogStyle } from './dialogStyle.ts';

let isOpen = false;

/**
 * Here the interface uses HTML: phones need a real input to show their keyboard.
 * `save` returns what is wrong with the nickname, and the dialog closes when it returns nothing.
 */
export function askNickname(
  current: string,
  save: (nickname: string) => Promise<string | undefined>,
): void {
  if (isOpen) return;
  isOpen = true;
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  const element = <T extends HTMLElement>(node: T, properties: Partial<T>): T =>
    Object.assign(node, properties);

  const style = element(document.createElement('style'), { textContent: createDialogStyle() });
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
