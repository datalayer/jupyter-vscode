/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of a Datalayer document in the webview: the door asked once
 * through the extension host, a ticket where a token goes, a socket whose
 * frames go through the host, the door asked again only when the room
 * renews its token, and left alone once it refused for good.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type DocumentRoomHost,
  DocumentRoomRefusal,
  documentRoomSocket,
  notebookRoomAddress,
  openDocumentRoom,
} from "../services/documentRoom";

const USER = { id: "u1", name: "Ada", color: "#8250df" };

/** The extension host, as the test answers for it. */
function hostOf() {
  const posted: Array<Record<string, unknown>> = [];
  const listeners = new Set<(message: unknown) => void>();
  let answerDoor: (requestId: string) => unknown = (requestId) => ({
    type: "room.door.answer",
    requestId,
    ok: true,
    endpoint: "wss://spacer.example/api/spacer/v1/sync",
    access: "update",
    ticket: "ticket-1",
  });
  const tell = (message: unknown) =>
    [...listeners].forEach((listener) => listener(message));
  const host: DocumentRoomHost = {
    post: (message) => {
      posted.push(message as unknown as Record<string, unknown>);
      if (message.type === "room.door") {
        const answer = answerDoor(message.requestId);
        queueMicrotask(() => tell(answer));
      }
    },
    listen: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    host,
    posted,
    tell,
    listeners,
    doors: () => posted.filter((message) => message.type === "room.door"),
    answerWith: (answer: (requestId: string) => unknown) => {
      answerDoor = answer;
    },
  };
}

let world: ReturnType<typeof hostOf>;

beforeEach(() => {
  world = hostOf();
});

describe("the room of a document, from the webview", () => {
  it("asks the host for the door once and answers the room with a ticket for token", async () => {
    const room = await openDocumentRoom(world.host, "document", "d1", USER);

    expect(world.doors()).toHaveLength(1);
    expect(room.url).toBe("wss://spacer.example/api/spacer/v1/sync");
    expect(room.id).toBe("d1");
    expect(room.user).toEqual(USER);
    expect(room.readOnly).toBe(false);
    expect(room.WebSocket).toBeTypeOf("function");

    const token = room.token as () => Promise<string>;
    expect(await token()).toBe("ticket-1");
    expect(world.doors()).toHaveLength(1);
    // Nothing is left listening for the door.
    expect(world.listeners.size).toBe(0);
  });

  it("asks the door again when the room renews its token", async () => {
    const room = await openDocumentRoom(world.host, "document", "d1", USER);
    const token = room.token as () => Promise<string>;
    await token();

    world.answerWith((requestId) => ({
      type: "room.door.answer",
      requestId,
      ok: true,
      endpoint: "wss://spacer.example/api/spacer/v1/sync",
      access: "update",
      ticket: "ticket-2",
    }));
    expect(await token()).toBe("ticket-2");
    expect(world.doors()).toHaveLength(2);
  });

  it("opens a view-only room read-only", async () => {
    world.answerWith((requestId) => ({
      type: "room.door.answer",
      requestId,
      ok: true,
      endpoint: "wss://spacer.example/api/spacer/v1/sync",
      access: "view",
      ticket: "ticket-1",
    }));

    expect(
      (await openDocumentRoom(world.host, "document", "d1", USER)).readOnly,
    ).toBe(true);
  });

  it("says a refusal as the door said it", async () => {
    world.answerWith((requestId) => ({
      type: "room.door.answer",
      requestId,
      ok: false,
      status: 403,
      message: "You do not have access to this document.",
    }));

    await expect(
      openDocumentRoom(world.host, "document", "d1", USER),
    ).rejects.toMatchObject({
      name: "DocumentRoomRefusal",
      status: 403,
      message: "You do not have access to this document.",
    });
  });

  it("leaves alone a door that refused for good at a renewal, and tells it once", async () => {
    const onRefused = vi.fn();
    const room = await openDocumentRoom(world.host, "document", "d1", USER, {
      onRefused,
    });
    const token = room.token as () => Promise<string>;
    await token();

    world.answerWith((requestId) => ({
      type: "room.door.answer",
      requestId,
      ok: false,
      status: 403,
      message: "No access.",
    }));
    await expect(token()).rejects.toBeInstanceOf(DocumentRoomRefusal);
    await expect(token()).rejects.toBeInstanceOf(DocumentRoomRefusal);

    expect(world.doors()).toHaveLength(2);
    expect(onRefused).toHaveBeenCalledTimes(1);
  });
});

describe("the room of a deck, a spreadsheet or a notebook, from the webview", () => {
  it.each(["deck", "spreadsheet", "notebook"] as const)(
    "answers what the %s's package joins with: one question, a ticket, the host's socket",
    async (kind) => {
      const room = await openDocumentRoom(world.host, kind, "i1", USER);

      expect(world.doors()).toHaveLength(1);
      expect(Object.keys(room).sort()).toEqual(
        ["WebSocket", "id", "readOnly", "token", "url", "user"].sort(),
      );
      expect(room.id).toBe("i1");
      expect(await (room.token as () => Promise<string>)()).toBe("ticket-1");
    },
  );

  it("refuses an answer that is not a room, naming the kind", async () => {
    world.answerWith((requestId) => ({
      type: "room.door.answer",
      requestId,
      ok: true,
      endpoint: "/api/spacer/v1/sync",
      access: "update",
      ticket: "ticket-1",
    }));

    await expect(
      openDocumentRoom(world.host, "deck", "i1", USER),
    ).rejects.toThrow("The extension did not answer a room for this deck.");
  });
});

describe("the room of a notebook, for its provider", () => {
  it("is the room's address, its token the host's ticket", async () => {
    const room = await openDocumentRoom(world.host, "notebook", "n1", USER);
    const address = notebookRoomAddress(room, "n1");

    expect(address).toEqual({
      url: "wss://spacer.example/api/spacer/v1/sync",
      id: "n1",
      token: room.token,
      readOnly: false,
    });
  });

  it("is refused to a provider that opens another notebook", async () => {
    const room = await openDocumentRoom(world.host, "notebook", "n1", USER);

    expect(() => notebookRoomAddress(room, "n2")).toThrow(
      "The room of the notebook n1 was asked for the notebook n2.",
    );
  });
});

describe("the room's socket, through the host", () => {
  const open = () => {
    const Socket = documentRoomSocket(world.host);
    const socket = new Socket(
      "wss://spacer.example/api/spacer/v1/sync/document/d1?token=ticket-1",
    );
    const opened = world.posted.at(-1) as { socketId: string };
    return { socket, socketId: opened.socketId };
  };

  it("opens with the ticket, and is open when the host says so", () => {
    const { socket, socketId } = open();
    const onopen = vi.fn();
    socket.onopen = onopen;

    expect(world.posted.at(-1)).toEqual({
      type: "room.ws.open",
      socketId,
      ticket: "ticket-1",
    });
    expect(socket.readyState).toBe(0);

    world.tell({ type: "room.ws.opened", socketId });
    expect(socket.readyState).toBe(1);
    expect(onopen).toHaveBeenCalledTimes(1);
  });

  it("sends frames as bytes of their own, and nothing before it is open", () => {
    const { socket, socketId } = open();
    socket.send(new Uint8Array([9]));
    expect(world.posted.at(-1)).toMatchObject({ type: "room.ws.open" });

    world.tell({ type: "room.ws.opened", socketId });
    const frame = new Uint8Array([1, 2, 3]);
    socket.send(frame.subarray(1));

    const sent = world.posted.at(-1) as { data: ArrayBuffer };
    expect(sent).toMatchObject({ type: "room.ws.send", socketId });
    expect(sent.data).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(sent.data)]).toEqual([2, 3]);
  });

  it("hands over the host's frames and the close code as it came", () => {
    const { socket, socketId } = open();
    const onmessage = vi.fn();
    const onclose = vi.fn();
    socket.onmessage = onmessage;
    socket.onclose = onclose;
    world.tell({ type: "room.ws.opened", socketId });

    const data = new Uint8Array([4, 5]).buffer;
    world.tell({ type: "room.ws.message", socketId, data });
    world.tell({ type: "room.ws.message", socketId: "another", data });
    expect(onmessage).toHaveBeenCalledTimes(1);
    expect(onmessage).toHaveBeenCalledWith({ data });

    world.tell({
      type: "room.ws.closed",
      socketId,
      code: 4009,
      reason: "open elsewhere",
    });
    expect(socket.readyState).toBe(3);
    expect(onclose).toHaveBeenCalledWith({
      code: 4009,
      reason: "open elsewhere",
    });
    // Nothing is left listening once it closed.
    expect(world.listeners.size).toBe(0);
  });

  it("tells the host when the room drops it, and stops listening", () => {
    const { socket, socketId } = open();
    world.tell({ type: "room.ws.opened", socketId });
    socket.onclose = null;

    socket.close(1000);

    expect(world.posted.at(-1)).toEqual({
      type: "room.ws.close",
      socketId,
      code: 1000,
    });
    expect(world.listeners.size).toBe(0);
  });
});
