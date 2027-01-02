import { GOOGLE_CLIENT_ID } from '@nailed/contracts';
import { TEXTS } from '../config/texts.ts';
import { createDialogStyle } from './dialogStyle.ts';

const SCRIPT = 'https://accounts.google.com/gsi/client';
const BUTTON_WIDTH = 300;

/** What this file uses of the library of Google. */
interface GoogleId {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (answer: { credential?: string }) => void;
  }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

let loading: Promise<GoogleId> | undefined;

/** Only when the player asks for it, so Google does not know about anybody else. */
function loadGoogle(): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const fail = () => {
      loading = undefined;
      script.remove();
      reject(new Error('The library of Google did not load'));
    };
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.addEventListener('error', fail);
    script.addEventListener('load', () => {
      const { google } = window as { google?: { accounts?: { id?: GoogleId } } };
      const id = google?.accounts?.id;
      if (id) resolve(id);
      else fail();
    });
    document.head.append(script);
  });
  return loading;
}

/** Google only accepts its own button, so it goes in a dialog over the game. */
export function askGoogle(nonce: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    const style = document.createElement('style');
    style.textContent = `${createDialogStyle()}
.dialog h2 { margin-bottom: 14px; }
.dialog .google { justify-content: center; min-height: 44px; margin: 16px 0; color-scheme: light; }`;
    const title = document.createElement('h2');
    title.textContent = TEXTS.saveWithGoogle;
    const message = document.createElement('p');
    message.textContent = TEXTS.googleExplanation;
    const button = document.createElement('div');
    button.className = 'google';
    const buttons = document.createElement('div');
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = TEXTS.cancel;
    buttons.append(cancel);
    dialog.append(style, title, message, button, buttons);

    let credential: string | undefined;
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(credential);
    });
    document.body.append(dialog);
    dialog.showModal();

    loadGoogle().then(
      (google) => {
        google.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce,
          callback: (answer) => {
            credential = answer.credential;
            dialog.close();
          },
        });
        google.renderButton(button, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: BUTTON_WIDTH,
          locale: document.documentElement.lang,
        });
      },
      () => {
        message.textContent = TEXTS.noConnection;
        message.className = 'error';
      },
    );
  });
}
