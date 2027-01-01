export interface ModelFeedDeps {
  /** Asks which build of the model is the newest. */
  readonly newest: () => Promise<string>;
  /** Loads that build and shows it. */
  readonly take: (build: string) => Promise<void>;
}

/** Brings in every new build of a model while the game runs. A build that can not be loaded is tried again at the next check. */
export interface ModelFeed {
  /** The build that was taken last. Empty before the first one. */
  readonly build: string;
  /** Why the newest build is not there. Empty when it is. */
  readonly problem: string;
  /** Call this now and then. It does nothing while the check before it is still busy, and it never fails. */
  check(): Promise<void>;
}
