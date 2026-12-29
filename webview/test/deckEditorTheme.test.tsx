/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

import { act, render, renderHook } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// cspell:ignore vscpp vscppf
// The root tsconfig compiles JSX under vitest with the extension host's
// `vscpp` and `vscppf` factories, which the webview's bundle never uses:
// React's stand in for them here.
vi.stubGlobal("vscpp", React.createElement);
vi.stubGlobal("vscppf", React.Fragment);

const asked = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const page = vi.hoisted(() => ({
  host: undefined as undefined | { useTheme: () => unknown },
  worn: [] as unknown[],
  // Who the deck's people list as the person, at each draw of the editor.
  self: [] as unknown[],
}));
const decks = vi.hoisted(() => ({
  self: undefined as undefined | React.Context<unknown>,
}));
// The deck's room as the page stands with it: none, unless a test joins one.
const joined = vi.hoisted(() => ({ room: undefined as unknown }));
vi.mock("@datalayer/decks", () => ({
  // The deck editor stands in as the engine does: it asks its host's theme.
  DeckEditor: () => {
    page.worn.push(page.host?.useTheme());
    page.self.push(decks.self ? React.useContext(decks.self) : undefined);
    return null;
  },
  DecksHostProvider: ({
    host,
    children,
  }: {
    host: { useTheme: () => unknown };
    children: unknown;
  }) => {
    page.host = host;
    return children;
  },
  YAML_SPEC_TEXT: {},
  useDeckThemeOverride: () => asked.value,
}));
vi.mock("@datalayer/decks/plugin", () => ({
  DecksToolbarPlugin: {},
  useContributedDeckComponents: () => undefined,
  useDeckToolbarItems: () => [],
}));
vi.mock("@datalayer/decks/collab", async () => {
  const { createContext } = await import("react");
  decks.self = createContext<unknown>(null);
  return { DeckSelfContext: decks.self };
});
vi.mock("../files/FileRoom", async (actual) => ({
  ...(await actual<typeof import("../files/FileRoom")>()),
  useFileRoom: () => joined.room,
}));
vi.mock("@datalayer/decks/plugin/design-svg", () => ({
  DecksDesignSvgPlugin: {},
}));
vi.mock("@datalayer/reactor", () => ({ buildReactorFromPlugins: () => ({}) }));
vi.mock("@datalayer/reactor/react", () => ({ useReactor: () => undefined }));
vi.mock("@datalayer/primer-addons", () => ({
  Box: ({ children }: { children?: unknown }) => children ?? null,
  CenteredSpinner: () => null,
}));
vi.mock("../theme/PrimerVSCodeTheme", () => ({
  PrimerVSCodeTheme: ({ children }: { children?: unknown }) => children ?? null,
}));
vi.mock("../deck/deckText", () => ({
  deckOfText: () => ({ spec: { deck: {}, slides: [] } }),
  textOfDeck: () => "",
}));

import { DeckFileEditor, useEditorDeckTheme } from "../deck/DeckFileEditor";

describe("the theme a deck wears in the editor", () => {
  afterEach(() => {
    asked.value = {};
  });

  it("is the editor's own when the deck asks for none", () => {
    const { result } = renderHook(() => useEditorDeckTheme());
    expect(result.current.theme).toBe("vscode");
  });

  it("is the one a deck asked for", () => {
    asked.value = { variant: "ivory", colorMode: "light" };
    const { result } = renderHook(() => useEditorDeckTheme());
    expect(result.current).toEqual({ theme: "ivory", colorMode: "light" });
  });
});

describe("the deck editor's page", () => {
  const says = (data: unknown): void => {
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data }));
    });
  };
  const worn = (): unknown => page.worn[page.worn.length - 1];
  const open = (): void => {
    document.body.className = "vscode-light";
    vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: () => undefined }));
    render(React.createElement(DeckFileEditor));
    says({ type: "load", fileName: "a.deck", text: "slides: []" });
  };

  afterEach(() => {
    asked.value = {};
    page.worn = [];
    page.host = undefined;
    document.body.className = "";
  });

  it("gives the deck the editor's color mode, and follows it when it changes", () => {
    open();
    expect(worn()).toEqual({ theme: "vscode", colorMode: "light" });
    says({ type: "theme-changed", theme: "dark" });
    expect(worn()).toEqual({ theme: "vscode", colorMode: "dark" });
  });

  it("keeps a deck's own color mode when the editor's changes", () => {
    asked.value = { variant: "ivory", colorMode: "light" };
    open();
    expect(worn()).toEqual({ theme: "ivory", colorMode: "light" });
    says({ type: "theme-changed", theme: "dark" });
    expect(worn()).toEqual({ theme: "ivory", colorMode: "light" });
  });
});

describe("the person in the deck's people", () => {
  const open = (): void => {
    document.body.className = "vscode-light";
    vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: () => undefined }));
    render(React.createElement(DeckFileEditor));
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "load", fileName: "a.deck", text: "slides: []" },
        }),
      );
    });
  };
  const last = (): unknown => page.self[page.self.length - 1];

  afterEach(() => {
    joined.room = undefined;
    page.self = [];
    page.worn = [];
    page.host = undefined;
    document.body.className = "";
  });

  it("is the room's user in a joined room: listed first, before anybody comes", () => {
    const user = { id: "u-1", name: "Ada", color: "#0969da" };
    joined.room = {
      id: "deck-1",
      collaboration: { url: "wss://rooms.test", id: "deck-1", user },
    };
    open();
    expect(page.self.length).toBeGreaterThan(0);
    expect(last()).toBe(user);
  });

  it("is nobody for a deck of the workspace, with no room", () => {
    open();
    expect(page.self.length).toBeGreaterThan(0);
    expect(last()).toBeNull();
  });
});
