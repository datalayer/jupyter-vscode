/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The kinds of Datalayer files the editor opens with an editor of their
 * own: a deck (`.deck`, the YAML of its specification), a spreadsheet
 * (`.cells`, the workbook's JSON), a board (`.board`, the YAML of its
 * columns and cards) and a document (`.docs`, JSON holding the Lexical
 * editor state). One table names each kind's extension, its custom
 * editor and the command that creates one (`ui/files/fileStarters` says
 * what a new file holds).
 *
 * Pure: no `vscode`, no React.
 *
 * @module ui/files/fileKinds
 */

/** A kind of Datalayer file. */
export type FileKind = "deck" | "cells" | "board" | "docs";

/** What the editor knows of a kind of file. */
export interface FileKindInfo {
  /** The kind. */
  readonly kind: FileKind;
  /** The extension, with its dot. */
  readonly extension: string;
  /** The custom editor's view type (`contributes.customEditors`). */
  readonly viewType: string;
  /** The language id its files are given (`contributes.languages`). */
  readonly languageId: string;
  /** What a person calls one. */
  readonly noun: string;
  /** The command that creates one. */
  readonly newCommand: string;
}

/** A deck file: `<name>.deck`. */
export const DECK_FILE: FileKindInfo = {
  kind: "deck",
  extension: ".deck",
  viewType: "datalayer.deck-editor",
  languageId: "datalayer-deck",
  noun: "deck",
  newCommand: "datalayer.newLocalDeck",
};

/** A spreadsheet file: `<name>.cells`. */
export const CELLS_FILE: FileKindInfo = {
  kind: "cells",
  extension: ".cells",
  viewType: "datalayer.cells-editor",
  languageId: "datalayer-cells",
  noun: "spreadsheet",
  newCommand: "datalayer.newLocalSpreadsheet",
};

/** A board file: `<name>.board`. */
export const BOARD_FILE: FileKindInfo = {
  kind: "board",
  extension: ".board",
  viewType: "datalayer.board-editor",
  languageId: "datalayer-board",
  noun: "board",
  newCommand: "datalayer.newLocalBoard",
};

/** A document file: `<name>.docs`. */
export const DOCS_FILE: FileKindInfo = {
  kind: "docs",
  extension: ".docs",
  viewType: "datalayer.lexical-editor",
  languageId: "datalayer-docs",
  noun: "document",
  newCommand: "datalayer.newLocalLexicalDocument",
};

/** Every kind, in the order the editor lists them. */
export const FILE_KINDS: readonly FileKindInfo[] = [
  DECK_FILE,
  CELLS_FILE,
  BOARD_FILE,
  DOCS_FILE,
];

/** The id of the file icon theme the extension ships (`contributes.iconThemes`). */
export const FILE_ICON_THEME = "datalayer-seti";

/** Its name in *Preferences: File Icon Theme*. */
export const FILE_ICON_THEME_LABEL = "Datalayer (Seti)";

/** *Datalayer: Use the Datalayer File Icons*. */
export const FILE_ICON_THEME_COMMAND = "datalayer.fileIcons.use";

/** What *New* creates: the four kinds of file and the notebook. */
export type NewArtifact =
  "document" | "notebook" | "spreadsheet" | "deck" | "board";

/**
 * Everything *New* creates, in the one order every menu lists it: the
 * order of the Spaces sidebar of the web application (Document, Notebook,
 * Spreadsheet, Deck, Board). Each with the command that creates it as a
 * file of this machine and the one that creates it in a space.
 */
export const NEW_ARTIFACTS: readonly {
  readonly artifact: NewArtifact;
  /** *New Document*: a file of this machine. */
  readonly local: string;
  /** *New Document in a Space…*. */
  readonly remote: string;
}[] = [
  {
    artifact: "document",
    local: DOCS_FILE.newCommand,
    remote: "datalayer.newRemoteLexicalDocumentPrompt",
  },
  {
    artifact: "notebook",
    local: "datalayer.newLocalDatalayerNotebook",
    remote: "datalayer.newRemoteDatalayerNotebookPrompt",
  },
  {
    artifact: "spreadsheet",
    local: CELLS_FILE.newCommand,
    remote: "datalayer.newRemoteSpreadsheetPrompt",
  },
  {
    artifact: "deck",
    local: DECK_FILE.newCommand,
    remote: "datalayer.newRemoteDeckPrompt",
  },
  {
    artifact: "board",
    local: BOARD_FILE.newCommand,
    remote: "datalayer.newRemoteBoardPrompt",
  },
];

/**
 * The kind of a file, by its name.
 *
 * @param name - A file's name or path.
 *
 * @returns The kind, or undefined when the name is none of them.
 */
export function fileKindOf(name: string): FileKindInfo | undefined {
  const lower = name.toLowerCase();
  return FILE_KINDS.find((info) => lower.endsWith(info.extension));
}

/**
 * A file's name without its folder and its extension.
 *
 * @param name - A file's name or path.
 *
 * @returns The stem: `q3` for `talks/q3.deck`.
 */
export function stemOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(0, dot) : base;
}

/**
 * The title a new file is given from its name: its stem, dashes and
 * underscores read as spaces, the first letter upper-case.
 *
 * @param name - A file's name or path.
 *
 * @returns The title, `Untitled` when the stem has no letter or digit.
 */
export function titleOf(name: string): string {
  const words = stemOf(name).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(words)) {
    return "Untitled";
  }
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The name a new, not yet saved file is opened under.
 *
 * @param info - The kind.
 * @param taken - The names open or on disk already.
 *
 * @returns `Untitled-1.deck`, the first number that is free.
 */
export function untitledNameOf(
  info: FileKindInfo,
  taken: readonly string[] = [],
): string {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let index = 1; ; index += 1) {
    const name = `Untitled-${index}${info.extension}`;
    if (!used.has(name.toLowerCase())) {
      return name;
    }
  }
}
