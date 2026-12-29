/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * A session's chat title bar: its sharing read once when the session is
 * shown, its members drawn from that read, its Share opening the dialog
 * without asking again, a change saved drawn from what was saved (no read
 * again), a refused change read once more, read only for somebody it is
 * shared with, nothing for a new conversation.
 */

import type { SessionInfo } from "@datalayer/agent-runtimes/lib/portable/sessionInfo";
import { ThemeProvider } from "@primer/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";

import {
  type SessionSharing,
  sessionSharingOf,
  type SessionSharingRead,
} from "../../src/chat/sessionSharing";
import {
  type SessionSharingApi,
  useSessionChatHeader,
} from "../agentChat/sessionChatHeader";

const ADDRESS = "01HZY7N3Q2K8R5T6V9W0X1A2B3:01HZY7P4R6S8T0V2W4X6Y8Z0A2";

const READ: SessionSharingRead = {
  ok: true,
  sharing: sessionSharingOf({
    access: { view: { userUids: ["u-reader"] }, execute: {} },
  }),
  opener: "u-opener",
  collaborators: [
    { kind: "user", uid: "u-reader", level: "execute" },
    { kind: "user", uid: "u-other", level: "execute" },
  ],
  everyone: false,
  mayShare: true,
  names: { "u-opener": "Ada", "u-reader": "Reader", "u-other": "Other" },
  me: "u-opener",
};

// cspell:ignore vscpp vscppf
// The tests compile JSX with the extension's `vscpp` and `vscppf`
// factories, which the webview's bundle never uses.
vi.stubGlobal("vscpp", React.createElement);
vi.stubGlobal("vscppf", React.Fragment);
// Primer's tooltips apply the popover polyfill, which adds its styles to
// the document's adopted style sheets: jsdom has none.
Object.defineProperty(document, "adoptedStyleSheets", {
  value: [],
  writable: true,
  configurable: true,
});
// Primer's dialog watches its overflow; jsdom has no ResizeObserver.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);

function Harness({
  api,
  address,
}: {
  api: SessionSharingApi;
  address: string;
}): React.JSX.Element {
  const { header, dialog } = useSessionChatHeader(api, address, "A session");
  return (
    <ThemeProvider>
      <div data-testid="header">
        {header === null
          ? "none"
          : header.loading
            ? "loading"
            : header.members.map((m) => `${m.name}:${m.role}`).join("|")}
      </div>
      <div data-testid="title">{header?.title}</div>
      {header?.rename ? (
        <button type="button" onClick={() => void header.rename?.(" New ")}>
          rename
        </button>
      ) : null}
      {header ? (
        <button type="button" onClick={() => void header.loadInfo()}>
          info
        </button>
      ) : null}
      {header?.actions}
      {dialog}
    </ThemeProvider>
  );
}

function apiOf(
  read: SessionSharingRead,
  save: (sharing: SessionSharing) => Promise<void> = async () => undefined,
) {
  const api = {
    read: vi.fn(async (_address: string) => read),
    save: vi.fn(async (_address: string, sharing: SessionSharing) =>
      save(sharing),
    ),
    info: vi.fn(
      async (_address: string) => ({ turns: 2 }) as unknown as SessionInfo,
    ),
    rename: vi.fn(async (_address: string, title: string) => title.trim()),
  };
  return api;
}

describe("a session’s chat title bar", () => {
  it("reads once, and draws its person then whom it is shared with", async () => {
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId("header").textContent).toBe(
        "Ada:Opened it|Reader:Read",
      ),
    );
    expect(api.read).toHaveBeenCalledTimes(1);
    expect(api.read).toHaveBeenCalledWith(ADDRESS);
  });

  it("draws nothing and asks nothing for a new conversation", () => {
    const api = apiOf(READ);
    render(<Harness api={api} address="" />);
    expect(screen.getByTestId("header").textContent).toBe("none");
    expect(api.read).not.toHaveBeenCalled();
  });

  it("opens Share on that read, and draws a change saved without reading again", async () => {
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId("header").textContent).not.toBe("loading"),
    );
    fireEvent.click(screen.getByRole("button", { name: /share/i }));
    const select = await screen.findByLabelText("What Other does in it");
    fireEvent.change(select, { target: { value: "execute" } });
    await waitFor(() =>
      expect(screen.getByTestId("header").textContent).toBe(
        "Ada:Opened it|Other:Read and write|Reader:Read",
      ),
    );
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(api.save.mock.calls[0][1].access.execute.userUids).toEqual([
      "u-other",
    ]);
    expect(api.read).toHaveBeenCalledTimes(1);
  });

  it("says a refused change, and reads once more", async () => {
    const api = apiOf(READ, async () => {
      throw new Error("Beyond the agent’s sharing.");
    });
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId("header").textContent).not.toBe("loading"),
    );
    fireEvent.click(screen.getByRole("button", { name: /share/i }));
    fireEvent.change(await screen.findByLabelText("What Other does in it"), {
      target: { value: "view" },
    });
    expect(await screen.findByText("Beyond the agent’s sharing.")).toBeTruthy();
    expect(api.read).toHaveBeenCalledTimes(2);
  });

  it("is read only for somebody it is shared with", async () => {
    const api = apiOf({ ...READ, mayShare: false });
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId("header").textContent).not.toBe("loading"),
    );
    fireEvent.click(screen.getByRole("button", { name: /share/i }));
    await screen.findByText("Reader");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("draws its title, renamed in place by its person alone", async () => {
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    expect(screen.getByTestId("title").textContent).toBe("A session");
    fireEvent.click(await screen.findByRole("button", { name: "rename" }));
    await waitFor(() =>
      expect(screen.getByTestId("title").textContent).toBe("New"),
    );
    expect(api.rename).toHaveBeenCalledWith(ADDRESS, " New ");
    expect(api.read).toHaveBeenCalledTimes(1);
  });

  it("offers no rename to anybody else", async () => {
    const api = apiOf({ ...READ, me: "u-reader" });
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId("header").textContent).not.toBe("loading"),
    );
    expect(screen.queryByRole("button", { name: "rename" })).toBeNull();
  });

  it("reads its information only when it is opened", async () => {
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId("header").textContent).not.toBe("loading"),
    );
    expect(api.info).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "info" }));
    expect(api.info).toHaveBeenCalledTimes(1);
    expect(api.info).toHaveBeenCalledWith(ADDRESS);
  });
});
