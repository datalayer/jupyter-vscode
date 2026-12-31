/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The group every editor's header ends with (`components/RoomPeople`): the
 * people of the room, then Share, and the same sizes for all.
 */

import { fireEvent, render } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";

import {
  ROOM_AVATAR_MAX,
  ROOM_AVATAR_SIZE,
  ROOM_PEOPLE_WIDTH,
  RoomPeople,
} from "../components/RoomPeople";

// cspell:ignore vscpp vscppf

// `vscpp` and `vscppf` factories, which the webview's bundle never uses:
// they are React's.
vi.stubGlobal("vscpp", React.createElement);
vi.stubGlobal("vscppf", React.Fragment);

describe("RoomPeople", () => {
  it("draws the people first, Share just after them, nothing behind", () => {
    const { container } = render(
      <RoomPeople testId="document-room" onShare={() => undefined}>
        <span data-testid="people" />
      </RoomPeople>,
    );
    const group = container.querySelector('[data-testid="document-room"]');
    expect(group?.hasAttribute("data-room-people")).toBe(true);
    expect(
      Array.from(group!.children).map((child) =>
        child.getAttribute("data-testid"),
      ),
    ).toEqual(["people", "share-button"]);
  });

  it("asks for the Share panel at a press", () => {
    const onShare = vi.fn();
    const { container } = render(
      <RoomPeople testId="notebook-room-people" onShare={onShare}>
        <span />
      </RoomPeople>,
    );
    fireEvent.click(container.querySelector('[data-testid="share-button"]')!);
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it("has the faces of the packages' own headers: 24 pixels, five at most", () => {
    expect(ROOM_AVATAR_SIZE).toBe(24);
    expect(ROOM_AVATAR_MAX).toBe(5);
    // Five faces, their "+N" and the Share button fit the width a toolbar keeps.
    expect(ROOM_PEOPLE_WIDTH).toBeGreaterThanOrEqual(
      (ROOM_AVATAR_MAX + 1) * ROOM_AVATAR_SIZE + 80,
    );
  });
});
