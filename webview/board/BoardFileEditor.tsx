/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The editor of a `.board` file: the boards package's own editor
 * (`BoardEditor`) over the board the file's YAML holds. Each change of the
 * board is written back as YAML and sent to the extension, which makes it
 * an edit of the file; the file changed under the page (an undo, a revert,
 * an agent writing it) is read again and the board is drawn from it. There
 * is no Save button: the file is saved as any file of VS Code is.
 *
 * A board of a Datalayer space is edited in its room (`files/FileRoom`):
 * the page joins it, the board is the room's, and the people on it are in
 * the board's header with the card each has open. The file's text then
 * follows the room: it takes the board at each change, and the file changed
 * under the page does not replace the room's board.
 *
 * @module webview/board/BoardFileEditor
 */

// React stays in scope: the webviews compile JSX with the classic runtime.
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BoardEditor, type BoardSpec } from "@datalayer/boards";
import type { BoardCollaborationSource } from "@datalayer/boards/collab";
import { Box, CenteredSpinner } from "@datalayer/primer-addons";

import { EditOutbox } from "../files/editOutbox";
import {
  FileRoomNotice,
  followsRoom,
  giveRoomBack,
  ShareFileButton,
  useFileRoom,
} from "../files/FileRoom";
import { NotThisFile } from "../files/NotThisFile";
import { postToHost, useTextFile } from "../files/useTextFile";
import type { DocumentRoomOptions } from "../services/documentRoom";
import { PrimerVSCodeTheme } from "../theme/PrimerVSCodeTheme";
import { boardOfText, textOfBoard } from "./boardText";

/** A room joined, as the page closes it. */
type JoinedRoom = BoardCollaborationSource & { close(): void };

/**
 * Joins the board's room for as long as the page shows it: the socket is
 * the extension's (the door's answer carries it), the kind is said here.
 *
 * @param collaboration - What it takes to join, once the door answered.
 *
 * @returns The room, once the CRDT is loaded and the room joined.
 */
function useBoardRoom(
  collaboration: DocumentRoomOptions | undefined,
): JoinedRoom | undefined {
  const [joined, setJoined] = useState<{
    collaboration: DocumentRoomOptions;
    room: JoinedRoom;
  }>();
  useEffect(() => {
    if (!collaboration) {
      return;
    }
    let gone = false;
    let room: JoinedRoom | undefined;
    void import("@datalayer/loro-sync").then(({ joinRoom }) => {
      if (gone) {
        return;
      }
      room = joinRoom({
        ...collaboration,
        kind: "board",
      }) as unknown as JoinedRoom;
      setJoined({ collaboration, room });
    });
    return () => {
      gone = true;
      room?.close();
    };
  }, [collaboration]);
  // The room joined for another door's answer is not this one's.
  return joined && joined.collaboration === collaboration
    ? joined.room
    : undefined;
}

/** The board editor's page. */
export function BoardFileEditor(): React.JSX.Element {
  const { file, colorMode } = useTextFile();
  const outbox = useMemo(
    () => new EditOutbox((text) => postToHost({ type: "edit", text })),
    [],
  );
  const read = useMemo(
    () => (file ? boardOfText(file.text) : undefined),
    [file],
  );

  // The board the editor is drawn from, and how many times the file gave
  // another one under the page: each is a board drawn anew.
  const [shown, setShown] = useState<{ spec: BoardSpec; load: number }>();
  // What the page last wrote or was given, as text: the file read back
  // unchanged is not another board.
  const held = useRef<string | undefined>(undefined);
  // The board on screen, as the editor last told it.
  const latest = useRef<BoardSpec | undefined>(undefined);

  const door = useFileRoom(file);
  const doorNow = useRef(door);
  doorNow.current = door;
  const room = useBoardRoom(door?.collaboration);

  useEffect(() => {
    if (!read || !("spec" in read)) {
      outbox.cancel();
      held.current = undefined;
      setShown(undefined);
      return;
    }
    const text = textOfBoard(read.spec);
    if (doorNow.current?.collaboration && latest.current) {
      // The board is the room's: the file is given it again.
      if (followsRoom(doorNow.current)) {
        const board = latest.current;
        giveRoomBack(outbox, text, () => textOfBoard(board));
      }
      return;
    }
    outbox.loaded(text);
    if (held.current === text) {
      return;
    }
    held.current = text;
    latest.current = read.spec;
    setShown((current) => ({
      spec: read.spec,
      load: (current?.load ?? 0) + 1,
    }));
  }, [read, outbox]);

  // An edit that waits is sent before the page is hidden or closed.
  useEffect(() => {
    const flush = (): void => outbox.flush();
    window.addEventListener("blur", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("blur", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [outbox]);

  const onChange = useCallback(
    (next: BoardSpec) => {
      latest.current = next;
      const now = doorNow.current;
      // A reader's file is left as it was read.
      if (now?.collaboration && !followsRoom(now)) {
        return;
      }
      outbox.changed(() => {
        const text = textOfBoard(next);
        held.current = text;
        return text;
      });
    },
    [outbox],
  );

  // Ctrl+S / Cmd+S on the board sends what waits and saves the file.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        outbox.flush();
        postToHost({ type: "save" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [outbox]);

  let body: React.JSX.Element;
  if (!file || !read) {
    body = <CenteredSpinner message="Reading the board…" />;
  } else if ("reason" in read) {
    body = (
      <NotThisFile
        fileName={file.fileName}
        expected="a board"
        reasons={[read.reason]}
      />
    );
  } else if (!shown) {
    body = <CenteredSpinner message="Reading the board…" />;
  } else if (door && !door.collaboration) {
    // No board outside the room: a move made there would be one nobody else sees.
    body = <FileRoomNotice noun="board" room={door} />;
  } else if (door && !room) {
    body = <CenteredSpinner message="Joining the board…" />;
  } else {
    body = (
      <Box sx={{ p: 3, minHeight: "100%" }}>
        <BoardEditor
          // A board that leaves its room (the person signed out), or that
          // the file gave anew, is drawn again.
          key={room ? "room" : `file-${shown.load}`}
          defaultValue={shown.spec}
          {...(room
            ? { collaboration: room, actions: <ShareFileButton /> }
            : {})}
          onChange={onChange}
          author={door?.collaboration?.user.name}
        />
      </Box>
    );
  }
  return (
    <PrimerVSCodeTheme colorMode={colorMode} style={{ minHeight: "100%" }}>
      {body}
    </PrimerVSCodeTheme>
  );
}
