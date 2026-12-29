/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Whether a document of a space has edits its room has not confirmed yet.
 *
 * The page says so at each transition (`syncState`, from the room's
 * `pending`): true at the first edit of a burst, false once the room
 * confirmed it holds every edit made so far. The tab shows unsaved in
 * between, and a save waits for the room. No `vscode` here: the extension's
 * documents hold one.
 *
 * @module services/collaboration/roomSyncState
 */

/** The message a document page sends at each transition of its room's `pending`. */
export interface SyncStateMessage {
  type: "syncState";
  body: { pending: boolean };
}

/** How long a save waits for the room before it says the room is out of reach. */
export const SYNC_SAVE_WAIT_MS = 10_000;

/**
 * Reads a page's `syncState` message.
 *
 * @param message - What the page sent.
 *
 * @returns Whether its room has edits not confirmed, or undefined for another message.
 */
export function syncPendingOf(message: unknown): boolean | undefined {
  const candidate = message as Partial<SyncStateMessage> | null;
  if (
    candidate?.type !== "syncState" ||
    typeof candidate.body?.pending !== "boolean"
  ) {
    return undefined;
  }
  return candidate.body.pending;
}

/** What `whenSynced` needs of a cancellation token. */
export interface SyncCancellation {
  /** Whether the caller already gave up waiting. */
  readonly isCancellationRequested: boolean;
  /** Calls `listener` once the caller gives up; returns how to stop listening. */
  onCancellationRequested?(listener: () => void): {
    /** Stops listening for the cancellation. */
    dispose(): void;
  };
}

/**
 * A document's sync state with its room: pending or not, who waits for it,
 * and the document's unsaved mark that follows it.
 *
 * VS Code marks a custom document unsaved at an edit event and clears the
 * mark only by saving or reverting it: the mark is set with `markDirty`
 * (the edit event local edits fire) and cleared with `save` (VS Code's save
 * of the document, which comes back to `whenSaved` and writes nothing).
 */
export class RoomSyncState {
  private _pending = false;
  /** VS Code's save that only clears the mark is running. */
  private confirming = false;
  private readonly waiters = new Set<{
    resolve: () => void;
    reject: (error: Error) => void;
  }>();

  /** Whether edits wait for the room's confirmation. */
  get pending(): boolean {
    return this._pending;
  }

  /**
   * Takes what the page said.
   *
   * @param pending - Whether the room has edits not confirmed.
   *
   * @returns Whether it changed.
   */
  set(pending: boolean): boolean {
    if (pending === this._pending) {
      return false;
    }
    this._pending = pending;
    if (!pending) {
      const waiters = Array.from(this.waiters);
      this.waiters.clear();
      for (const waiter of waiters) {
        waiter.resolve();
      }
    }
    return true;
  }

  /**
   * Takes what the page said and moves the unsaved mark with it: set at the
   * first edit, cleared once the room confirmed them all. An edit made
   * while the mark was being cleared sets it again.
   *
   * @param pending - Whether the room has edits not confirmed.
   * @param mark - Sets the unsaved mark, and asks VS Code to save the document.
   * @param mark.markDirty - Fires the document's edit event.
   * @param mark.save - VS Code's save of the document (`vscode.workspace.save`).
   *
   * @returns `dirty` or `clean` when the state changed, `none` otherwise.
   */
  async changed(
    pending: boolean,
    mark: { markDirty(): void; save(): Thenable<unknown> },
  ): Promise<"dirty" | "clean" | "none"> {
    if (!this.set(pending)) {
      return "none";
    }
    if (pending) {
      mark.markDirty();
      return "dirty";
    }
    this.confirming = true;
    try {
      await mark.save();
    } finally {
      this.confirming = false;
    }
    if (this._pending) {
      mark.markDirty();
    }
    return "clean";
  }

  /**
   * What a save of the document waits for: the room's confirmation of every
   * edit, nothing when the save only clears the mark.
   *
   * @param name - The document's name, for the error.
   * @param timeoutMs - How long to wait.
   * @param cancellation - Stops waiting, quietly, when requested.
   *
   * @returns When the document is saved.
   */
  whenSaved(
    name: string,
    timeoutMs: number,
    cancellation?: SyncCancellation,
  ): Promise<void> {
    return this.confirming
      ? Promise.resolve()
      : this.whenSynced(name, timeoutMs, cancellation);
  }

  /**
   * Resolves once the room confirmed every edit: at once when none waits.
   *
   * @param name - The document's name, for the error.
   * @param timeoutMs - How long to wait.
   * @param cancellation - Stops waiting, quietly, when requested.
   *
   * @returns When the room holds every edit, or cancelled.
   */
  whenSynced(
    name: string,
    timeoutMs: number,
    cancellation?: SyncCancellation,
  ): Promise<void> {
    if (!this._pending || cancellation?.isCancellationRequested) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      let cancelListener: { dispose(): void } | undefined;
      const waiter = {
        resolve: () => {
          clearTimeout(timer);
          cancelListener?.dispose();
          resolve();
        },
        reject: (error: Error) => {
          clearTimeout(timer);
          cancelListener?.dispose();
          reject(error);
        },
      };
      const timer = setTimeout(() => {
        this.waiters.delete(waiter);
        waiter.reject(
          new Error(
            `${name} is not saved: its room has not confirmed your last edits in ${Math.round(
              timeoutMs / 1000,
            )} s. They stay here and are sent when the room can be reached again.`,
          ),
        );
      }, timeoutMs);
      this.waiters.add(waiter);
      cancelListener = cancellation?.onCancellationRequested?.(() => {
        this.waiters.delete(waiter);
        waiter.resolve();
      });
    });
  }

  /** The document closed: whoever waits is told. */
  dispose(): void {
    const waiters = Array.from(this.waiters);
    this.waiters.clear();
    for (const waiter of waiters) {
      waiter.reject(new Error("The document closed before its room synced."));
    }
  }
}
