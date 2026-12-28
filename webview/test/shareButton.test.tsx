/// <reference types="vitest/globals" />

/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share button of the editors' headers: it says "Share", a press asks
 * the page's host once, and what the page posts is the one message every
 * editor's host answers with the Share panel.
 */

import { fireEvent, render } from "@testing-library/react";
import React from "react";

import { SHARE_MESSAGE, ShareButton } from "../components/ShareButton";

// cspell:ignore vscpp vscppf
// A transform that reads the extension's tsconfig compiles JSX to its
// `vscpp` and `vscppf` factories, which the webview's bundle never uses:
// they are React's.
vi.stubGlobal("vscpp", React.createElement);
vi.stubGlobal("vscppf", React.Fragment);

describe("ShareButton", () => {
  it("says Share and asks the host at each press", () => {
    const onShare = vi.fn();
    const { getByTestId } = render(<ShareButton onShare={onShare} />);
    const button = getByTestId("share-button");
    expect(button.textContent).toBe("Share");
    expect(onShare).not.toHaveBeenCalled();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onShare).toHaveBeenCalledTimes(2);
  });

  it("posts the message the file editors' host already answers", () => {
    expect(SHARE_MESSAGE).toEqual({ type: "share" });
  });
});
