/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The root extension of the VS Code document editor.
 *
 * The document is `@datalayer/docs`' `JupyterLexicalExtension`, as in the
 * web app, the desktop app and the docs' own editor: every node a document
 * of a space may hold is registered, with the handler of its insert
 * command. A list of nodes kept here drifted from the bundle, and a room
 * holding one node this editor did not know (columns, a deck, a
 * spreadsheet, a video) could not be read at all: the document showed
 * blank and nothing typed in it reached the room.
 *
 * @module webview/lexical/editorExtension
 */

import { commentTheme, JupyterLexicalExtension } from "@datalayer/docs";
import { AutoFocusExtension } from "@lexical/extension";
import { HistoryExtension } from "@lexical/history";
import {
  type AnyLexicalExtensionArgument,
  configExtension,
  defineExtension,
} from "lexical";

/**
 * The editor's root extension. A document in a room is filled by the room
 * and undone through it: it starts empty, never seeded here, and keeps no
 * history of its own. Keep the result stable: the composer rebuilds the
 * editor when it changes.
 *
 * @param collaborative - Whether the document is edited in a room.
 * @param editable - Whether the person may type in it.
 *
 * @returns The extension to give `LexicalExtensionComposer`.
 */
export function createVSCodeEditorExtension(
  collaborative: boolean,
  editable: boolean,
): AnyLexicalExtensionArgument {
  return defineExtension({
    name: "@datalayer/vscode/LexicalEditor",
    namespace: "VSCodeLexicalEditor",
    editable,
    theme: {
      ...commentTheme,
      // VS Code's own look for the block handle.
      draggableBlockMenu: "vscode-draggable-block-menu",
      draggableBlockTargetLine: "vscode-draggable-block-target-line",
    },
    dependencies: [
      JupyterLexicalExtension,
      AutoFocusExtension,
      configExtension(HistoryExtension, { disabled: collaborative }),
    ],
    $initialEditorState: collaborative ? null : undefined,
  });
}
