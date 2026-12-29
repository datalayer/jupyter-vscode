/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  RoomSyncState,
  syncPendingOf,
} from "../../services/collaboration/roomSyncState";

/** The unsaved mark VS Code keeps: set by an edit event, cleared by a save. */
function tab(state: RoomSyncState) {
  const record = { dirty: false, edits: 0, saves: 0 };
  let saving: Promise<void> = Promise.resolve();
  const mark = {
    markDirty: () => {
      record.edits++;
      record.dirty = true;
    },
    save: () => {
      record.saves++;
      // VS Code calls the document's save, then clears the mark.
      saving = state.whenSaved("notes.lexical", 1000).then(() => {
        record.dirty = false;
      });
      return saving;
    },
  };
  return { record, mark };
}

describe("a document of a space follows its room's pending edits", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads the page's syncState message, and nothing else", () => {
    expect(syncPendingOf({ type: "syncState", body: { pending: true } })).toBe(
      true,
    );
    expect(syncPendingOf({ type: "syncState", body: { pending: false } })).toBe(
      false,
    );
    expect(syncPendingOf({ type: "syncState" })).toBeUndefined();
    expect(syncPendingOf({ type: "contentChanged" })).toBeUndefined();
    expect(syncPendingOf(null)).toBeUndefined();
  });

  it("is unsaved from the first edit until the room confirmed them, once each way", async () => {
    const state = new RoomSyncState();
    const { record, mark } = tab(state);
    expect(await state.changed(true, mark)).toBe("dirty");
    expect(record).toEqual({ dirty: true, edits: 1, saves: 0 });
    // The page says transitions only, but a repeat changes nothing.
    expect(await state.changed(true, mark)).toBe("none");
    expect(record.edits).toBe(1);
    expect(await state.changed(false, mark)).toBe("clean");
    expect(record).toEqual({ dirty: false, edits: 1, saves: 1 });
    expect(await state.changed(false, mark)).toBe("none");
    expect(record.saves).toBe(1);
  });

  it("an edit made while the mark is cleared sets it again", async () => {
    const state = new RoomSyncState();
    const record = { dirty: false, edits: 0 };
    let finishSave: () => void = () => {};
    const mark = {
      markDirty: () => {
        record.edits++;
        record.dirty = true;
      },
      save: () =>
        new Promise<void>((resolve) => {
          finishSave = () => {
            record.dirty = false;
            resolve();
          };
        }),
    };
    await state.changed(true, mark);
    const cleared = state.changed(false, mark);
    // Typing again before VS Code's save came back.
    await state.changed(true, mark);
    finishSave();
    await cleared;
    expect(record.dirty).toBe(true);
    expect(state.pending).toBe(true);
  });

  it("a save the person asks for waits for the room, at once when nothing waits", async () => {
    const state = new RoomSyncState();
    await expect(
      state.whenSaved("notes.lexical", 1000),
    ).resolves.toBeUndefined();
    state.set(true);
    let saved = false;
    const save = state.whenSaved("notes.lexical", 1000).then(() => {
      saved = true;
    });
    await Promise.resolve();
    expect(saved).toBe(false);
    state.set(false);
    await save;
    expect(saved).toBe(true);
  });

  it("a save fails, saying why, when the room does not answer in time", async () => {
    vi.useFakeTimers();
    const state = new RoomSyncState();
    state.set(true);
    const save = state.whenSaved("notes.lexical", 10_000);
    const failed = expect(save).rejects.toThrow(
      "notes.lexical is not saved: its room has not confirmed your last edits in 10 s.",
    );
    await vi.advanceTimersByTimeAsync(10_000);
    await failed;
    // Still unsaved: the edits are kept.
    expect(state.pending).toBe(true);
  });

  it("a cancelled save stops waiting quietly; a closed document tells who waits", async () => {
    const state = new RoomSyncState();
    state.set(true);
    let cancel: () => void = () => {};
    const token = {
      isCancellationRequested: false,
      onCancellationRequested: (listener: () => void) => {
        cancel = listener;
        return { dispose: () => {} };
      },
    };
    const cancelled = state.whenSaved("notes.lexical", 1000, token);
    cancel();
    await expect(cancelled).resolves.toBeUndefined();
    const closing = state.whenSaved("notes.lexical", 1000);
    state.dispose();
    await expect(closing).rejects.toThrow("closed");
  });
});
