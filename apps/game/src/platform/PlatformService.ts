export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface LifecycleHandlers {
  /** The game is no longer in front: lost focus, hidden page or an overlay over it. */
  onInactive(): void;
  onActive(): void;
}

/**
 * What changes between the web, Steam and the phones. The game never uses those systems directly.
 * Identity joins it with the online phase, and achievements with Steam.
 */
export interface PlatformService {
  loadSave(): string | undefined;
  storeSave(data: string): void;

  readonly canVibrate: boolean;
  /** Durations in milliseconds: vibration, pause, vibration... */
  vibrate(pattern: readonly number[]): void;

  share(text: string): Promise<ShareResult>;

  /** Returns a function that stops listening. */
  watchLifecycle(handlers: LifecycleHandlers): () => void;

  /** Undefined where the game cannot change it. */
  readonly fullscreen?: { isActive(): boolean; toggle(): Promise<void> };
  /** Undefined where the game cannot close itself, such as in a browser. */
  exit?(): void;
}
