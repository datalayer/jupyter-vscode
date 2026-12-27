/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of the document an editor shows, for as long as it shows it.
 *
 * The door is asked once per document opened, and by the room when its
 * token has to be renewed; a render, an edit or a new theme ask nothing
 * and rejoin nothing. The room is left when the editor goes, shows another
 * document or another person signs in.
 *
 * The CRDT is loaded when a document first has a room, not with the
 * editor: a file of the workspace never loads it.
 *
 * @module webview/hooks/useDocumentRoom
 */

import type { DocRoom } from "@datalayer/docs/lib/collaboration/room";
import { collaboratorColor } from "@datalayer/primer-addons/lib/components/appearance/CollaboratorPalette";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  type DocumentRoomHost,
  openDocumentRoom,
} from "../services/documentRoom";

/** Which room to join, as the extension host said it. */
export interface DocumentRoomRequest {
  /** The document's uid: the room's id. */
  documentId: string;
  /** Who the person is in the room. */
  user: { id: string; name: string; avatarUrl?: string };
}

/** Where an editor stands with the room of its document. */
export interface DocumentRoom {
  /** The document's uid: the room's id. */
  id: string;
  /** The room, once the door answered: absent while it is asked. */
  room?: DocRoom;
  /** What the door said when it refused: shown in place of the document. */
  error?: string;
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
  const id = request?.documentId;
  const userId = request?.user.id;
  // Read when the door is asked, never followed: a new name rejoins nothing.
  const latest = useRef(request);
  latest.current = request;
  const key = id && userId ? `${id}\n${userId}` : "";
  const [answer, setAnswer] = useState<{ key: string; value: DocumentRoom }>();
  useEffect(() => {
    const asked = latest.current;
    if (!key || !asked) {
      return;
    }
    const documentId = asked.documentId;
    let gone = false;
    let joined: DocRoom | undefined;
    const refuse = (error: unknown) => {
      if (gone) {
        return;
      }
      joined?.close();
      joined = undefined;
      setAnswer({
        key,
        value: {
          id: documentId,
          error: error instanceof Error ? error.message : String(error),
        },
      });
    };
    Promise.all([
      openDocumentRoom(
        host,
        documentId,
        { ...asked.user, color: collaboratorColor(asked.user.id) },
        // The access was taken away while the document was open.
        { onRefused: refuse },
      ),
      import("@datalayer/loro-sync"),
    ]).then(([options, { joinRoom }]) => {
      if (gone) {
        return;
      }
      joined = joinRoom({ ...options, kind: "document" });
      setAnswer({ key, value: { id: documentId, room: joined } });
    }, refuse);
    return () => {
      gone = true;
      joined?.close();
    };
  }, [host, key]);
  return useMemo(() => {
    if (!key || !id) {
      return undefined;
    }
    // What was answered for another document or person is not this room's.
    return answer && answer.key === key ? answer.value : { id };
  }, [key, id, answer]);
}

export default useDocumentRoom;
