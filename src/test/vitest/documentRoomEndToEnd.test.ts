/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * A document of a space edited in VS Code, end to end over a real room
 * server: the webview's room (its socket through the extension host), the
 * extension host's relay (the door, the websocket), and a Lexical editor
 * bound to the room as the document editor binds it. What the web app
 * wrote is shown, what VS Code types reaches the web app, and a document
 * closed and opened again shows both.
 */

import { joinRoom, type Room } from "@datalayer/loro-sync";
import { bindEditor, createBinding } from "@datalayer/loro-sync/lexical";
import {
  type RelayServer,
  startRelayServer,
} from "@datalayer/loro-sync/server";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isParagraphNode,
  createEditor,
  type LexicalEditor,
} from "lexical";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";

import {
  type DocumentRoomHost,
  openDocumentRoom,
} from "../../../webview/services/documentRoom";
import {
  DocumentRoomRelay,
  type RelaySocket,
} from "../../services/collaboration/documentRoomRelay";

const DOCUMENT = "01DOCUMENTUID";
const ADA = { id: "u-ada", name: "Ada", color: "#123456" };
const GRACE = { id: "u-grace", name: "Grace", color: "#654321" };

let server: RelayServer;

/** The document the web app wrote: one paragraph. */
const SAVED = {
  root: {
    type: "root",
    version: 1,
    direction: null,
    format: "",
    indent: 0,
    children: [
      {
        type: "paragraph",
        version: 1,
        direction: null,
        format: "",
        indent: 0,
        textFormat: 0,
        textStyle: "",
        children: [
          {
            type: "text",
            version: 1,
            text: "Written in the web app",
            detail: 0,
            format: 0,
            mode: "normal",
            style: "",
          },
        ],
      },
    ],
  },
};

beforeEach(async () => {
  server = await startRelayServer({ port: 0, host: "127.0.0.1" });
});

afterEach(async () => {
  await server.close();
});

/** An editor bound to a room, as a document editor binds it. */
interface BoundEditor {
  editor: LexicalEditor;
  room: Room<"document">;
  initialized: Promise<void>;
  unbind: () => void;
}

/**
 * Binds a fresh editor to a room. The editor holds what Lexical commits
 * when it mounts (an empty paragraph) before the room said anything.
 *
 * @param room - The room.
 * @param seed - What an empty room is seeded with by this editor, if anything.
 *
 * @returns The editor, and when it holds the room's document.
 */
function bind(room: Room<"document">, seed?: string): BoundEditor {
  const editor = createEditor({
    namespace: "test",
    nodes: [],
    onError: (error) => {
      throw error;
    },
  });
  editor.update(() => $getRoot().append($createParagraphNode()), {
    discrete: true,
  });
  let initialized!: () => void;
  const ready = new Promise<void>((resolve) => {
    initialized = resolve;
  });
  const unbind = bindEditor(editor, room, createBinding(editor, room), {
    shouldBootstrap: seed !== undefined,
    initialEditorState: seed,
    syncCursorPositionsFn: () => undefined,
    onInitialization: (done) => done && initialized(),
  });
  return { editor, room, initialized: ready, unbind };
}

/**
 * The text of an editor, one line per block.
 *
 * @param editor - The editor.
 *
 * @returns Its text.
 */
const textOf = (editor: LexicalEditor): string =>
  editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((child) => child.getTextContent())
      .join("\n"),
  );

/**
 * Types a paragraph at the end of an editor.
 *
 * @param editor - The editor.
 * @param text - What is typed.
 */
function type(editor: LexicalEditor, text: string): void {
  editor.update(
    () => {
      // Into the empty block a person types in, else a block of its own.
      const last = $getRoot().getLastChild();
      if ($isParagraphNode(last) && last.getTextContentSize() === 0) {
        last.append($createTextNode(text));
      } else {
        $getRoot().append($createParagraphNode().append($createTextNode(text)));
      }
    },
    { discrete: true },
  );
}

/**
 * Waits until a condition holds.
 *
 * @param check - The condition.
 * @param what - What is waited for, said when it never comes.
 */
async function until(check: () => boolean, what: string): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > 5_000) {
      throw new Error(`Never: ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** A VS Code editor of the document: its webview's room and its host's relay. */
interface VSCodeEditor extends BoundEditor {
  close: () => void;
}

/**
 * Opens the document as the VS Code document editor does: the webview asks
 * its host for the door and joins the room through the host's relay; each
 * message crosses as `postMessage` carries it (a structured clone).
 *
 * @returns The editor, bound to the room.
 */
async function openInVSCode(): Promise<VSCodeEditor> {
  const listeners = new Set<(message: unknown) => void>();
  const relay = new DocumentRoomRelay({
    kind: "document",
    documentId: DOCUMENT,
    spacerUrl: () => "http://spacer.test",
    token: () => "person-token",
    fetch: (async () =>
      new Response(
        JSON.stringify({
          endpoint: server.url,
          kind: "document",
          token: "room-token",
          access: "update",
        }),
        { status: 200 },
      )) as typeof fetch,
    connect: (url) => new WebSocket(url) as unknown as RelaySocket,
    post: (message) => {
      const copy = structuredClone(message);
      setTimeout(() => listeners.forEach((listener) => listener(copy)), 0);
    },
    ticket: () => `ticket-${Math.random()}`,
  });
  const host: DocumentRoomHost = {
    post: (message) => {
      const copy = structuredClone(message);
      setTimeout(() => relay.handle(copy), 0);
    },
    listen: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const options = await openDocumentRoom(host, "document", DOCUMENT, ADA);
  const room = joinRoom({ ...options, kind: "document" });
  // The editor's binding is loaded on first use: the room has synced by then.
  await room.whenSynced();
  const bound = bind(room);
  return {
    ...bound,
    close: () => {
      bound.unbind();
      room.close();
      relay.dispose();
    },
  };
}

describe("a document of a space edited in VS Code", () => {
  it("shows what the web app wrote, sends what it types, and shows both when opened again", async () => {
    const web = bind(
      joinRoom({
        url: server.url,
        id: DOCUMENT,
        kind: "document",
        user: GRACE,
      }),
      JSON.stringify(SAVED),
    );
    await web.initialized;
    expect(textOf(web.editor)).toBe("Written in the web app");
    await until(
      () =>
        JSON.stringify(
          server.relay.getRoom("document", DOCUMENT)?.doc.toJSON(),
        ).includes("Written in the web app"),
      "the web app's text in the room",
    );

    const first = await openInVSCode();
    await first.initialized;
    await until(
      () => textOf(first.editor).includes("Written in the web app"),
      "the web app's text in VS Code",
    );

    type(first.editor, "Typed in VS Code");
    await until(
      () => textOf(web.editor).includes("Typed in VS Code"),
      "VS Code's text in the web app",
    );
    first.close();

    const again = await openInVSCode();
    await again.initialized;
    await until(
      () =>
        textOf(again.editor).includes("Written in the web app") &&
        textOf(again.editor).includes("Typed in VS Code"),
      "both texts in VS Code opened again",
    );
    again.close();
    web.unbind();
    web.room.close();
  });
});
