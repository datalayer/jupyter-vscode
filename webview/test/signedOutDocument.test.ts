/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/// <reference types="vitest/globals" />

/**
 * A document of a space when its person signs out, and back in.
 *
 * What the host tells the editor after the sign-in changed goes through
 * the editor's store as the page's message handler puts it there; what the
 * page then lets the person do is read from it. Signed out, the document
 * is read only and says why, and nothing typed is sent anywhere; signed in
 * again, it is in its room again, editable. A file is never touched by any
 * of it.
 */

vi.mock("@datalayer/docs", () => ({}));

import {
  roomChangedMessage,
  SIGNED_OUT_NOTICE,
  UNNAMED_ROOM_NOTICE,
} from "../../src/services/collaboration/documentRoomProtocol";
import { createLexicalStore, documentAccessOf } from "../stores/lexicalStore";

const ROOM = {
  enabled: true as const,
  documentId: "document-under-test",
  user: { id: "u-ada", name: "Ada" },
};

/** An editor of a space document, opened in its room. */
function openInItsRoom() {
  const store = createLexicalStore();
  store.getState().setCollaborationConfig(ROOM);
  return store;
}

/** The host's message, put in the store as the page's handler does. */
function tell(
  store: ReturnType<typeof createLexicalStore>,
  message: ReturnType<typeof roomChangedMessage>,
) {
  expect(message.type).toBe("collaboration-changed");
  store.getState().setCollaborationConfig(message.collaboration);
}

const accessOf = (store: ReturnType<typeof createLexicalStore>) =>
  documentAccessOf(
    store.getState().collaborationConfig,
    store.getState().isEditable,
  );

describe("a document of a space", () => {
  it("is edited in its room: editable, saved by the room", () => {
    expect(accessOf(openInItsRoom())).toEqual({
      editable: true,
      sendsEdits: false,
    });
  });

  it("is read only once its person signed out, and says why", () => {
    const store = openInItsRoom();
    tell(store, roomChangedMessage(undefined, false));
    expect(store.getState().collaborationConfig.enabled).toBe(false);
    expect(accessOf(store)).toEqual({
      editable: false,
      notice: SIGNED_OUT_NOTICE,
      sendsEdits: false,
    });
    expect(SIGNED_OUT_NOTICE).toBe(
      "Signed out: sign in to Datalayer to edit this document",
    );
  });

  it("is read only, and says so, when signed in but its room cannot be named", () => {
    const store = openInItsRoom();
    tell(store, roomChangedMessage(undefined, true));
    expect(accessOf(store)).toEqual({
      editable: false,
      notice: UNNAMED_ROOM_NOTICE,
      sendsEdits: false,
    });
  });

  it("is in its room again, editable, when somebody signs in", () => {
    const store = openInItsRoom();
    tell(store, roomChangedMessage(undefined, false));
    tell(store, roomChangedMessage(ROOM, true));
    expect(store.getState().collaborationConfig).toEqual(ROOM);
    expect(accessOf(store)).toEqual({ editable: true, sendsEdits: false });
  });

  it("stays read only when the host opened it read only", () => {
    const store = openInItsRoom();
    store.getState().setIsEditable(false);
    tell(store, roomChangedMessage(ROOM, true));
    expect(accessOf(store).editable).toBe(false);
  });
});

describe("a file", () => {
  it("is edited alone and saved by the host", () => {
    expect(accessOf(createLexicalStore())).toEqual({
      editable: true,
      sendsEdits: true,
    });
  });
});
