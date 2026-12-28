/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of a Datalayer document, the webview's side.
 *
 * The room is one of `@datalayer/loro-sync`, of the kind of the item (a
 * document, a deck, a spreadsheet or a notebook), opened with the room
 * construct of `@datalayer/docs` (`doorRoomOptions`). What comes out is
 * what every editor package takes as its `collaboration`:
 * `{url, id, user, readOnly, token, WebSocket}`. What is this webview's own
 * is how the room reaches
 * its server: through the extension host, which asks the door with the
 * person's token and holds the websocket (see
 * `src/services/collaboration/documentRoomProtocol`). The webview is given
 * a ticket where a token goes and a socket that posts its frames to the
 * host: no token is ever here.
 *
 * What it costs: the door is asked once when the document opens, and
 * again by the room only when its token has to be renewed. A door that
 * refused for good (no access, no such document) is not asked again.
 *
 * Only the room module of `@datalayer/docs` is imported here: it loads no
 * editor and no CRDT.
 *
 * @module webview/services/documentRoom
 */

import {
  type DocRoomDoor,
  type DocRoomOptions,
  type DocRoomUser,
  doorRoomOptions,
} from "@datalayer/docs/lib/collaboration/room";

import type {
  DocumentRoomDoorAnswer,
  DocumentRoomDoorOpened,
  DocumentRoomDoorRefused,
  DocumentRoomHostMessage,
  DocumentRoomKind,
  DocumentRoomWebviewMessage,
} from "../../src/services/collaboration/documentRoomProtocol";

/**
 * What it takes to join a room: the `collaboration` of `@datalayer/docs`,
 * `@datalayer/cells` and `@datalayer/decks` alike, and the address a
 * notebook's provider is given. Each package says the kind itself.
 */
export type DocumentRoomOptions = Pick<
  DocRoomOptions,
  "url" | "id" | "user" | "readOnly" | "token" | "WebSocket"
>;

/** How the webview talks to the extension host. */
export interface DocumentRoomHost {
  /** Posts a message to the host. */
  post: (message: DocumentRoomWebviewMessage) => void;
  /** Listens to what the host posts, and answers what stops listening. */
  listen: (listener: (message: unknown) => void) => () => void;
}

/** A door that did not open. */
export class DocumentRoomRefusal extends Error {
  /** The HTTP status; 0 when the door could not be reached. */
  readonly status: number;

  /**
   * @param status - The HTTP status.
   * @param message - Why, in a sentence.
   */
  constructor(status: number, message: string) {
    super(message);
    this.name = "DocumentRoomRefusal";
    this.status = status;
  }

  /**
   * Whether asking again would answer the same: no access, no such
   * document.
   *
   * @returns Whether the refusal is final.
   */
  get final(): boolean {
    return this.status === 403 || this.status === 404;
  }
}

/** How long the host is waited for before the door is said unreachable. */
const DOOR_TIMEOUT_MS = 30_000;

let counter = 0;

/**
 * A name for a question or a socket, unique in this webview.
 *
 * @param prefix - What is named.
 *
 * @returns What the people header shows for this person.
 */
const nameOf = (prefix: string): string => {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
};

/**
 * Asks the host for the door of the editor's item.
 *
 * @param host - The way to the extension host.
 * @param kind - The kind of the item: the kind of room the host opens for this editor.
 *
 * @returns The door, its token being the host's ticket.
 *
 * @throws A {@link DocumentRoomRefusal} when the door refuses.
 */
export function askDocumentRoomDoor(
  host: DocumentRoomHost,
  kind: DocumentRoomKind,
): Promise<DocRoomDoor> {
  return new Promise<DocRoomDoor>((resolve, reject) => {
    const requestId = nameOf("door");
    const settle = (work: () => void) => {
      clearTimeout(timer);
      stop();
      work();
    };
    const stop = host.listen((message) => {
      const answer = message as
        | {
            [
              field in
                keyof DocumentRoomDoorOpened | keyof DocumentRoomDoorRefused
            ]?: unknown;
          }
        | null;
      if (
        answer?.type !== "room.door.answer" ||
        answer.requestId !== requestId
      ) {
        return;
      }
      settle(() => {
        if (!answer.ok) {
          reject(
            new DocumentRoomRefusal(
              Number(answer.status) || 0,
              String(answer.message ?? `The room of this ${kind} was refused.`),
            ),
          );
          return;
        }
        const { endpoint, ticket, access } = answer;
        if (
          typeof endpoint !== "string" ||
          !/^wss?:\/\//.test(endpoint) ||
          typeof ticket !== "string" ||
          !ticket ||
          (access !== "update" && access !== "view")
        ) {
          reject(
            new Error(`The extension did not answer a room for this ${kind}.`),
          );
          return;
        }
        resolve({ endpoint, kind, token: ticket, access });
      });
    });
    const timer = setTimeout(
      () =>
        settle(() =>
          reject(
            new DocumentRoomRefusal(
              0,
              `The room of this ${kind} cannot be reached: the extension did not answer.`,
            ),
          ),
        ),
      DOOR_TIMEOUT_MS,
    );
    host.post({ type: "room.door", requestId });
  });
}

/** The part of a WebSocket a room uses: `WebSocketLike` of loro-sync. */
type RoomSocket = NonNullable<DocumentRoomOptions["WebSocket"]>;

const CONNECTING = 0;
const OPEN = 1;
const CLOSING = 2;
const CLOSED = 3;

/**
 * The socket a room is given: its frames go to the extension host, which
 * holds the real websocket, and come back from it.
 *
 * The room builds the address itself, with the ticket where a token goes;
 * only the ticket is read from it.
 *
 * @param host - The way to the extension host.
 *
 * @returns The constructor to give `joinRoom` as its `WebSocket`.
 */
export function documentRoomSocket(host: DocumentRoomHost): RoomSocket {
  return class HostSocket {
    binaryType = "arraybuffer";
    readyState = CONNECTING;
    onopen: ((event: unknown) => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onclose: ((event: { code?: number; reason?: string }) => void) | null =
      null;
    onerror: ((event: unknown) => void) | null = null;

    private readonly socketId = nameOf("room");
    private readonly stop: () => void;

    /**
     * @param url - The room's address, as the room built it.
     */
    constructor(url: string) {
      const ticket = new URL(url).searchParams.get("token") ?? "";
      this.stop = host.listen((message) => this.receive(message));
      host.post({ type: "room.ws.open", socketId: this.socketId, ticket });
    }

    /**
     * Sends a frame to the room's server, through the host.
     *
     * @param data - The frame.
     */
    send(data: Uint8Array): void {
      if (this.readyState !== OPEN) {
        return;
      }
      // Bytes of their own: the frame's buffer may be reused by its maker.
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      host.post({
        type: "room.ws.send",
        socketId: this.socketId,
        data: copy.buffer,
      });
    }

    /**
     * Closes the socket: the host is told, and nothing more is heard.
     *
     * @param code - Why the host closed the socket (1008, 4003 and 4009 keep their room meaning).
     */
    close(code?: number): void {
      if (this.readyState === CLOSED || this.readyState === CLOSING) {
        return;
      }
      this.readyState = CLOSING;
      host.post({ type: "room.ws.close", socketId: this.socketId, code });
      // The host's own close follows when the server answered; a room that
      // dropped the socket no longer listens for it.
      if (!this.onclose) {
        this.readyState = CLOSED;
        this.stop();
      }
    }

    /**
     * Takes what the host posted for this socket.
     *
     * @param message - Anything the host posted.
     */
    private receive(message: unknown): void {
      const told = message as Partial<
        Exclude<DocumentRoomHostMessage, DocumentRoomDoorAnswer>
      > | null;
      if (!told || told.socketId !== this.socketId) {
        return;
      }
      switch (told.type) {
        case "room.ws.opened":
          this.readyState = OPEN;
          this.onopen?.({});
          break;
        case "room.ws.message":
          this.onmessage?.({ data: (told as { data?: unknown }).data });
          break;
        case "room.ws.closed": {
          this.readyState = CLOSED;
          this.stop();
          const closed = told as { code?: number; reason?: string };
          this.onclose?.({ code: closed.code, reason: closed.reason });
          break;
        }
        default:
          break;
      }
    }
  } as unknown as RoomSocket;
}

/** What a caller may ask to be told about its room's door. */
export interface OpenDocumentRoomOptions {
  /** Told once when the door refuses for good at a token renewal. */
  onRefused?: (refusal: DocumentRoomRefusal) => void;
}

/**
 * Asks the door of the editor's item once and answers what it takes to
 * join its room: the options of `joinRoom` less the kind, with the socket
 * that goes through the extension host.
 *
 * @param host - The way to the extension host.
 * @param kind - The kind of the item.
 * @param id - The item's uid: the room's id.
 * @param user - Who the person is in the room.
 * @param options - What to tell when the door refuses later.
 *
 * @returns The room's options.
 *
 * @throws A {@link DocumentRoomRefusal} when the door refuses.
 */
export async function openDocumentRoom(
  host: DocumentRoomHost,
  kind: DocumentRoomKind,
  id: string,
  user: DocRoomUser,
  options: OpenDocumentRoomOptions = {},
): Promise<DocumentRoomOptions> {
  let refused: DocumentRoomRefusal | undefined;
  const door = async (): Promise<DocRoomDoor> => {
    // A door that refused for good is left alone.
    if (refused) {
      throw refused;
    }
    try {
      return await askDocumentRoomDoor(host, kind);
    } catch (error) {
      if (error instanceof DocumentRoomRefusal && error.final) {
        refused = error;
        options.onRefused?.(error);
      }
      throw error;
    }
  };
  const room = await doorRoomOptions(door, id, user);
  return { ...room, WebSocket: documentRoomSocket(host) };
}

/** Where a notebook's room is, as the notebook's provider takes it. */
export type NotebookRoomAddress = Pick<
  DocumentRoomOptions,
  "url" | "id" | "token" | "readOnly"
>;

/**
 * The address of the room an editor was given, for the notebook its
 * provider is opening. A provider that asks for another notebook than the
 * room's is refused: a room is one notebook's.
 *
 * @param collaboration - What it takes to join the notebook's room.
 * @param documentId - The notebook the provider opens.
 *
 * @returns Where the provider connects and the token it sends.
 *
 * @throws When the provider asks for another notebook than the room's.
 */
export function notebookRoomAddress(
  collaboration: DocumentRoomOptions,
  documentId: string,
): NotebookRoomAddress {
  if (documentId !== collaboration.id) {
    throw new Error(
      `The room of the notebook ${collaboration.id} was asked for the notebook ${documentId}.`,
    );
  }
  const { url, id, token, readOnly } = collaboration;
  return { url, id, token, readOnly };
}

/**
 * The way to the extension host of a webview: `postMessage` out, the
 * window's `message` events in.
 *
 * @param post - The VS Code API's `postMessage`.
 *
 * @returns Where frames are posted: the VS Code API of this webview.
 */
export function webviewDocumentRoomHost(
  post: (message: unknown) => void,
): DocumentRoomHost {
  return {
    post,
    listen: (listener) => {
      const heard = (event: MessageEvent) => listener(event.data);
      window.addEventListener("message", heard);
      return () => window.removeEventListener("message", heard);
    },
  };
}
