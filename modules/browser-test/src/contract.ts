export interface PageOptions {
  /** Absolute path of the module. The page imports its code from /src/index.ts. */
  readonly folder: string;
  /** JavaScript that draws something and calls `report(value)` once. It may use the element `canvas`. */
  readonly script: string;
}

/** Runs a script in an invisible Chrome, for tests of what ends up on the screen. Returns what it reported, and fails on any error in the page. */
export type ReportOf = (options: PageOptions) => Promise<unknown>;
