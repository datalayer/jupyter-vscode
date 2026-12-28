/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The extension host's side of a document's room: it asks the door with
 * the person's token, opens the room's websocket with the room's token,
 * and relays the frames to the editor's webview. See
 * `documentRoomProtocol` for what is said and why.
 *
 * One relay per editor, for one item (a document, a deck, a spreadsheet or
 * a notebook): a webview cannot ask it for another item's room, and a
 * ticket is good in its own editor only.
 *
 * What it costs: one door request each time the webview asks (when the
 * document opens, and when its room renews a token), one websocket per
 * room, and a frame is relayed as it came: nothing is parsed, nothing is
 * polled.
 *
 * No `vscode` here: the token, Spacer's address, `fetch`, the websocket
 * constructor and the way to the webview are given, so the tests run
 * without an extension host or the network.
 *
 * @module services/collaboration/documentRoomRelay
 */

import {
  type DocumentRoomDoorAnswer,
  documentRoomDoorUrl,
  documentRoomEndpoint,
  type DocumentRoomHostMessage,
  type DocumentRoomKind,
  documentRoomRefusalWords,
  documentRoomUrl,
} from "./documentRoomProtocol";

/** The part of a `ws` socket the relay uses. */
export interface RelaySocket {
  readyState: number;
  on(event: "open", listener: () => void): unknown;
  on(
    event: "message",
    listener: (data: unknown, isBinary: boolean) => void,
  ): unknown;
  on(
    event: "close",
    listener: (code: number, reason: { toString(): string }) => void,
  ): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  send(data: Uint8Array): void;
  close(code?: number): void;
  terminate?(): void;
}

/** What the relay needs of the world. */
export interface DocumentRoomRelayDeps {
  /** The kind of the item: the kind of the only room this relay opens. */
  kind: DocumentRoomKind;
  /** The item's uid: the only room this relay opens. */
  documentId: string;
  /** Spacer's address. */
  spacerUrl: () => string;
  /** The person's token, or nothing when nobody is signed in. */
  token: () => string | undefined;
  fetch: typeof fetch;
  /** Opens a websocket: `ws`'s. */
  connect: (url: string) => RelaySocket;
  /** Tells the webview. */
  post: (message: DocumentRoomHostMessage) => void;
  /** Says a ticket: random, never guessable from another. */
  ticket: () => string;
}

/** `ws`'s OPEN. */
const OPEN = 1;

/** A close the relay itself tells: the connection never was, or was lost. */
const ABNORMAL = 1006;

/**
 * A frame as bytes of its own, for the webview.
 *
 * @param data - What `ws` gave: a Buffer, an ArrayBuffer or pieces.
 *
 * @returns A copy the websocket can send, whatever view the webview posted.
 */
function bytesOf(data: unknown): ArrayBuffer {
  if (Array.isArray(data)) {
    const merged = Buffer.concat(data as Buffer[]);
    return merged.buffer.slice(
      merged.byteOffset,
      merged.byteOffset + merged.byteLength,
    ) as ArrayBuffer;
  }
  if (ArrayBuffer.isView(data)) {
    return data.buffer.slice(
      data.byteOffset,
      data.byteOffset + data.byteLength,
    ) as ArrayBuffer;
  }
  return (data as ArrayBuffer).slice(0);
}

/**
 * A frame from the webview, as bytes to send.
 *
 * @param data - What the webview posted.
 *
 * @returns The bytes, or undefined for anything that is not bytes.
 */
function frameOf(data: unknown): Uint8Array | undefined {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return undefined;
}

/** The relay of one editor's document room. */
export class DocumentRoomRelay {
  /** The room the last door answer opens: its ticket, its address. */
  private admitted: { ticket: string; url: string } | undefined;
  private readonly sockets = new Map<string, RelaySocket>();
  private disposed = false;

  constructor(private readonly deps: DocumentRoomRelayDeps) {}

  /**
   * The document whose room this relay opens.
   *
   * @returns The document's uid.
   */
  get documentId(): string {
    return this.deps.documentId;
  }

  /**
   * The kind of the room this relay opens.
   *
   * @returns The kind of the item.
   */
  get kind(): DocumentRoomKind {
    return this.deps.kind;
  }

  /**
   * Takes a message of the room from the webview. Anything else, or
   * malformed, is dropped.
   *
   * @param message - What the webview posted.
   */
  handle(message: unknown): void {
    if (this.disposed || !message || typeof message !== "object") {
      return;
    }
    const given = message as Record<string, unknown>;
    switch (given.type) {
      case "room.door":
        if (typeof given.requestId === "string" && given.requestId) {
          void this.door(given.requestId);
        }
        break;
      case "room.ws.open":
        if (typeof given.socketId === "string" && given.socketId) {
          this.open(given.socketId, given.ticket);
        }
        break;
      case "room.ws.send": {
        const socket = this.sockets.get(String(given.socketId));
        const frame = frameOf(given.data);
        if (socket && frame && socket.readyState === OPEN) {
          socket.send(frame);
        }
        break;
      }
      case "room.ws.close": {
        const socket = this.sockets.get(String(given.socketId));
        if (socket) {
          try {
            socket.close(typeof given.code === "number" ? given.code : 1000);
          } catch {
            // Already closing.
          }
        }
        break;
      }
      default:
        break;
    }
  }

  /** Closes every socket and forgets the ticket: the editor is gone. */
  dispose(): void {
    this.disposed = true;
    this.admitted = undefined;
    for (const socket of this.sockets.values()) {
      try {
        if (socket.terminate) {
          socket.terminate();
        } else {
          socket.close(1000);
        }
      } catch {
        // Already closed.
      }
    }
    this.sockets.clear();
  }

  /**
   * Asks the door, once, and tells the webview the answer less its token.
   *
   * @param requestId - What the webview's question is named.
   */
  private async door(requestId: string): Promise<void> {
    const answer = await this.ask(requestId);
    if (!this.disposed) {
      this.deps.post(answer);
    }
  }

  /**
   * Asks the door as the signed-in person.
   *
   * @param requestId - What the webview's question is named.
   *
   * @returns What the webview is told. Never throws.
   */
  private async ask(requestId: string): Promise<DocumentRoomDoorAnswer> {
    const refused = (
      status: number,
      message: string,
    ): DocumentRoomDoorAnswer => {
      // The answer that was good is not any more.
      this.admitted = undefined;
      return {
        type: "room.door.answer",
        requestId,
        ok: false,
        status,
        message,
      };
    };
    const { kind } = this.deps;
    const token = this.deps.token();
    if (!token) {
      return refused(401, documentRoomRefusalWords(401, kind));
    }
    const doorUrl = documentRoomDoorUrl(
      this.deps.spacerUrl(),
      kind,
      this.deps.documentId,
    );
    let response: Response;
    try {
      response = await this.deps.fetch(doorUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (error) {
      return refused(
        0,
        `The room of this ${kind} cannot be reached: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    if (!response.ok) {
      let detail = "";
      try {
        const body = (await response.json()) as { detail?: unknown };
        detail = typeof body.detail === "string" ? body.detail : "";
      } catch {
        // No sentence came with the refusal.
      }
      return refused(
        response.status,
        detail || documentRoomRefusalWords(response.status, kind),
      );
    }
    let door: Record<string, unknown> | null = null;
    try {
      door = (await response.json()) as Record<string, unknown> | null;
    } catch {
      // Not JSON: not a room.
    }
    const endpoint = documentRoomEndpoint(door?.endpoint, doorUrl);
    const roomToken = door?.token;
    const access = door?.access;
    if (
      !endpoint ||
      door?.kind !== kind ||
      typeof roomToken !== "string" ||
      !roomToken ||
      (access !== "update" && access !== "view")
    ) {
      return refused(
        response.status,
        `The door of this ${kind} did not answer a ${kind}'s room.`,
      );
    }
    const ticket = this.deps.ticket();
    this.admitted = {
      ticket,
      url: documentRoomUrl(endpoint, kind, this.deps.documentId, roomToken),
    };
    return {
      type: "room.door.answer",
      requestId,
      ok: true,
      endpoint,
      access,
      ticket,
    };
  }

  /**
   * Opens the room's websocket for a ticket the door's last answer gave,
   * and relays it. A ticket that is not that one is refused as the server
   * refuses a token it does not know (4003): the room then asks the door
   * again.
   *
   * @param socketId - What the webview names the socket.
   * @param ticket - What the webview sent where a token goes.
   */
  private open(socketId: string, ticket: unknown): void {
    const { post } = this.deps;
    const admitted = this.admitted;
    if (!admitted || ticket !== admitted.ticket || this.sockets.has(socketId)) {
      post({
        type: "room.ws.closed",
        socketId,
        code: 4003,
        reason: "The room's ticket is not known here.",
      });
      return;
    }
    let socket: RelaySocket;
    try {
      socket = this.deps.connect(admitted.url);
    } catch (error) {
      post({
        type: "room.ws.closed",
        socketId,
        code: ABNORMAL,
        reason: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    this.sockets.set(socketId, socket);
    let told = false;
    const closed = (code: number, reason: string) => {
      if (told) {
        return;
      }
      told = true;
      if (this.sockets.get(socketId) === socket) {
        this.sockets.delete(socketId);
      }
      if (!this.disposed) {
        post({ type: "room.ws.closed", socketId, code, reason });
      }
    };
    socket.on("open", () => {
      if (!this.disposed) {
        post({ type: "room.ws.opened", socketId });
      }
    });
    socket.on("message", (data, isBinary) => {
      // The protocol has no text frames.
      if (isBinary && !this.disposed) {
        post({ type: "room.ws.message", socketId, data: bytesOf(data) });
      }
    });
    socket.on("close", (code, reason) => closed(code, reason.toString()));
    socket.on("error", (error) => {
      // A socket that failed tells no close of its own before it opened.
      closed(ABNORMAL, error.message);
      try {
        socket.terminate?.();
      } catch {
        // Already closed.
      }
    });
  }
}
