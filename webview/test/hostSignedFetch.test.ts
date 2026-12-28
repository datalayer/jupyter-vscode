/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share page's requests: none carries the stand-in its stores hold
 * for a token, so the extension signs them.
 */

import { describe, expect, it, vi } from "vitest";

import { HOST_SIGNED_TOKEN } from "../../src/ui/share/shareTarget";
import { hostSignedFetch } from "../share/hostSigned";

const sent = () => {
  const send = vi.fn(async (_input: unknown, _init?: RequestInit) =>
    Response.json({}),
  );
  return { send, fetch: hostSignedFetch(send as unknown as typeof fetch) };
};

describe("a request of the Share page", () => {
  it("leaves without the stand-in, its other headers and its body kept", async () => {
    const { send, fetch } = sent();
    await fetch("https://spacer.example/api/spacer/v1/decks/01X/sharing", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${HOST_SIGNED_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });

    expect(send).toHaveBeenCalledTimes(1);
    const init = send.mock.calls[0]?.[1];
    expect(init?.headers).toEqual({ "content-type": "application/json" });
    expect(init?.method).toBe("PUT");
    expect(init?.body).toBe("{}");
    expect(JSON.stringify(init)).not.toContain(HOST_SIGNED_TOKEN);
  });

  it("keeps a header that is not the stand-in, and sends one with no header", async () => {
    const { send, fetch } = sent();
    await fetch("https://other.example/x", {
      headers: { Authorization: "Bearer something-else" },
    });
    await fetch("https://other.example/y");

    expect(send.mock.calls[0]?.[1]?.headers).toEqual({
      authorization: "Bearer something-else",
    });
    expect(send.mock.calls[1]?.[1]?.headers).toEqual({});
  });
});
