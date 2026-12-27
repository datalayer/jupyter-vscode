/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The extension host's relay of a document's room: the door asked once per
 * question with the person's token, the webview told a ticket and never a
 * token, the websocket opened with the room's token for that ticket only,
 * frames relayed as they came, the close code told as it came.
 */

import { describe, expect, it, vi } from "vitest";

import {
  documentRoomEndpoint,
  type DocumentRoomHostMessage,
  isDocumentRoomMessage,
} from "../../services/collaboration/documentRoomProtocol";
import {
  DocumentRoomRelay,
  type RelaySocket,
} from "../../services/collaboration/documentRoomRelay";

const DOOR = {
  endpoint: "/api/spacer/v1/sync",
  kind: "document",
  token: "room-token",
  access: "update",
};

/** A `ws` socket the test drives. */
class FakeSocket {
  readyState = 0;
  sent: Uint8Array[] = [];
  closedWith: number | undefined;
  private listeners: Record<string, (...args: never[]) => void> = {};

  constructor(readonly url: string) {}

  on(event: string, listener: (...args: never[]) => void): this {
    this.listeners[event] = listener;
    return this;
  }

  emit(event: string, ...args: unknown[]): void {
    (this.listeners[event] as (...given: unknown[]) => void)?.(...args);
  }

  send(data: Uint8Array): void {
    this.sent.push(data);
  }

  close(code?: number): void {
    this.closedWith = code;
  }

  terminate = vi.fn();
}

function world(
  options: {
    respond?: () => Response | Promise<Response>;
    token?: string | undefined;
  } = {},
) {
  const posted: DocumentRoomHostMessage[] = [];
  const sockets: FakeSocket[] = [];
  const respond = options.respond ?? (() => Response.json(DOOR));
  const fetched = vi.fn(async (_url: unknown, _init?: unknown) => respond());
  let tickets = 0;
  const relay = new DocumentRoomRelay({
    documentId: "d1",
    spacerUrl: () => "https://spacer.example/",
    token: () => ("token" in options ? options.token : "person-token"),
    fetch: fetched as unknown as typeof fetch,
    connect: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket as unknown as RelaySocket;
    },
    post: (message) => posted.push(message),
    ticket: () => `ticket-${++tickets}`,
  });
  const door = async (requestId = "q1") => {
    relay.handle({ type: "room.door", requestId });
    await vi.waitFor(() =>
      expect(
        posted.some(
          (message) =>
            message.type === "room.door.answer" &&
            message.requestId === requestId,
        ),
      ).toBe(true),
    );
  };
  return { relay, posted, sockets, fetched, door };
}

describe("the door, asked by the extension host", () => {
  it("is asked once with the person's token, and answers a ticket, never a token", async () => {
    const { posted, fetched, door } = world();
    await door();

    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledWith(
      "https://spacer.example/api/spacer/v1/sync/document/d1",
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: "Bearer person-token",
        },
      },
    );
    expect(posted).toEqual([
      {
        type: "room.door.answer",
        requestId: "q1",
        ok: true,
        endpoint: "wss://spacer.example/api/spacer/v1/sync",
        access: "update",
        ticket: "ticket-1",
      },
    ]);
    const told = JSON.stringify(posted);
    expect(told).not.toContain("room-token");
    expect(told).not.toContain("person-token");
  });

  it("says view-only access as the door said it", async () => {
    const { posted, door } = world({
      respond: () => Response.json({ ...DOOR, access: "view" }),
    });
    await door();

    expect(posted[0]).toMatchObject({ ok: true, access: "view" });
  });

  it("asks nothing signed out", async () => {
    const { posted, fetched, door } = world({ token: undefined });
    await door();

    expect(fetched).not.toHaveBeenCalled();
    expect(posted[0]).toMatchObject({ ok: false, status: 401 });
  });

  it("says a refusal in the door's sentence, or its own for the status", async () => {
    const said = world({
      respond: () =>
        Response.json({ detail: "Only members open it." }, { status: 403 }),
    });
    await said.door();
    expect(said.posted[0]).toMatchObject({
      ok: false,
      status: 403,
      message: "Only members open it.",
    });

    const silent = world({ respond: () => new Response("", { status: 403 }) });
    await silent.door();
    expect(silent.posted[0]).toMatchObject({
      ok: false,
      status: 403,
      message: "You do not have access to this document.",
    });
  });

  it("refuses an answer that is not a document's room, and a door it cannot reach", async () => {
    const deck = world({
      respond: () => Response.json({ ...DOOR, kind: "deck" }),
    });
    await deck.door();
    expect(deck.posted[0]).toMatchObject({ ok: false });

    const offline = world({
      respond: () => {
        throw new Error("getaddrinfo ENOTFOUND");
      },
    });
    await offline.door();
    expect(offline.posted[0]).toMatchObject({
      ok: false,
      status: 0,
      message:
        "The room of this document cannot be reached: getaddrinfo ENOTFOUND",
    });
  });
});

describe("the room's websocket, held by the extension host", () => {
  it("opens with the room's token for the ticket, and relays frames both ways", async () => {
    const { relay, posted, sockets, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });

    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe(
      "wss://spacer.example/api/spacer/v1/sync/document/d1?token=room-token",
    );

    sockets[0].readyState = 1;
    sockets[0].emit("open");
    expect(posted.at(-1)).toEqual({ type: "room.ws.opened", socketId: "s1" });

    // A WELCOME frame: a type byte, then JSON. Relayed as bytes, unread.
    const welcome = Buffer.from([0x0a, ...Buffer.from('{"access":"update"}')]);
    sockets[0].emit("message", welcome, true);
    const relayed = posted.at(-1) as { data: ArrayBuffer };
    expect(relayed).toMatchObject({ type: "room.ws.message", socketId: "s1" });
    expect(relayed.data).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(relayed.data)]).toEqual([...welcome]);

    relay.handle({
      type: "room.ws.send",
      socketId: "s1",
      data: new Uint8Array([1, 2, 3]).buffer,
    });
    expect([...sockets[0].sent[0]]).toEqual([1, 2, 3]);
  });

  it("drops text frames and what is sent before the socket is open", async () => {
    const { relay, posted, sockets, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    const before = posted.length;

    relay.handle({
      type: "room.ws.send",
      socketId: "s1",
      data: new Uint8Array([1]).buffer,
    });
    sockets[0].emit("message", Buffer.from("hello"), false);

    expect(sockets[0].sent).toEqual([]);
    expect(posted).toHaveLength(before);
  });

  it("tells the close code as it came, once", async () => {
    const { relay, posted, sockets, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });

    sockets[0].emit("close", 4009, Buffer.from("open elsewhere"));
    sockets[0].emit("close", 1006, Buffer.from(""));

    expect(posted.filter((m) => m.type === "room.ws.closed")).toEqual([
      {
        type: "room.ws.closed",
        socketId: "s1",
        code: 4009,
        reason: "open elsewhere",
      },
    ]);
  });

  it("refuses a ticket it did not give as the server refuses a token: 4003", async () => {
    const { relay, posted, sockets, door } = world();
    relay.handle({ type: "room.ws.open", socketId: "s0", ticket: "guess" });
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "guess" });

    expect(sockets).toHaveLength(0);
    expect(
      posted.filter((m) => m.type === "room.ws.closed").map((m) => m.code),
    ).toEqual([4003, 4003]);
  });

  it("opens a reconnection with the same ticket without asking the door, and a renewal with the new one", async () => {
    const { relay, sockets, fetched, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    sockets[0].emit("close", 1012, Buffer.from("restart"));
    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });

    expect(sockets).toHaveLength(2);
    expect(fetched).toHaveBeenCalledTimes(1);

    await door("q2");
    relay.handle({ type: "room.ws.open", socketId: "s3", ticket: "ticket-1" });
    relay.handle({ type: "room.ws.open", socketId: "s4", ticket: "ticket-2" });

    expect(sockets).toHaveLength(3);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("says a socket that failed before it opened, and closes on request", async () => {
    const { relay, posted, sockets, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    sockets[0].emit("error", new Error("ECONNREFUSED"));
    expect(posted.at(-1)).toEqual({
      type: "room.ws.closed",
      socketId: "s1",
      code: 1006,
      reason: "ECONNREFUSED",
    });

    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });
    relay.handle({ type: "room.ws.close", socketId: "s2", code: 1000 });
    expect(sockets[1].closedWith).toBe(1000);
  });

  it("closes its sockets and tells nothing more once disposed", async () => {
    const { relay, posted, sockets, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    const before = posted.length;

    relay.dispose();
    sockets[0].emit("close", 1006, Buffer.from(""));
    relay.handle({ type: "room.door", requestId: "q9" });
    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });

    expect(sockets[0].terminate).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(1);
    expect(posted).toHaveLength(before);
  });
});

describe("the words of the protocol", () => {
  it("tells a room's message from the editor's others", () => {
    expect(isDocumentRoomMessage({ type: "room.door" })).toBe(true);
    expect(isDocumentRoomMessage({ type: "ready" })).toBe(false);
    expect(isDocumentRoomMessage(null)).toBe(false);
  });

  it("resolves the rooms' endpoint against the door's host", () => {
    const door = "https://spacer.example/api/spacer/v1/sync/document/d1";
    expect(documentRoomEndpoint("/api/spacer/v1/sync", door)).toBe(
      "wss://spacer.example/api/spacer/v1/sync",
    );
    expect(documentRoomEndpoint("wss://rooms.example/sync/", door)).toBe(
      "wss://rooms.example/sync",
    );
    expect(documentRoomEndpoint("/sync", "http://localhost:8888/api/x")).toBe(
      "ws://localhost:8888/sync",
    );
    expect(documentRoomEndpoint("//evil.example/sync", door)).toBeUndefined();
    expect(documentRoomEndpoint("https://x", door)).toBeUndefined();
    expect(documentRoomEndpoint(undefined, door)).toBeUndefined();
  });
});
