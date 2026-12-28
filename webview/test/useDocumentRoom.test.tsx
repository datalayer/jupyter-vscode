/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of the document an editor shows, over stand-ins for the door
 * and the room: joined once for a document and a person, not again when
 * the extension repeats who the person is, left when the editor goes, and
 * a door that refuses said as what it said.
 */

import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({
  open: vi.fn(),
  join: vi.fn(),
  closed: [] as string[],
}));

vi.mock("../services/documentRoom", () => ({
  openDocumentRoom: world.open,
}));
vi.mock("@datalayer/loro-sync", () => ({ joinRoom: world.join }));
vi.mock(
  "@datalayer/primer-addons/lib/components/appearance/CollaboratorPalette",
  () => ({ collaboratorColor: (seed: string) => `color-of-${seed}` }),
);

import {
  useDocumentRoom,
  useDocumentRoomOptions,
} from "../hooks/useDocumentRoom";

const HOST = { post: () => undefined, listen: () => () => undefined };
const ADA = { id: "u1", name: "Ada" };

beforeEach(() => {
  world.closed = [];
  world.open
    .mockReset()
    .mockImplementation(
      async (_host: unknown, _kind: string, id: string, user: unknown) => ({
        url: "wss://spacer.example/api/spacer/v1/sync",
        id,
        user,
        readOnly: false,
        token: async () => "ticket-1",
      }),
    );
  world.join
    .mockReset()
    .mockImplementation((options: { id: string; kind: string }) => ({
      id: `${options.kind}-${options.id}`,
      close: () => world.closed.push(options.id),
    }));
});

describe("useDocumentRoom", () => {
  it("joins nothing for a document edited alone", () => {
    const { result } = renderHook(() => useDocumentRoom(HOST, undefined));

    expect(result.current).toBeUndefined();
    expect(world.open).not.toHaveBeenCalled();
  });

  it("joins once, with the person's colour, and not again when the person is said again", async () => {
    const { result, rerender, unmount } = renderHook(
      ({ user }) =>
        useDocumentRoom(HOST, { kind: "document", documentId: "d1", user }),
      { initialProps: { user: ADA } },
    );
    // The document is known at once; its room once the door answered.
    expect(result.current).toEqual({ id: "d1" });
    await waitFor(() => expect(result.current?.room?.id).toBe("document-d1"));
    expect(world.open.mock.calls[0][3]).toEqual({
      ...ADA,
      color: "color-of-u1",
    });

    rerender({ user: { ...ADA, name: "Ada L." } });
    await Promise.resolve();
    expect(world.open).toHaveBeenCalledTimes(1);
    expect(world.join).toHaveBeenCalledTimes(1);
    expect(world.closed).toEqual([]);

    unmount();
    expect(world.closed).toEqual(["d1"]);
  });

  it("joins again as another person, and leaves the first room", async () => {
    const { result, rerender } = renderHook(
      ({ user }) =>
        useDocumentRoom(HOST, { kind: "document", documentId: "d1", user }),
      { initialProps: { user: ADA } },
    );
    await waitFor(() => expect(result.current?.room).toBeDefined());

    rerender({ user: { id: "u2", name: "Grace" } });
    await waitFor(() => expect(world.join).toHaveBeenCalledTimes(2));
    expect(world.closed).toEqual(["d1"]);
  });

  it("says what the door said when it refused, at once or at a renewal", async () => {
    world.open.mockRejectedValueOnce(
      new Error("You do not have access to this document."),
    );
    const refused = renderHook(() =>
      useDocumentRoom(HOST, { kind: "document", documentId: "d1", user: ADA }),
    );
    await waitFor(() =>
      expect(refused.result.current).toEqual({
        id: "d1",
        error: "You do not have access to this document.",
      }),
    );
    expect(world.join).not.toHaveBeenCalled();

    const later = renderHook(() =>
      useDocumentRoom(HOST, { kind: "document", documentId: "d2", user: ADA }),
    );
    await waitFor(() => expect(later.result.current?.room).toBeDefined());
    const { onRefused } = world.open.mock.calls[1][4] as {
      onRefused: (refusal: Error) => void;
    };
    act(() => onRefused(new Error("Your access was taken away.")));
    await waitFor(() =>
      expect(later.result.current).toEqual({
        id: "d2",
        error: "Your access was taken away.",
      }),
    );
    expect(world.closed).toEqual(["d2"]);
  });
});

describe("useDocumentRoomOptions", () => {
  it.each(["deck", "spreadsheet", "notebook"] as const)(
    "asks the door of a %s once and joins nothing itself",
    async (kind) => {
      const { result, rerender } = renderHook(
        ({ user }) =>
          useDocumentRoomOptions(HOST, { kind, documentId: "i1", user }),
        { initialProps: { user: ADA } },
      );
      expect(result.current).toEqual({ id: "i1" });
      await waitFor(() => expect(result.current?.collaboration).toBeDefined());
      const first = result.current?.collaboration;
      expect(world.open.mock.calls[0][1]).toBe(kind);
      expect(first).toMatchObject({ id: "i1", readOnly: false });

      // A render, a new name: the same object, so the package joins nothing again.
      rerender({ user: { ...ADA, name: "Ada L." } });
      await Promise.resolve();
      expect(result.current?.collaboration).toBe(first);
      expect(world.open).toHaveBeenCalledTimes(1);
      expect(world.join).not.toHaveBeenCalled();
    },
  );

  it("asks another door for the same uid under another kind", async () => {
    const { result, rerender } = renderHook(
      ({ kind }: { kind: "deck" | "spreadsheet" }) =>
        useDocumentRoomOptions(HOST, { kind, documentId: "i1", user: ADA }),
      { initialProps: { kind: "deck" } },
    );
    await waitFor(() => expect(result.current?.collaboration).toBeDefined());
    rerender({ kind: "spreadsheet" });
    expect(result.current).toEqual({ id: "i1" });
    await waitFor(() => expect(world.open).toHaveBeenCalledTimes(2));
  });

  it("says a refusal in place of the item", async () => {
    world.open.mockRejectedValueOnce(
      new Error("You do not have access to this deck."),
    );
    const { result } = renderHook(() =>
      useDocumentRoomOptions(HOST, {
        kind: "deck",
        documentId: "i1",
        user: ADA,
      }),
    );
    await waitFor(() =>
      expect(result.current).toEqual({
        id: "i1",
        error: "You do not have access to this deck.",
      }),
    );
  });
});
