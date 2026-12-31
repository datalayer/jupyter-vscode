/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * A `.board` file's text and the board it holds: read as YAML and checked
 * to be a board, written as the boards package writes it.
 *
 * @module webview/board/boardText
 */

import { type BoardSpec, boardToYaml, parseBoardYaml } from "@datalayer/boards";

/** A `.board` file's text, read. */
export type ReadBoard =
  | {
      /** The board. */
      spec: BoardSpec;
    }
  | {
      /** Why the text is not a board. */
      reason: string;
    };

/**
 * Reads a `.board` file's text.
 *
 * @param text - The file's content.
 *
 * @returns The board, or why the text is not one.
 */
export function boardOfText(text: string): ReadBoard {
  try {
    return { spec: parseBoardYaml(text) };
  } catch (error) {
    return { reason: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Writes a board as its `.board` file's text.
 *
 * @param spec - The board: its title, its columns and its cards.
 *
 * @returns Its YAML.
 */
export function textOfBoard(spec: BoardSpec): string {
  return boardToYaml(spec);
}
