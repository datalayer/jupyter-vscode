/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * What the Share panel is opened on: the item or the space a row or an
 * address names, where its sharing is read, and which of the page's
 * requests the extension signs.
 */

import { describe, expect, it } from "vitest";

import {
  HOST_SIGNED_TOKEN,
  hostSigns,
  sharePageMessageOf,
  shareRequestUrl,
  shareTargetOfPath,
  shareTargetOfRow,
  withoutHostSigned,
} from "../../ui/share/shareTarget";

const SERVICES = {
  spacerUrl: "https://spacer.example",
  iamUrl: "https://iam.example/",
};

describe("where the sharing of something is read and changed", () => {
  it("is the route of its kind: a spreadsheet is shared as a document is", () => {
    const at = (kind: Parameters<typeof shareRequestUrl>[1]["kind"]) =>
      shareRequestUrl("https://spacer.example/", { kind, uid: "01X" });

    expect(at("notebook")).toBe(
      "https://spacer.example/api/spacer/v1/notebooks/01X/sharing",
    );
    expect(at("deck")).toBe(
      "https://spacer.example/api/spacer/v1/decks/01X/sharing",
    );
    expect(at("document")).toBe(
      "https://spacer.example/api/spacer/v1/lexicals/01X/sharing",
    );
    expect(at("spreadsheet")).toBe(
      "https://spacer.example/api/spacer/v1/lexicals/01X/sharing",
    );
    expect(at("board")).toBe(
      "https://spacer.example/api/spacer/v1/boards/01X/sharing",
    );
    expect(at("space")).toBe(
      "https://spacer.example/api/spacer/v1/spaces/01X/sharing",
    );
  });
});

describe("what a Datalayer address shares", () => {
  it("is the item it names, its kind said by the name's extension", () => {
    expect(
      shareTargetOfPath("datalayer", "/My Space/01NB/Analysis.ipynb"),
    ).toEqual({ kind: "notebook", uid: "01NB", name: "Analysis" });
    expect(shareTargetOfPath("datalayer", "/01DOC/Notes.docs")).toEqual({
      kind: "document",
      uid: "01DOC",
      name: "Notes",
    });
    expect(
      shareTargetOfPath("datalayer", "/My Space/01DECK/Roadmap.deck"),
    ).toEqual({ kind: "deck", uid: "01DECK", name: "Roadmap" });
    expect(
      shareTargetOfPath("datalayer", "/My Space/01CELLS/Budget.cells"),
    ).toEqual({ kind: "spreadsheet", uid: "01CELLS", name: "Budget" });
  });

  it("is nothing for a file of the workspace or another address", () => {
    expect(shareTargetOfPath("file", "/My Space/01NB/a.ipynb")).toBeUndefined();
    expect(shareTargetOfPath("datalayer", "/a.ipynb")).toBeUndefined();
    expect(shareTargetOfPath("datalayer", "/s/01/readme.md")).toBeUndefined();
    expect(shareTargetOfPath("datalayer", "/a/b/c/d.deck")).toBeUndefined();
  });
});

describe("what a row of the Spaces view shares", () => {
  it("is its item, by uid", () => {
    expect(
      shareTargetOfRow({
        data: { type: "deck", document: { uid: "01DECK", name: "Roadmap" } },
      }),
    ).toEqual({ kind: "deck", uid: "01DECK", name: "Roadmap" });
  });

  it("is its space, for a space's row", () => {
    expect(
      shareTargetOfRow({
        data: {
          type: "space",
          space: { uid: "01SPACE", name: "Growth" },
          document: { uid: "01OTHER", name: "Not this" },
        },
      }),
    ).toEqual({ kind: "space", uid: "01SPACE", name: "Growth" });
  });

  it("is nothing for any other row, or one with no uid", () => {
    expect(shareTargetOfRow(undefined)).toBeUndefined();
    expect(shareTargetOfRow({ data: { type: "folder" } })).toBeUndefined();
    expect(
      shareTargetOfRow({ data: { type: "notebook", document: { name: "x" } } }),
    ).toBeUndefined();
  });
});

describe("the requests the extension signs", () => {
  const DECK = { kind: "deck", uid: "01X" } as const;
  const signs = (
    method: string,
    url: string,
    target = DECK as undefined | typeof DECK,
  ) => hostSigns({ url, method }, SERVICES, target);
  const SHARING = "https://spacer.example/api/spacer/v1/decks/01X/sharing";

  it("are the sharing of the item shown, read and changed, over HTTPS", () => {
    expect(signs("GET", SHARING)).toBe(true);
    expect(signs("put", SHARING)).toBe(true);
    expect(signs("POST", `${SHARING}/links`)).toBe(true);
    expect(signs("DELETE", `${SHARING}/invites/01INVITE`)).toBe(true);
  });

  it("are not the sharing of another item, nor of any item when none is shown", () => {
    expect(
      signs("GET", "https://spacer.example/api/spacer/v1/decks/01Y/sharing"),
    ).toBe(false);
    expect(
      signs(
        "PUT",
        "https://spacer.example/api/spacer/v1/notebooks/01X/sharing",
      ),
    ).toBe(false);
    expect(
      signs("GET", "https://spacer.example/api/spacer/v1/decks/01XX/sharing"),
    ).toBe(false);
    expect(signs("GET", `${SHARING}s`)).toBe(false);
    expect(signs("GET", `${SHARING}/links/a/b`)).toBe(false);
    // Asked directly: an undefined argument would take the helper's default.
    expect(
      hostSigns({ url: SHARING, method: "GET" }, SERVICES, undefined),
    ).toBe(false);
  });

  it("are the panel's reads of IAM, each by its own method", () => {
    const iam = "https://iam.example/api/iam/v1";
    expect(signs("GET", `${iam}/whoami`)).toBe(true);
    expect(signs("GET", `${iam}/principals/shareable`)).toBe(true);
    expect(signs("POST", `${iam}/principals/search`)).toBe(true);
    expect(signs("POST", `${iam}/users/bulk`)).toBe(true);
    expect(signs("GET", `${iam}/teams/01TEAM`)).toBe(true);
    // Read without an item shown too: who the person is.
    expect(signs("GET", `${iam}/whoami`, undefined)).toBe(true);
  });

  it("are no change of IAM: a read's route by another method is not signed", () => {
    const iam = "https://iam.example/api/iam/v1";
    for (const method of ["DELETE", "PATCH", "PUT", "POST"]) {
      expect(signs(method, `${iam}/teams/01TEAM`)).toBe(false);
      expect(signs(method, `${iam}/whoami`)).toBe(false);
    }
    expect(signs("DELETE", `${iam}/users/bulk`)).toBe(false);
    expect(signs("GET", `${iam}/principals/search`)).toBe(false);
  });

  it("are no other: another host, another service's routes, plain HTTP", () => {
    expect(
      signs("GET", "https://evil.example/api/spacer/v1/decks/01X/sharing"),
    ).toBe(false);
    expect(
      signs(
        "GET",
        "https://spacer.example.evil.io/api/spacer/v1/decks/01X/sharing",
      ),
    ).toBe(false);
    expect(signs("GET", "https://spacer.example/elsewhere")).toBe(false);
    // Spacer's and IAM's other routes: the page has no use of them.
    expect(signs("GET", "https://spacer.example/api/spacer/v1/decks/01X")).toBe(
      false,
    );
    expect(signs("GET", "https://iam.example/api/iam/v1/api-keys")).toBe(false);
    expect(signs("GET", "https://iam.example/api/iam/v1/whoami/x")).toBe(false);
    expect(
      signs("GET", "https://iam.example/api/iam/v1/teams/01T/members/01U"),
    ).toBe(false);
    // The sharing route asked of IAM's host, IAM's read asked of Spacer's.
    expect(
      signs("GET", "https://iam.example/api/spacer/v1/decks/01X/sharing"),
    ).toBe(false);
    expect(signs("GET", "https://spacer.example/api/iam/v1/whoami")).toBe(
      false,
    );
    expect(
      signs("GET", "http://spacer.example/api/spacer/v1/decks/01X/sharing"),
    ).toBe(false);
    expect(signs("GET", "not an address")).toBe(false);
  });
});

describe("the stand-in the page's stores hold for a token", () => {
  it("is dropped from a request, whatever the header's case", () => {
    expect(
      withoutHostSigned({
        authorization: `Bearer ${HOST_SIGNED_TOKEN}`,
        accept: "application/json",
      }),
    ).toEqual({ accept: "application/json" });
    expect(
      withoutHostSigned({ Authorization: `Bearer ${HOST_SIGNED_TOKEN}` }),
    ).toEqual({});
  });

  it("leaves any other header as it is", () => {
    const headers = { Authorization: "Bearer a-real-token", "X-Other": "1" };
    expect(withoutHostSigned(headers)).toEqual(headers);
  });
});

describe("the page's messages", () => {
  it("are read, and anything else dropped", () => {
    expect(sharePageMessageOf({ type: "ready" })).toEqual({ type: "ready" });
    expect(sharePageMessageOf({ type: "close" })).toEqual({ type: "close" });
    expect(sharePageMessageOf({ type: "net.fetch.request" })).toBeUndefined();
    expect(sharePageMessageOf(null)).toBeUndefined();
  });
});
