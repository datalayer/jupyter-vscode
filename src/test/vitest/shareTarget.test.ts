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
  it("are those to Spacer and to IAM, over HTTPS", () => {
    expect(
      hostSigns(
        "https://spacer.example/api/spacer/v1/decks/01X/sharing/links",
        SERVICES,
      ),
    ).toBe(true);
    expect(
      hostSigns("https://iam.example/api/iam/v1/principals/search", SERVICES),
    ).toBe(true);
  });

  it("are no other: another host, another service's routes, plain HTTP", () => {
    expect(
      hostSigns(
        "https://evil.example/api/spacer/v1/decks/01X/sharing",
        SERVICES,
      ),
    ).toBe(false);
    expect(
      hostSigns("https://spacer.example.evil.io/api/spacer/v1/x", SERVICES),
    ).toBe(false);
    expect(hostSigns("https://spacer.example/elsewhere", SERVICES)).toBe(false);
    // Spacer's and IAM's other routes: the page has no use of them.
    expect(
      hostSigns("https://spacer.example/api/spacer/v1/spaces/01X", SERVICES),
    ).toBe(false);
    expect(
      hostSigns("https://spacer.example/api/spacer/v1/decks/01X", SERVICES),
    ).toBe(false);
    expect(hostSigns("https://iam.example/api/iam/v1/api-keys", SERVICES)).toBe(
      false,
    );
    expect(hostSigns("https://iam.example/api/iam/v1/whoami/x", SERVICES)).toBe(
      false,
    );
    expect(
      hostSigns(
        "http://spacer.example/api/spacer/v1/decks/01X/sharing",
        SERVICES,
      ),
    ).toBe(false);
    expect(hostSigns("not an address", SERVICES)).toBe(false);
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
