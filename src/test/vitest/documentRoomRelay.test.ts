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
  DOCUMENT_ROOM_KINDS,
  documentRoomDoorUrl,
  documentRoomEndpoint,
  type DocumentRoomHostMessage,
  type DocumentRoomKind,
  documentRoomPersonWatch,
  documentRoomRefusalWords,
  documentRoomUrl,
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
    kind?: DocumentRoomKind;
  } = {},
) {
  const posted: DocumentRoomHostMessage[] = [];
  const sockets: FakeSocket[] = [];
  const respond = options.respond ?? (() => Response.json(DOOR));
  const fetched = vi.fn(async (_url: unknown, _init?: unknown) => respond());
  let tickets = 0;
  const relay = new DocumentRoomRelay({
    kind: options.kind ?? "document",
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
  /** The nth socket the relay opened. */
  const socket = (index: number): FakeSocket => {
    const found = sockets[index];
    if (!found) {
      throw new Error(`No socket ${index} was opened.`);
    }
    return found;
  };
  /** What the webview was last told. */
  const last = (): DocumentRoomHostMessage | undefined =>
    posted[posted.length - 1];
  return { relay, posted, sockets, socket, last, fetched, door };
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
    const { relay, sockets, socket, last, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });

    expect(sockets).toHaveLength(1);
    expect(socket(0).url).toBe(
      "wss://spacer.example/api/spacer/v1/sync/document/d1?token=room-token",
    );

    socket(0).readyState = 1;
    socket(0).emit("open");
    expect(last()).toEqual({ type: "room.ws.opened", socketId: "s1" });

    // A WELCOME frame: a type byte, then JSON. Relayed as bytes, unread.
    const welcome = Buffer.from([0x0a, ...Buffer.from('{"access":"update"}')]);
    socket(0).emit("message", welcome, true);
    const relayed = last() as { data: ArrayBuffer };
    expect(relayed).toMatchObject({ type: "room.ws.message", socketId: "s1" });
    expect(relayed.data).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(relayed.data)]).toEqual([...welcome]);

    relay.handle({
      type: "room.ws.send",
      socketId: "s1",
      data: new Uint8Array([1, 2, 3]).buffer,
    });
    expect([...(socket(0).sent[0] ?? [])]).toEqual([1, 2, 3]);
  });

  it("drops text frames and what is sent before the socket is open", async () => {
    const { relay, posted, socket, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    const before = posted.length;

    relay.handle({
      type: "room.ws.send",
      socketId: "s1",
      data: new Uint8Array([1]).buffer,
    });
    socket(0).emit("message", Buffer.from("hello"), false);

    expect(socket(0).sent).toEqual([]);
    expect(posted).toHaveLength(before);
  });

  it("tells the close code as it came, once", async () => {
    const { relay, posted, socket, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });

    socket(0).emit("close", 4009, Buffer.from("open elsewhere"));
    socket(0).emit("close", 1006, Buffer.from(""));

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
      posted.flatMap((m) => (m.type === "room.ws.closed" ? [m.code] : [])),
    ).toEqual([4003, 4003]);
  });

  it("opens a reconnection with the same ticket without asking the door, and a renewal with the new one", async () => {
    const { relay, sockets, socket, fetched, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    socket(0).emit("close", 1012, Buffer.from("restart"));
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
    const { relay, socket, last, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    socket(0).emit("error", new Error("ECONNREFUSED"));
    expect(last()).toEqual({
      type: "room.ws.closed",
      socketId: "s1",
      code: 1006,
      reason: "ECONNREFUSED",
    });

    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });
    relay.handle({ type: "room.ws.close", socketId: "s2", code: 1000 });
    expect(socket(1).closedWith).toBe(1000);
  });

  it("closes its sockets and tells nothing more once disposed", async () => {
    const { relay, posted, sockets, socket, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    const before = posted.length;

    relay.dispose();
    socket(0).emit("close", 1006, Buffer.from(""));
    relay.handle({ type: "room.door", requestId: "q9" });
    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });

    expect(socket(0).terminate).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(1);
    expect(posted).toHaveLength(before);
  });
});

describe("the room left, when its person signs out or changes", () => {
  it("drops its sockets, tells the webview each one closed with 4003, and tells no close again", async () => {
    const { relay, posted, socket, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });
    socket(0).readyState = 1;
    const before = posted.length;

    relay.leave();

    expect(socket(0).terminate).toHaveBeenCalledTimes(1);
    expect(socket(1).terminate).toHaveBeenCalledTimes(1);
    expect(posted.slice(before)).toEqual([
      {
        type: "room.ws.closed",
        socketId: "s1",
        code: 4003,
        reason: "The room was left: its person signed out or changed.",
      },
      {
        type: "room.ws.closed",
        socketId: "s2",
        code: 4003,
        reason: "The room was left: its person signed out or changed.",
      },
    ]);

    // The sockets' own closes and frames are the old person's: not told, not sent.
    socket(0).emit("close", 1006, Buffer.from(""));
    socket(0).emit("error", new Error("socket hang up"));
    relay.handle({
      type: "room.ws.send",
      socketId: "s1",
      data: new Uint8Array([1]).buffer,
    });
    expect(posted).toHaveLength(before + 2);
    expect(socket(0).sent).toEqual([]);
  });

  it("forgets the door's answer: the old ticket is refused, signed out or not", async () => {
    const { relay, sockets, last, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });

    relay.leave();
    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });

    expect(sockets).toHaveLength(1);
    expect(last()).toEqual({
      type: "room.ws.closed",
      socketId: "s2",
      code: 4003,
      reason: "The room's ticket is not known here.",
    });
  });

  it("asks the door again as the person signed in then, and opens their room only", async () => {
    let person = "first-token";
    const posted: DocumentRoomHostMessage[] = [];
    const urls: string[] = [];
    const fetched = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const asked = (init?.headers as Record<string, string>).Authorization;
      return Response.json({
        ...DOOR,
        token: asked === "Bearer first-token" ? "first-room" : "second-room",
      });
    });
    let tickets = 0;
    const relay = new DocumentRoomRelay({
      kind: "document",
      documentId: "d1",
      spacerUrl: () => "https://spacer.example/",
      token: () => person,
      fetch: fetched as unknown as typeof fetch,
      connect: (url) => {
        urls.push(url);
        return new FakeSocket(url) as unknown as RelaySocket;
      },
      post: (message) => posted.push(message),
      ticket: () => `ticket-${++tickets}`,
    });
    const answered = (requestId: string) =>
      vi.waitFor(() =>
        expect(
          posted.some(
            (m) => m.type === "room.door.answer" && m.requestId === requestId,
          ),
        ).toBe(true),
      );
    relay.handle({ type: "room.door", requestId: "q1" });
    await answered("q1");
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });

    person = "second-token";
    relay.leave();
    relay.handle({ type: "room.door", requestId: "q2" });
    await answered("q2");
    relay.handle({ type: "room.ws.open", socketId: "s2", ticket: "ticket-1" });
    relay.handle({ type: "room.ws.open", socketId: "s3", ticket: "ticket-2" });

    expect(urls).toEqual([
      "wss://spacer.example/api/spacer/v1/sync/document/d1?token=first-room",
      "wss://spacer.example/api/spacer/v1/sync/document/d1?token=second-room",
    ]);
  });

  it("opens no room for a door asked before the room was left and answered after", async () => {
    let answer: (response: Response) => void = () => undefined;
    const { relay, posted, sockets, fetched } = world({
      respond: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    relay.handle({ type: "room.door", requestId: "q1" });
    expect(fetched).toHaveBeenCalledTimes(1);

    relay.leave();
    answer(Response.json(DOOR));
    await vi.waitFor(() => expect(posted).toHaveLength(1));

    expect(posted[0]).toEqual({
      type: "room.door.answer",
      requestId: "q1",
      ok: false,
      status: 0,
      message: "The room of this document was left while its door was asked.",
    });
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    expect(sockets).toHaveLength(0);
  });

  it("tells nothing once disposed", async () => {
    const { relay, posted, door } = world();
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });
    relay.dispose();
    const before = posted.length;

    relay.leave();

    expect(posted).toHaveLength(before);
  });
});

describe("the rooms of the other kinds of item", () => {
  it.each(DOCUMENT_ROOM_KINDS)(
    "asks the door of a %s and opens its room, one request and one socket",
    async (kind) => {
      const { relay, posted, sockets, socket, fetched, door } = world({
        kind,
        respond: () => Response.json({ ...DOOR, kind }),
      });
      await door();
      relay.handle({
        type: "room.ws.open",
        socketId: "s1",
        ticket: "ticket-1",
      });

      expect(relay.kind).toBe(kind);
      expect(fetched).toHaveBeenCalledTimes(1);
      expect(fetched.mock.calls[0]?.[0]).toBe(
        `https://spacer.example/api/spacer/v1/sync/${kind}/d1`,
      );
      expect(posted[0]).toMatchObject({ ok: true, access: "update" });
      expect(sockets).toHaveLength(1);
      expect(socket(0).url).toBe(
        `wss://spacer.example/api/spacer/v1/sync/${kind}/d1?token=room-token`,
      );
    },
  );

  it("refuses a door that opens another kind than the editor's", async () => {
    const { posted, sockets, relay, door } = world({ kind: "spreadsheet" });
    await door();
    relay.handle({ type: "room.ws.open", socketId: "s1", ticket: "ticket-1" });

    expect(posted[0]).toMatchObject({
      ok: false,
      message:
        "The door of this spreadsheet did not answer a spreadsheet's room.",
    });
    expect(sockets).toHaveLength(0);
  });

  it("names the kind in its addresses and in its refusals", () => {
    expect(documentRoomDoorUrl("https://s.example//", "deck", "a b")).toBe(
      "https://s.example/api/spacer/v1/sync/deck/a%20b",
    );
    expect(
      documentRoomUrl("wss://s.example/sync/", "notebook", "n1", "t&1"),
    ).toBe("wss://s.example/sync/notebook/n1?token=t%261");
    expect(documentRoomRefusalWords(403, "notebook")).toBe(
      "You do not have access to this notebook.",
    );
    expect(documentRoomRefusalWords(404, "deck")).toBe(
      "This deck does not exist any more, or cannot be edited with others.",
    );
  });
});

describe("the words of the protocol", () => {
  it("tells a room's message from the editor's others", () => {
    expect(isDocumentRoomMessage({ type: "room.door" })).toBe(true);
    expect(isDocumentRoomMessage({ type: "ready" })).toBe(false);
    expect(isDocumentRoomMessage(null)).toBe(false);
  });

  it("says the person changed only when it is another one, or nobody", () => {
    let person = "u1";
    const changed = vi.fn();
    const told = documentRoomPersonWatch(() => person, changed);

    // The same person: a token renewed, a profile read again.
    told();
    told();
    expect(changed).not.toHaveBeenCalled();

    person = "";
    told();
    told();
    expect(changed).toHaveBeenCalledTimes(1);

    person = "u2";
    told();
    expect(changed).toHaveBeenCalledTimes(2);

    person = "u1";
    told();
    expect(changed).toHaveBeenCalledTimes(3);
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
