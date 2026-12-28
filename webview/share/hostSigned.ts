/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share page's requests, signed by the extension.
 *
 * Core's sharing components make their requests themselves, with the
 * token of the IAM store. This page holds no token: its stores are given
 * `HOST_SIGNED_TOKEN`, and the header made from it is dropped here before
 * a request leaves through the network bridge; the extension then signs
 * the request with the person's token when it goes to Spacer or to IAM,
 * and sends any other as it is.
 *
 * @module webview/share/hostSigned
 */

import { withoutHostSigned } from "../../src/ui/share/shareTarget";

/**
 * Wraps a `fetch` so that no request carries the page's stand-in for a
 * token.
 *
 * @param send - The `fetch` requests leave through: the network bridge's.
 *
 * @returns The `fetch` the page uses.
 */
export function hostSignedFetch(send: typeof fetch): typeof fetch {
  return (input, init) => {
    const given =
      init?.headers ?? (input instanceof Request ? input.headers : undefined);
    const headers = withoutHostSigned(
      Object.fromEntries(new Headers(given).entries()),
    );
    return send(input, { ...init, headers });
  };
}
