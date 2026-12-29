/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The `datalayer:` path of a space document: the uid before the file name,
 * since the editor joins the room it reads there; a cached path without it
 * is not reused.
 */

import { describe, expect, it } from "vitest";

import {
  documentPathOf,
  documentUidOfPath,
  isDocumentPathOf,
} from "../../services/documents/documentPath";

const UID = "01J0000000000000000000000A";

describe("a document's datalayer path", () => {
  it("puts the uid before the file name, under the space", () => {
    const path = documentPathOf("My Space", UID, "Plan", ".docs");
    expect(path).toBe(`My Space/${UID}/Plan.docs`);
    expect(documentUidOfPath(`/${path}`)).toBe(UID);
  });

  it("puts the uid first without a space", () => {
    expect(documentPathOf(undefined, UID, "Plan", ".docs")).toBe(
      `${UID}/Plan.docs`,
    );
  });

  it("keeps the uid in its segment when the name holds a slash", () => {
    const path = documentPathOf("Space", UID, "Q1/Q2", ".docs");
    expect(documentUidOfPath(path)).toBe(UID);
  });

  it("cleans the space name of what a URI path refuses", () => {
    expect(documentPathOf(' a:b<c>"d ', UID, "Plan", ".ipynb")).toBe(
      `a-b_c__d/${UID}/Plan.ipynb`,
    );
  });
});

describe("a cached document URI", () => {
  it("is reused when its path holds the document's uid", () => {
    expect(isDocumentPathOf(`/Space/${UID}/Plan.docs`, UID)).toBe(true);
  });

  it("is built again when cached without the uid", () => {
    // The space would be taken for the room.
    expect(documentUidOfPath("/Space/Plan.docs")).toBe("Space");
    expect(isDocumentPathOf("/Space/Plan.docs", UID)).toBe(false);
  });

  it("is built again when it names another document", () => {
    expect(
      isDocumentPathOf("/Space/01J0000000000000000000000B/Plan.docs", UID),
    ).toBe(false);
  });

  it("names no room when the path is a file name alone", () => {
    expect(documentUidOfPath("/Plan.docs")).toBeUndefined();
    expect(isDocumentPathOf("/Plan.docs", UID)).toBe(false);
  });
});
