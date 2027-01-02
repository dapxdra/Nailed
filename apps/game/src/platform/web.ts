import { chooseLanguage } from '../config/texts.ts';
import { askGoogle } from '../ui/askGoogle.ts';
import type { PlatformService, ShareResult } from './PlatformService.ts';

const SAVE_KEY = 'nailed.save';
const GUEST_KEY = 'nailed.guest';
const PENDING_KEY = 'nailed.pending';
/** Links to a challenge are `/?challenge=code`. */
const CHALLENGE_PARAMETER = 'challenge';

// Some private windows do not allow any storage. The game works the same without it.
function load(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

function store(key: string, data: string | undefined): void {
  try {
    if (data === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, data);
  } catch {
    // Nothing else can be done.
  }
}

async function share(text: string, challengeCode?: string): Promise<ShareResult> {
  const link = new URL(window.location.origin);
  if (challengeCode !== undefined) link.searchParams.set(CHALLENGE_PARAMETER, challengeCode);
  const url = link.href;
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
    id: 'web',
    preferences: {
      language: chooseLanguage(navigator.languages),
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      highContrast: matchMedia('(prefers-contrast: more)').matches,
    },
    loadSave: () => load(SAVE_KEY),
    storeSave: (data) => store(SAVE_KEY, data),
    loadGuestToken: async () => load(GUEST_KEY),
    storeGuestToken: async (token) => store(GUEST_KEY, token),
    loadPendingRuns: () => load(PENDING_KEY),
    storePendingRuns: (data) => store(PENDING_KEY, data),
    canVibrate,
    vibrate(pattern) {
      if (canVibrate) navigator.vibrate([...pattern]);
    },
    share,
    getChallengeCode: () =>
      new URLSearchParams(window.location.search).get(CHALLENGE_PARAMETER) ?? undefined,
    forgetChallengeCode() {
      const url = new URL(window.location.href);
      if (!url.searchParams.has(CHALLENGE_PARAMETER)) return;
      url.searchParams.delete(CHALLENGE_PARAMETER);
      window.history.replaceState(null, '', url);
    },
    // Google does not accept the address of a computer in the local network either.
    ...(window.isSecureContext && { askGoogle }),
    watchLifecycle({ onInactive, onActive, onConnected }) {
      const listeners = new AbortController();
      const { signal } = listeners;
      window.addEventListener('blur', onInactive, { signal });
      window.addEventListener('focus', onActive, { signal });
      window.addEventListener('online', onConnected, { signal });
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
