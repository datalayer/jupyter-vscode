/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of a Datalayer document, between the editor's webview and the
 * extension host.
 *
 * A document, a deck, a spreadsheet and a notebook of a space are each
 * edited with others in a room of `@datalayer/loro-sync`, of the kind of
 * the item. Its door is `GET <spacer>/api/spacer/v1/sync/<kind>/<uid>`,
 * asked with the person's token: it answers
 * `{endpoint, kind, token, access}`, the token being the room's own. The
 * room is the websocket `<endpoint>/<kind>/<uid>?token=`.
 *
 * The webview holds the room (the document, its binding to the editor, the
 * presence); the extension host holds every secret and the socket:
 *
 * - the host asks the door, with the person's token;
 * - the webview is told where the room is, the access and a ticket: a
 *   name for the door's answer, good in this editor only;
 * - the room in the webview opens its socket with the ticket where a token
 *   goes; the host opens the real websocket with the room's token and
 *   relays the binary frames both ways, and the close code as it came.
 *
 * So neither the person's token nor the room's reaches the webview.
 *
 * A room is one person's. When the person signs out, or another one signs
 * in, the host leaves the room: the door's answer is forgotten and each
 * socket is told closed with 4003, the close of a token that is not known.
 * The editor is then told its room again, for the person signed in now,
 * or that it has none.
 *
 * Messages, all carrying the `room.` prefix:
 *
 *   webview → host : { type: "room.door", requestId }
 *   host → webview : { type: "room.door.answer", requestId, ok: true, endpoint, access, ticket }
 *   host → webview : { type: "room.door.answer", requestId, ok: false, status, message }
 *   webview → host : { type: "room.ws.open", socketId, ticket }
 *   host → webview : { type: "room.ws.opened", socketId }
 *   webview → host : { type: "room.ws.send", socketId, data: ArrayBuffer }
 *   host → webview : { type: "room.ws.message", socketId, data: ArrayBuffer }
 *   webview → host : { type: "room.ws.close", socketId, code? }
 *   host → webview : { type: "room.ws.closed", socketId, code, reason }
 *
 * Pure: no `vscode`, no React, no socket.
 *
 * @module services/collaboration/documentRoomProtocol
 */

/** The prefix of every message of a document's room. */
export const ROOM_MESSAGE_PREFIX = "room.";

/** The kinds of room Spacer has, one per kind of item. */
export const DOCUMENT_ROOM_KINDS = [
  "document",
  "deck",
  "spreadsheet",
  "notebook",
  "board",
] as const;

/** The kind of a room: the kind of the item edited in it. */
export type DocumentRoomKind = (typeof DOCUMENT_ROOM_KINDS)[number];

/** Which room an editor joins, as the extension host tells its webview. */
export interface DocumentRoomRequest {
  /** The kind of the item. */
  kind: DocumentRoomKind;
  /** The item's uid: the room's id. */
  documentId: string;
  /** Who the person is in the room; the webview gives them their colour. */
  user: { id: string; name: string; avatarUrl?: string };
}

/** Who somebody is in a room: the same in every app and on every device. */
export interface DocumentRoomUser {
  /** The person's uid. */
  id: string;
  /** Their name, as the others read it. */
  name: string;
  /** Their colour, made from their uid. */
  color: string;
  /** Their picture, when they have one. */
  avatarUrl?: string;
}

/** What the door answered, less its token: what the webview is told. */
export interface DocumentRoomDoorOpened {
  type: "room.door.answer";
  requestId: string;
  ok: true;
  /** The rooms' websocket base, absolute. */
  endpoint: string;
  /** What the person may do in the room. */
  access: "update" | "view";
  /** The name of this answer: sent where the room's token goes. */
  ticket: string;
}

/** How the door refused. */
export interface DocumentRoomDoorRefused {
  type: "room.door.answer";
  requestId: string;
  ok: false;
  /** The HTTP status; 401 when nobody is signed in, 0 when unreachable. */
  status: number;
  /** Why, in a sentence. */
  message: string;
}

/** What the webview is told of the door: that it opened, or how it refused. */
export type DocumentRoomDoorAnswer =
  DocumentRoomDoorOpened | DocumentRoomDoorRefused;

/** What the host tells the webview. */
export type DocumentRoomHostMessage =
  | DocumentRoomDoorAnswer
  | { type: "room.ws.opened"; socketId: string }
  | { type: "room.ws.message"; socketId: string; data: ArrayBuffer }
  | { type: "room.ws.closed"; socketId: string; code: number; reason: string };

/** What the webview asks of the host. */
export type DocumentRoomWebviewMessage =
  | { type: "room.door"; requestId: string }
  | { type: "room.ws.open"; socketId: string; ticket: string }
  | { type: "room.ws.send"; socketId: string; data: ArrayBuffer }
  | { type: "room.ws.close"; socketId: string; code?: number };

/**
 * Whether a message is one of a document's room.
 *
 * @param message - Anything posted between the webview and the host.
 *
 * @returns Whether its type carries the room's prefix.
 */
export function isDocumentRoomMessage(
  message: unknown,
): message is { type: string } {
  return (
    !!message &&
    typeof message === "object" &&
    typeof (message as { type?: unknown }).type === "string" &&
    (message as { type: string }).type.startsWith(ROOM_MESSAGE_PREFIX)
  );
}

/**
 * Follows who is signed in, for the rooms: told at each change of the
 * sign-in, it says so only when the person is another one, or nobody.
 * A token renewed for the same person says nothing.
 *
 * @param person - The uid of the person signed in now, empty for nobody.
 * @param changed - Told when the person is not the one of the last call.
 *
 * @returns What to call at each change of the sign-in.
 */
export function documentRoomPersonWatch(
  person: () => string,
  changed: () => void,
): () => void {
  let last = person();
  return () => {
    const now = person();
    if (now !== last) {
      last = now;
      changed();
    }
  };
}

/**
 * The door of a document's room.
 *
 * @param spacerUrl - Spacer's address.
 * @param kind - The kind of the item.
 * @param uid - Which item of a space the room belongs to.
 *
 * @returns The address the door is asked at.
 */
export function documentRoomDoorUrl(
  spacerUrl: string,
  kind: DocumentRoomKind,
  uid: string,
): string {
  return `${spacerUrl.replace(/\/+$/, "")}/api/spacer/v1/sync/${kind}/${encodeURIComponent(uid)}`;
}

/**
 * The rooms' websocket base a door answered, as an address: a `ws(s)://`
 * address is itself, a path is on the door's own host (`http` answers
 * `ws`, `https` answers `wss`).
 *
 * @param endpoint - What the door answered.
 * @param doorUrl - Where the door was asked.
 *
 * @returns The address, or undefined for anything else.
 */
export function documentRoomEndpoint(
  endpoint: unknown,
  doorUrl: string,
): string | undefined {
  if (typeof endpoint !== "string" || !endpoint) {
    return undefined;
  }
  if (/^wss?:\/\//.test(endpoint)) {
    return endpoint.replace(/\/+$/, "");
  }
  if (!endpoint.startsWith("/") || endpoint.startsWith("//")) {
    return undefined;
  }
  let door: URL;
  try {
    door = new URL(doorUrl);
  } catch {
    return undefined;
  }
  if (door.protocol !== "http:" && door.protocol !== "https:") {
    return undefined;
  }
  const scheme = door.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${door.host}${endpoint.replace(/\/+$/, "")}`;
}

/**
 * The websocket of a room.
 *
 * @param endpoint - The rooms' websocket base.
 * @param kind - The kind of the item.
 * @param uid - Which item of a space the room belongs to.
 * @param token - What the door minted for this connection, sent in the query string.
 *
 * @returns The room's address.
 */
export function documentRoomUrl(
  endpoint: string,
  kind: DocumentRoomKind,
  uid: string,
  token: string,
): string {
  return `${endpoint.replace(/\/+$/, "")}/${kind}/${encodeURIComponent(uid)}?token=${encodeURIComponent(token)}`;
}

/**
 * A refusal's sentence, when the door gave none.
 *
 * @param status - The HTTP status.
 * @param kind - The kind of the item.
 *
 * @returns The sentence.
 */
export function documentRoomRefusalWords(
  status: number,
  kind: DocumentRoomKind,
): string {
  switch (status) {
    case 401:
      return `Sign in to Datalayer to open this ${kind}.`;
    case 403:
      return `You do not have access to this ${kind}.`;
    case 404:
      return `This ${kind} does not exist any more, or cannot be edited with others.`;
    default:
      return `The room of this ${kind} was refused (${status}).`;
  }
}

/** What a document of a space says, read only, once its person signed out. */
export const SIGNED_OUT_NOTICE =
  "Signed out: sign in to Datalayer to edit this document";

/** What a document of a space says, read only, when its room cannot be named. */
export const UNNAMED_ROOM_NOTICE =
  "The room of this document cannot be named: open it again from its space to edit it";

/**
 * What an editor of a space is told after the sign-in changed: its room
 * for the person signed in now, or why it has none. A document of a space
 * is what its room holds, so without one it is read, never typed in: what
 * is typed would go nowhere.
 *
 * @param room - The room for the person signed in now, if there is one.
 * @param signedIn - Whether anybody is signed in.
 *
 * @returns The `collaboration-changed` message.
 */
export function roomChangedMessage<R extends { enabled: boolean }>(
  room: R | undefined,
  signedIn: boolean,
): {
  type: "collaboration-changed";
  collaboration: R | { enabled: false; notice: string };
} {
  return {
    type: "collaboration-changed",
    collaboration: room ?? {
      enabled: false,
      notice: signedIn ? UNNAMED_ROOM_NOTICE : SIGNED_OUT_NOTICE,
    },
  };
}
