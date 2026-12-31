/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The home page's *New* button: its main part creates a document, its menu
 * offers a notebook, a spreadsheet or a deck in that order and creates the
 * one picked, each sent to the host as a `new` message.
 */

import { ThemeProvider } from "@primer/react";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";

import type { HomePageMessage } from "../../src/ui/home/homeSnapshot";
import { NewArtifactButton } from "../home/NewArtifactButton";

// cspell:ignore vscpp vscppf
// The tests compile JSX with the extension's `vscpp` and `vscppf`
// factories, which the webview's bundle never uses: React's own here.
vi.stubGlobal("vscpp", React.createElement);
vi.stubGlobal("vscppf", React.Fragment);

// jsdom has no media queries, which Primer's menu asks of the window.
vi.stubGlobal("matchMedia", (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
}));

// jsdom has no constructed style sheets, which Primer's components ask of
// their shadow root.
for (const root of [Document.prototype, ShadowRoot.prototype]) {
  if (!("adoptedStyleSheets" in root)) {
    Object.defineProperty(root, "adoptedStyleSheets", {
      configurable: true,
      get: () => [],
      set: () => undefined,
    });
  }
}

describe("NewArtifactButton", () => {
  it("creates a document, and from its menu a notebook, a spreadsheet, a deck or a board, in that order", () => {
    const post = vi.fn<(message: HomePageMessage) => void>();
    render(
      <ThemeProvider>
        <NewArtifactButton post={post} />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "New document" }));
    expect(post).toHaveBeenLastCalledWith({
      type: "new",
      artifact: "document",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Create another kind" }),
    );
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual([
      "New document",
      "New notebook",
      "New spreadsheet",
      "New deck",
      "New board",
    ]);
    fireEvent.click(items[3]);
    expect(post).toHaveBeenLastCalledWith({ type: "new", artifact: "deck" });
    fireEvent.click(
      screen.getByRole("button", { name: "Create another kind" }),
    );
    fireEvent.click(screen.getAllByRole("menuitemradio")[4]);
    expect(post).toHaveBeenLastCalledWith({ type: "new", artifact: "board" });
  });
});
