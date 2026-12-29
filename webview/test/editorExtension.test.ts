/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The VS Code document editor reads every document the web app writes.
 *
 * A document of a space is edited in a room by the web app, the desktop
 * app and VS Code alike. The VS Code editor kept its own list of nodes,
 * which drifted from the web app's (`JupyterLexicalExtension`): a room
 * holding one node the list lacked (columns, a deck, a spreadsheet, a
 * video) could not be read at all, so the document showed blank and
 * nothing typed in it reached the room. Built headless, without React: the
 * React provider the composer brings stands in for it.
 */

import { buildEditorFromExtensions } from "@lexical/extension";
import { ReactProviderExtension } from "@lexical/react/ReactProviderExtension";
import {
  $getRoot,
  type AnyLexicalExtensionArgument,
  defineExtension,
  type LexicalEditor,
} from "lexical";
import { describe, expect, it, vi } from "vitest";

// The notebook stack is reached only when a cell renders, which nothing here does.
vi.mock("@datalayer/jupyter-react", () => ({}));

import { JupyterLexicalExtension } from "@datalayer/docs";

import { createVSCodeEditorExtension } from "../lexical/editorExtension";

/**
 * Builds an editor of an extension, with the React provider the composer brings.
 *
 * @param extension - The editor's extension.
 *
 * @returns The editor.
 */
const build = (extension: AnyLexicalExtensionArgument): LexicalEditor =>
  buildEditorFromExtensions(
    defineExtension({
      name: "[test]",
      dependencies: [ReactProviderExtension, extension],
    }),
  );

/**
 * The node types an editor reads.
 *
 * @param editor - The editor.
 *
 * @returns Its registered node types, sorted.
 */
const nodeTypesOf = (editor: LexicalEditor): string[] =>
  [
    ...(editor as unknown as { _nodes: Map<string, unknown> })._nodes.keys(),
  ].sort();

describe("the VS Code document editor", () => {
  it.each([false, true])(
    "reads every node the web app's editor writes (collaborative: %s)",
    (collaborative) => {
      const web = nodeTypesOf(build(JupyterLexicalExtension));
      const vscode = nodeTypesOf(
        build(createVSCodeEditorExtension(collaborative, true)),
      );
      expect(web.filter((type) => !vscode.includes(type))).toEqual([]);
    },
  );

  it("starts a document in a room empty, for the room to fill", () => {
    const editor = build(createVSCodeEditorExtension(true, true));
    expect(
      editor.getEditorState().read(() => $getRoot().getChildrenSize()),
    ).toBe(0);
  });

  it("takes no input when the document is read-only", () => {
    expect(build(createVSCodeEditorExtension(true, false)).isEditable()).toBe(
      false,
    );
  });
});
