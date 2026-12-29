/// <reference types="vitest/globals" />

/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The notebook's toolbar and its room: in a room the people of the
 * notebook (the notebook package's own `NotebookCollaborators`, given the
 * notebook's id, the person listed too) come just before the Share button,
 * at the right edge, and a press on Share asks the extension for the
 * Share panel; outside a room the toolbar shows neither.
 */

// The module asks VS Code for its API when it loads: here it is its
// context alone, which the toolbar reads its handler from.
vi.mock("../services/messageHandler", async () => {
  const { createContext } = await import("react");
  return { MessageHandlerContext: createContext(undefined) };
});
// The notebook package is the editor itself: here, its store without a
// notebook and a stand-in for its people.
vi.mock("@datalayer/jupyter-react", async () => {
  const { createContext, createElement, useContext } = await import("react");
  const NotebookCollaboratorsSelfContext = createContext(false);
  return {
    notebookStore: {
      getState: () => ({ notebooks: new Map() }),
      subscribe: () => () => undefined,
    },
    NotebookCollaboratorsSelfContext,
    NotebookCollaborators: (props: {
      notebookId: string;
      size?: number;
      max?: number;
    }) =>
      createElement("span", {
        "data-testid": "people",
        "data-notebook": props.notebookId,
        "data-max": props.max,
        // Whether the person is listed too, as the package reads it.
        "data-self": String(useContext(NotebookCollaboratorsSelfContext)),
      }),
  };
});

import { fireEvent, render } from "@testing-library/react";
import React from "react";

import { NotebookToolbar } from "../notebook/NotebookToolbar";
import {
  type MessageHandler,
  MessageHandlerContext,
} from "../services/messageHandler";

// cspell:ignore vscpp vscppf
// A transform that reads the extension's tsconfig compiles JSX to its
// `vscpp` and `vscppf` factories, which the webview's bundle never uses:
// they are React's.
vi.stubGlobal("vscpp", React.createElement);
vi.stubGlobal("vscppf", React.Fragment);

/**
 * The toolbar over a handler that records what the extension is sent.
 *
 * @param inRoom - Whether the notebook is edited in its room.
 *
 * @returns The page and the handler's `send`.
 */
function shown(inRoom: boolean): {
  container: HTMLElement;
  send: ReturnType<typeof vi.fn>;
} {
  const send = vi.fn();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  const { container } = render(
    <MessageHandlerContext.Provider
      value={{ send } as unknown as MessageHandler}
    >
      <NotebookToolbar notebookId="nb-1" isDatalayerNotebook inRoom={inRoom} />
    </MessageHandlerContext.Provider>,
  );
  return { container, send };
}

describe("NotebookToolbar in a room", () => {
  it("shows the people of the notebook just before Share, at the right edge", () => {
    const { container } = shown(true);
    const group = container.querySelector(
      '[data-testid="notebook-room-people"]',
    );
    expect(group).not.toBeNull();
    const [people, share] = Array.from(group!.children);
    expect(people?.getAttribute("data-testid")).toBe("people");
    expect(people?.getAttribute("data-notebook")).toBe("nb-1");
    // The person is in the stack too: it is there before anybody else comes.
    expect(people?.getAttribute("data-self")).toBe("true");
    expect(share?.getAttribute("data-testid")).toBe("share-button");
    // Nothing of the toolbar comes after the group.
    expect(group!.nextElementSibling).toBeNull();
  });

  it("asks the extension for the Share panel at a press", () => {
    const { container, send } = shown(true);
    fireEvent.click(container.querySelector('[data-testid="share-button"]')!);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ type: "share" });
  });

  it("shows neither outside a room", () => {
    const { container } = shown(false);
    expect(container.querySelector('[data-testid="people"]')).toBeNull();
    expect(container.querySelector('[data-testid="share-button"]')).toBeNull();
  });
});
