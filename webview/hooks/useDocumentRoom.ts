/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of the item an editor shows, for as long as it shows it.
 *
 * One construct for the documents, the decks, the spreadsheets and the
 * notebooks. `useDocumentRoomOptions` asks the door and answers what the
 * editor's package takes as its `collaboration`; `useDocumentRoom` also
 * joins the room, for the document editor, which is rebuilt while its
 * room stays.
 *
 * The door is asked once per item opened, and by the room when its token
 * has to be renewed; a render, an edit or a new theme ask nothing and
 * rejoin nothing. `collaboration` is the same object for as long as the
 * room is the same: a package given it again joins nothing. The room is
 * left when the editor goes, shows another item or another person signs
 * in.
 *
 * The CRDT is loaded when an item first has a room, not with the editor:
 * a file of the workspace never loads it.
 *
 * @module webview/hooks/useDocumentRoom
 */

import type { DocRoom } from "@datalayer/docs/lib/collaboration/room";
import { collaboratorColor } from "@datalayer/primer-addons/lib/components/appearance/CollaboratorPalette";
import { useEffect, useMemo, useRef, useState } from "react";

import type { DocumentRoomRequest } from "../../src/services/collaboration/documentRoomProtocol";
import {
  type DocumentRoomHost,
  type DocumentRoomOptions,
  openDocumentRoom,
} from "../services/documentRoom";

/** Where an editor stands with the door of its item's room. */
export interface DocumentRoomDoor {
  /** The item's uid: the room's id. */
  id: string;
  /** What it takes to join the room, once the door answered: absent while it is asked. */
  collaboration?: DocumentRoomOptions;
  /** What the door said when it refused: shown in place of the item. */
  error?: string;
}

/** Where the document editor stands with the room of its document. */
export interface DocumentRoom {
  /** The document's uid: the room's id. */
  id: string;
  /** The room, once the door answered: absent while it is asked. */
  room?: DocRoom;
  /** What the door said when it refused: shown in place of the document. */
  error?: string;
}

/**
 * Asks the door of an item's room for as long as the editor shows it.
 *
 * @param host - The way to the extension host; keep it stable.
 * @param request - The item and the person, or nothing for an item edited alone.
 *
 * @returns Nothing without a request; else the item's id at once, what it
 * takes to join its room once the door answered, or what the door said
 * when it refused.
 */
export function useDocumentRoomOptions(
  host: DocumentRoomHost,
  request: DocumentRoomRequest | null | undefined,
): DocumentRoomDoor | undefined {
  const id = request?.documentId;
  const userId = request?.user.id;
  const kind = request?.kind;
  // Read when the door is asked, never followed: a new name rejoins nothing.
  const latest = useRef(request);
  latest.current = request;
  const key = id && userId && kind ? `${kind}\n${id}\n${userId}` : "";
  const [answer, setAnswer] = useState<{
    key: string;
    value: DocumentRoomDoor;
  }>();
  useEffect(() => {
    const asked = latest.current;
    if (!key || !asked) {
      return;
    }
    const documentId = asked.documentId;
    let gone = false;
    const refuse = (error: unknown) => {
      if (!gone) {
        setAnswer({
          key,
          value: {
            id: documentId,
            error: error instanceof Error ? error.message : String(error),
          },
        });
      }
    };
    openDocumentRoom(
      host,
      asked.kind,
      documentId,
      { ...asked.user, color: collaboratorColor(asked.user.id) },
      // The access was taken away while the item was open.
      { onRefused: refuse },
    ).then((collaboration) => {
      if (!gone) {
        setAnswer({ key, value: { id: documentId, collaboration } });
      }
    }, refuse);
    return () => {
      gone = true;
    };
  }, [host, key]);
  return useMemo(() => {
    if (!key || !id) {
      return undefined;
    }
    // What was answered for another item or person is not this room's.
    return answer && answer.key === key ? answer.value : { id };
  }, [key, id, answer]);
}

/**
 * Joins the room of a document for as long as the editor shows it.
 *
 * @param host - The way to the extension host; keep it stable.
 * @param request - The document and the person, or nothing for a document edited alone.
 *
 * @returns Nothing without a request; else the document's id at once, its
 * room once the door answered, or what the door said when it refused.
 */
export function useDocumentRoom(
  host: DocumentRoomHost,
  request: DocumentRoomRequest | null | undefined,
): DocumentRoom | undefined {
  const door = useDocumentRoomOptions(host, request);
  const collaboration = door?.collaboration;
  const wanted = Boolean(door);
  const [joined, setJoined] = useState<{
    collaboration: DocumentRoomOptions;
    room: DocRoom;
  }>();
  // The CRDT is fetched beside the door, not after it.
  useEffect(() => {
    if (wanted) {
      void import("@datalayer/loro-sync");
    }
  }, [wanted]);
  useEffect(() => {
    if (!collaboration) {
      return;
    }
    let gone = false;
    let room: DocRoom | undefined;
    void import("@datalayer/loro-sync").then(({ joinRoom }) => {
      if (gone) {
        return;
      }
      room = joinRoom({ ...collaboration, kind: "document" });
      setJoined({ collaboration, room });
    });
    return () => {
      gone = true;
      room?.close();
    };
  }, [collaboration]);
  return useMemo(() => {
    if (!door) {
      return undefined;
    }
    if (door.error !== undefined) {
      return { id: door.id, error: door.error };
    }
    // The room joined for another door's answer is not this one's.
    return joined && joined.collaboration === collaboration
      ? { id: door.id, room: joined.room }
      : { id: door.id };
  }, [door, collaboration, joined]);
}

export default useDocumentRoom;
