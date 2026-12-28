/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of a deck or a spreadsheet of a Datalayer space, for its page:
 * the door asked once when the file is loaded with a room
 * (`useFileRoom`), what to show while it is asked and when it refuses, the
 * Share button of the editor's bar, and how the text document follows the
 * room (`followsRoom`).
 *
 * In a room the deck or the workbook is the room's: everybody with it
 * open edits the same one, and it is kept as it is changed. The text
 * document VS Code holds is the copy the space keeps for its readers: it
 * takes the room's content at each change the person makes, and *Save*
 * writes it. A change of the text document that does not come from the
 * page (VS Code's undo, a revert) does not change the room: the document
 * is given the room's content again.
 *
 * @module webview/files/FileRoom
 */

// React stays in scope: the webviews compile JSX with the classic runtime.
import React from "react";
import { Button } from "@primer/react";
import { Box, CenteredSpinner, Notice } from "@datalayer/primer-addons";
import { AlertIcon, ShareAndroidIcon } from "@primer/octicons-react";

import {
  type DocumentRoomDoor,
  useDocumentRoomOptions,
} from "../hooks/useDocumentRoom";
import type { EditOutbox } from "./editOutbox";
import { fileRoomHost, type LoadedFile, postToHost } from "./useTextFile";

/**
 * The room of the page's file, when it has one.
 *
 * @param file - The file, as the extension last sent it.
 *
 * @returns Nothing for a file of the workspace; else where the page stands with the door of its room.
 */
export function useFileRoom(
  file: LoadedFile | undefined,
): DocumentRoomDoor | undefined {
  return useDocumentRoomOptions(fileRoomHost, file?.room);
}

/**
 * Whether the text document follows the room: for somebody who may change
 * the item. A reader's document is left as it was read.
 *
 * @param room - Where the page stands with the door of its room.
 *
 * @returns Whether the page sends the room's content as the file's text.
 */
export function followsRoom(room: DocumentRoomDoor | undefined): boolean {
  return Boolean(room?.collaboration && !room.collaboration.readOnly);
}

/**
 * The text document changed under a page whose item is in a room: it is
 * given the room's content again, once the changes pause, unless it holds
 * it already.
 *
 * @param outbox - The page's edits on their way to the extension.
 * @param loadedText - The text document's content, as the editor would write it.
 * @param roomText - Writes the room's content as the file's text.
 */
export function giveRoomBack(
  outbox: EditOutbox,
  loadedText: string,
  roomText: () => string,
): void {
  outbox.loaded(loadedText);
  outbox.changed(roomText);
}

/** What the notices of a room name. */
export interface FileRoomNoticeProps {
  /** What the file is: `deck`, `spreadsheet`. */
  noun: string;
  /** Where the page stands with the door of its room. */
  room: DocumentRoomDoor;
}

/**
 * What a page shows in place of its editor while its room is not there:
 * that it is being joined, or why it cannot be.
 *
 * @param props - The file's kind and where the page stands with its room.
 *
 * @returns The notice, or the spinner.
 */
export function FileRoomNotice({
  noun,
  room,
}: FileRoomNoticeProps): React.JSX.Element {
  if (room.error === undefined) {
    return <CenteredSpinner message={`Joining the ${noun}…`} />;
  }
  return (
    <Box sx={{ p: 4, maxWidth: 720 }}>
      <Notice
        tone="danger"
        role="alert"
        icon={AlertIcon}
        title={`This ${noun}'s room cannot be joined`}
        data-testid="file-room-refused"
      >
        {room.error}
      </Notice>
    </Box>
  );
}

/**
 * The Share button of an editor's bar: asks the extension for the item's
 * Share panel. It asks the service nothing itself, so the editor opens no
 * slower for having it.
 *
 * @returns The button.
 */
export function ShareFileButton(): React.JSX.Element {
  return (
    <Button
      size="small"
      leadingVisual={ShareAndroidIcon}
      onClick={() => postToHost({ type: "share" })}
      data-testid="share-button"
    >
      Share
    </Button>
  );
}
