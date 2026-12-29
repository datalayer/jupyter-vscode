// @vitest-environment node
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
import { buildEditorFromExtensions } from "@lexical/extension";
import { ReactProviderExtension } from "@lexical/react/ReactProviderExtension";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isParagraphNode,
  type AnyLexicalExtensionArgument,
  createEditor,
  defineExtension,
  type LexicalEditor,
} from "lexical";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";

// The notebook stack is reached only when a cell renders, which nothing here does.
vi.mock("@datalayer/jupyter-react", () => ({}));

// `@datalayer/docs` reads the page when it loads: jsdom's DOM is added to
// Node's globals, which stay Node's own (jsdom's WebSocket, events and typed
// arrays cannot reach the relay).
vi.hoisted(async () => {
  const { JSDOM } = await import("jsdom");
  const { window } = new JSDOM("", { url: "http://localhost/" });
  // The window's own `CustomEvent`, which it dispatches.
  const own = new Set(["window", "CustomEvent"]);
  for (const key of Object.getOwnPropertyNames(window)) {
    if (own.has(key) || !(key in globalThis)) {
      Object.defineProperty(globalThis, key, {
        configurable: true,
        get: () => window[key as keyof typeof window],
      });
    }
  }
});

import { JupyterLexicalExtension, newDeckSpec } from "@datalayer/docs";

import {
  DocumentRoomRelay,
  type RelaySocket,
} from "../../src/services/collaboration/documentRoomRelay";
import { createVSCodeEditorExtension } from "../lexical/editorExtension";
import {
  type DocumentRoomHost,
  openDocumentRoom,
} from "../services/documentRoom";

const DOCUMENT = "document-under-test";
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

/** A paragraph of text, as Lexical serializes it. */
const paragraph = (text: string) => ({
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
      text,
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
    },
  ],
});

/** A column of a columns block, holding one paragraph. */
const column = (text: string) => ({
  type: "layout-item",
  version: 1,
  direction: null,
  format: "",
  indent: 0,
  children: [paragraph(text)],
});

/**
 * The document the web app wrote with the blocks the VS Code editor once
 * could not read: two columns and a deck.
 */
const SAVED_BLOCKS = {
  root: {
    type: "root",
    version: 1,
    direction: null,
    format: "",
    indent: 0,
    children: [
      paragraph("Intro"),
      {
        type: "layout-container",
        version: 1,
        direction: null,
        format: "",
        indent: 0,
        templateColumns: "1fr 1fr",
        children: [column("Left"), column("Right")],
      },
      { type: "deck", version: 1, format: "", spec: newDeckSpec() },
    ],
  },
};

/** The blocks of `SAVED_BLOCKS`, as `outlineOf` gives them. */
const BLOCKS = [
  "paragraph(text:Intro)",
  "layout-container(layout-item:Left,layout-item:Right)",
  "deck",
];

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
 * A fresh editor of paragraphs, holding what Lexical commits when it mounts
 * (an empty paragraph) before the room said anything.
 *
 * @returns The editor.
 */
function paragraphEditor(): LexicalEditor {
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
  return editor;
}

/**
 * An editor built from an extension, headless, with the React provider the
 * composer brings; it starts empty, for the room to fill.
 *
 * @param extension - The editor's extension.
 *
 * @returns The editor.
 */
function extensionEditor(
  extension: AnyLexicalExtensionArgument,
): LexicalEditor {
  return buildEditorFromExtensions(
    defineExtension({
      name: "[test]",
      dependencies: [ReactProviderExtension, extension],
      $initialEditorState: null,
      onError: (error: Error) => {
        throw error;
      },
    }),
  );
}

/**
 * Binds an editor to a room.
 *
 * @param room - The room.
 * @param seed - What an empty room is seeded with by this editor, if anything.
 * @param editor - The editor, one of paragraphs by default.
 *
 * @returns The editor, and when it holds the room's document.
 */
function bind(
  room: Room<"document">,
  seed?: string,
  editor: LexicalEditor = paragraphEditor(),
): BoundEditor {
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
 * The blocks of an editor: each block's type, with its children's types
 * and text for an element.
 *
 * @param editor - The editor.
 *
 * @returns One entry per block.
 */
const outlineOf = (editor: LexicalEditor): string[] =>
  editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((block) =>
        $isElementNode(block)
          ? `${block.getType()}(${block
              .getChildren()
              .map((child) => `${child.getType()}:${child.getTextContent()}`)
              .join(",")})`
          : block.getType(),
      ),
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
 * @param editor - Builds the editor, one of paragraphs by default.
 *
 * @returns The editor, bound to the room.
 */
async function openInVSCode(
  editor: () => LexicalEditor = paragraphEditor,
): Promise<VSCodeEditor> {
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
  const bound = bind(room, undefined, editor());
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

  it("reads the columns and the deck the web app wrote, keeps them through an edit, and shows them when opened again", async () => {
    const vscodeEditor = () =>
      extensionEditor(createVSCodeEditorExtension(true, true));
    const web = bind(
      joinRoom({
        url: server.url,
        id: DOCUMENT,
        kind: "document",
        user: GRACE,
      }),
      JSON.stringify(SAVED_BLOCKS),
      extensionEditor(JupyterLexicalExtension),
    );
    await web.initialized;
    expect(outlineOf(web.editor)).toEqual(BLOCKS);

    const first = await openInVSCode(vscodeEditor);
    await first.initialized;
    await until(
      () => outlineOf(first.editor).length === BLOCKS.length,
      "the web app's blocks in VS Code",
    );
    expect(outlineOf(first.editor)).toEqual(BLOCKS);
    expect(
      first.editor.getEditorState().toJSON().root.children[2],
    ).toMatchObject({ type: "deck", spec: newDeckSpec() });

    type(first.editor, "Typed in VS Code");
    const edited = [...BLOCKS, "paragraph(text:Typed in VS Code)"];
    await until(
      () => outlineOf(web.editor).length === edited.length,
      "VS Code's text in the web app",
    );
    expect(outlineOf(web.editor)).toEqual(edited);
    first.close();

    const again = await openInVSCode(vscodeEditor);
    await again.initialized;
    await until(
      () => outlineOf(again.editor).length === edited.length,
      "the blocks in VS Code opened again",
    );
    expect(outlineOf(again.editor)).toEqual(edited);
    again.close();
    web.unbind();
    web.room.close();
  });
});
