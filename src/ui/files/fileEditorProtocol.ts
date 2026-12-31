/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * What a deck's or a spreadsheet's editor and the extension say to each
 * other. The file is a text document VS Code holds (its dirty mark, save,
 * save as, revert, hot exit and undo are VS Code's own): the page is sent
 * the text whenever it changes under it, and sends the text back at each
 * edit. `TextFileSync` keeps the two from answering each other for ever:
 * an edit that came from the page is not sent back to it.
 *
 * A deck or a spreadsheet of a Datalayer space is also edited with others,
 * in its room: the `load` then says which room (`room`), the page joins it
 * through the extension (`services/collaboration/documentRoomProtocol`),
 * and what the page sends back is the room's deck or workbook, as text, at
 * each change the person makes — the copy *Save* writes to the space.
 *
 * Pure: no `vscode`, no React — the page imports it too.
 *
 * @module ui/files/fileEditorProtocol
 */

import type { DocumentRoomRequest } from "../../services/collaboration/documentRoomProtocol";
import type { FileKind } from "./fileKinds";

/** From the extension to the page. */
export type FileEditorHostMessage =
  | {
      /** The file's text: at first, then whenever it changes under the page. */
      type: "load";
      /** The text. */
      text: string;
      /** The file's name, with its extension. */
      fileName: string;
      /** Counts the loads: a page keys its editor on it to rebuild it. */
      revision: number;
      /** The room the item is edited in with others: a deck or a spreadsheet of a space, for somebody signed in. */
      room?: DocumentRoomRequest;
    }
  | {
      /** VS Code's color theme changed. */
      type: "theme-changed";
      theme: "light" | "dark";
    };

/** From the page to the extension. */
export type FileEditorPageMessage =
  | {
      /** The page listens: send it the file. */
      type: "ready";
    }
  | {
      /** The person edited the file: its whole text. */
      type: "edit";
      text: string;
    }
  | {
      /** Save the file (the page's own Save, or its shortcut). */
      type: "save";
    }
  | {
      /** Open the file in the text editor: its text is not a deck or a workbook. */
      type: "open-as-text";
    }
  | {
      /** Show who the item of a space is shared with (the page's Share button). */
      type: "share";
    }
  | {
      /** Something to tell the person. */
      type: "notice";
      message: string;
      variant: "success" | "error";
    };

/**
 * A message of the page, checked: anything else is dropped.
 *
 * @param raw - What the webview posted.
 *
 * @returns The message, or undefined.
 */
export function fileEditorPageMessageOf(
  raw: unknown,
): FileEditorPageMessage | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const message = raw as Record<string, unknown>;
  switch (message.type) {
    case "ready":
    case "save":
    case "share":
    case "open-as-text":
      return { type: message.type };
    case "edit":
      return typeof message.text === "string"
        ? { type: "edit", text: message.text }
        : undefined;
    case "notice":
      return typeof message.message === "string" &&
        (message.variant === "success" || message.variant === "error")
        ? {
            type: "notice",
            message: message.message,
            variant: message.variant,
          }
        : undefined;
    default:
      return undefined;
  }
}

/** What the extension does with a page's edit. */
export type EditDecision =
  | {
      /** The document holds this text already. */
      apply: false;
    }
  | {
      /** Replace the document's text with it. */
      apply: true;
      text: string;
    };

/** Keeps a text document and its page from echoing each other. */
export class TextFileSync {
  /** The page's edits on their way into the document, oldest first. */
  private pending: string[] = [];
  private revision = 0;

  /**
   * Takes an edit the person made in the page, to be applied to the text
   * document unless it holds that text already.
   *
   * @param text - The file's text, as the page writes it.
   * @param current - The document's text.
   *
   * @returns Whether the document takes it.
   */
  pageEdited(text: string, current: string): EditDecision {
    if (text === current && this.pending.length === 0) {
      return { apply: false };
    }
    this.pending.push(text);
    return { apply: true, text };
  }

  /**
   * An edit of the page was not applied: the document refused it, or held
   * that text already.
   *
   * @param text - The text that was to be applied.
   */
  editDropped(text: string): void {
    const index = this.pending.indexOf(text);
    if (index >= 0) {
      this.pending.splice(index, 1);
    }
  }

  /**
   * The document changed: an edit of the page applied, an undo, a redo, a
   * revert, the file rewritten on disk, another editor of the same file.
   *
   * @param current - What the text document holds after the change.
   * @param fileName - What the page shows as the file's name, with its extension.
   *
   * @returns The `load` to send the page, or undefined when the change is
   * one of the page's own edits.
   */
  documentChanged(
    current: string,
    fileName: string,
  ): Extract<FileEditorHostMessage, { type: "load" }> | undefined {
    const index = this.pending.indexOf(current);
    if (index >= 0) {
      // The page's edit, and every older one it replaced.
      this.pending.splice(0, index + 1);
      return undefined;
    }
    return this.load(current, fileName);
  }

  /**
   * The file, for a page that just started listening.
   *
   * @param current - What the text document holds now.
   * @param fileName - What the page shows as the file's name, with its extension.
   *
   * @returns The `load` to send.
   */
  load(
    current: string,
    fileName: string,
  ): Extract<FileEditorHostMessage, { type: "load" }> {
    this.revision += 1;
    return { type: "load", text: current, fileName, revision: this.revision };
  }
}

/** What a kind's page is built from. */
export interface FileEditorPage {
  /** The kind. */
  readonly kind: Extract<FileKind, "deck" | "cells" | "board">;
  /** The page's script, in `dist`. */
  readonly script: string;
  /** The page's title. */
  readonly title: string;
}

/** The deck editor's page. */
export const DECK_EDITOR_PAGE: FileEditorPage = {
  kind: "deck",
  script: "deckEditor.js",
  title: "Datalayer Deck",
};

/** The board editor's page. */
export const BOARD_EDITOR_PAGE: FileEditorPage = {
  kind: "board",
  script: "boardEditor.js",
  title: "Datalayer Board",
};

/** The spreadsheet editor's page. */
export const CELLS_EDITOR_PAGE: FileEditorPage = {
  kind: "cells",
  script: "cellsEditor.js",
  title: "Datalayer Spreadsheet",
};
