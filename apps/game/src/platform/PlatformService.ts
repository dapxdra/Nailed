import type { Platform } from '@nailed/contracts';
import type { OnlineStorage } from '../online/Online.ts';
import type { Preferences } from '../save/SaveData.ts';

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface LifecycleHandlers {
  /** The game is no longer in front: lost focus, hidden page or an overlay over it. */
  onInactive(): void;
  onActive(): void;
  /** The connection to the internet is back. */
  onConnected(): void;
}

/**
 * What changes between the web, Steam and the phones. The game never uses those systems directly.
 * Achievements join it with Steam.
 */
export interface PlatformService extends OnlineStorage {
  /** To filter the leaderboards. */
  readonly id: Platform;

  /** For the first time that the game opens. Later, the settings decide. */
  readonly preferences: Preferences;

  loadSave(): string | undefined;
  storeSave(data: string): void;

  readonly canVibrate: boolean;
  /** Durations in milliseconds: vibration, pause, vibration... */
  vibrate(pattern: readonly number[]): void;

  /** With a link to the game, or to a challenge. */
  share(text: string, challengeCode?: string): Promise<ShareResult>;

  /** The code of the challenge whose link opened the game. */
  getChallengeCode(): string | undefined;
  /** The player left the challenge: opening the game again does not go back to it. */
  forgetChallengeCode(): void;

  /**
   * Asks the player for their account of Google, and gives its credential, or undefined if they
   * change their mind. It does not exist where they cannot sign in with Google.
   */
  askGoogle?(nonce: string): Promise<string | undefined>;

  /** Returns a function that stops listening. */
  watchLifecycle(handlers: LifecycleHandlers): () => void;

  /** Undefined where the game cannot change it. */
  readonly fullscreen?: { isActive(): boolean; toggle(): Promise<void> };
  /** Undefined where the game cannot close itself, such as in a browser. */
  exit?(): void;
}
