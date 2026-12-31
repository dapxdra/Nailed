import type { PlatformService, ShareResult } from './PlatformService.ts';

const SAVE_KEY = 'nailed.save';

async function share(text: string): Promise<ShareResult> {
  const url = window.location.origin;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text, url });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function createWebPlatform(): PlatformService {
  const canVibrate =
    typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;
  const root = document.documentElement;
  return {
    // Some private windows do not allow any storage. The game works the same without it.
    loadSave() {
      try {
        return localStorage.getItem(SAVE_KEY) ?? undefined;
      } catch {
        return undefined;
      }
    },
    storeSave(data) {
      try {
        localStorage.setItem(SAVE_KEY, data);
      } catch {
        // Nothing else can be done.
      }
    },
    canVibrate,
    vibrate(pattern) {
      if (canVibrate) navigator.vibrate([...pattern]);
    },
    share,
    watchLifecycle({ onInactive, onActive }) {
      const listeners = new AbortController();
      const { signal } = listeners;
      window.addEventListener('blur', onInactive, { signal });
      window.addEventListener('focus', onActive, { signal });
      document.addEventListener(
        'visibilitychange',
        () => (document.hidden ? onInactive() : onActive()),
        { signal },
      );
      return () => listeners.abort();
    },
    // On phones the installed app is already full screen.
    ...(document.fullscreenEnabled &&
      matchMedia('(pointer: fine)').matches && {
        fullscreen: {
          isActive: () => document.fullscreenElement !== null,
          async toggle() {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await root.requestFullscreen();
            } catch {
              // The browser may refuse it.
            }
          },
        },
      }),
  };
}
