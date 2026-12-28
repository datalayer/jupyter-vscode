/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * What the Share panel is opened on, and what its page and the extension
 * say to each other.
 *
 * The panel is core's own (`ShareAccessComponent`, the one of the web
 * application): who a notebook, a document, a deck, a spreadsheet or a
 * space is shared with, at which level, an invitation by email and
 * view-only links. Spacer answers who may change the sharing; the panel is
 * read-only for anybody else.
 *
 * The page holds no token: its requests go through the extension
 * (`bridges/agentChatNetworkBridge`), which signs the ones to Spacer and
 * to IAM with the person's token and no other ({@link hostSigns}). The
 * page's stores are given {@link HOST_SIGNED_TOKEN} where core's
 * components expect a token; the page drops the header it makes before a
 * request leaves.
 *
 * Pure: no `vscode`, no React — the page imports it too.
 *
 * @module ui/share/shareTarget
 */

/** What can be shared. */
export const SHARE_KINDS = [
  "notebook",
  "document",
  "deck",
  "spreadsheet",
  "space",
] as const;

/** The kind of what is shared. */
export type ShareKind = (typeof SHARE_KINDS)[number];

/** What the panel is opened on. */
export interface ShareTarget {
  /** Its kind. */
  kind: ShareKind;
  /** Its uid. */
  uid: string;
  /** Its name, said in the panel's title. */
  name: string;
}

/** What the panel calls each kind. */
export const SHARE_LABELS: Record<ShareKind, string> = {
  notebook: "Notebook",
  document: "Document",
  deck: "Deck",
  spreadsheet: "Spreadsheet",
  space: "Space",
};

/** The words of the command. */
export const SHARE_WORDS = {
  signedOut: "Sign in to Datalayer to see who this is shared with.",
  nothing:
    "Open a notebook, a document, a deck or a spreadsheet of a Datalayer space, or pick one in the Spaces view, to share it.",
  title: (name: string) => `Share ${name}`,
} as const;

/**
 * Where the sharing of something is read and changed: a spreadsheet is a
 * lexical item of Spacer, shared as its documents are.
 *
 * @param spacerUrl - Spacer's address.
 * @param target - What is shared.
 *
 * @returns The sharing address.
 */
export function shareRequestUrl(
  spacerUrl: string,
  target: Pick<ShareTarget, "kind" | "uid">,
): string {
  const collection =
    target.kind === "space"
      ? "spaces"
      : target.kind === "notebook"
        ? "notebooks"
        : target.kind === "deck"
          ? "decks"
          : "lexicals";
  return `${spacerUrl.replace(/\/+$/, "")}/api/spacer/v1/${collection}/${encodeURIComponent(target.uid)}/sharing`;
}

/** The kind of the item a file name of a `datalayer:` address is. */
const KIND_OF_EXTENSION: ReadonlyArray<readonly [string, ShareKind]> = [
  [".ipynb", "notebook"],
  [".docs", "document"],
  [".deck", "deck"],
  [".cells", "spreadsheet"],
];

/**
 * The item a `datalayer:` address names: `/<space>/<uid>/<name>` or
 * `/<uid>/<name>`, its kind said by the name's extension.
 *
 * @param scheme - The scheme of the URI.
 * @param path - Its path.
 *
 * @returns What to share, or undefined for a file of the workspace.
 */
export function shareTargetOfPath(
  scheme: string,
  path: string,
): ShareTarget | undefined {
  if (scheme !== "datalayer") {
    return undefined;
  }
  const parts = path.split("/").filter((part) => part !== "");
  if (parts.length < 2 || parts.length > 3) {
    return undefined;
  }
  const fileName = parts[parts.length - 1] ?? "";
  const uid = parts[parts.length - 2] ?? "";
  const found = KIND_OF_EXTENSION.find(([extension]) =>
    fileName.toLowerCase().endsWith(extension),
  );
  if (!found || !uid) {
    return undefined;
  }
  const [extension, kind] = found;
  return { kind, uid, name: fileName.slice(0, -extension.length) || fileName };
}

/** A row of the Spaces view, as far as sharing reads it. */
export interface ShareRowLike {
  data?: {
    type?: string;
    space?: { uid?: string; name?: string } | null;
    document?: { uid?: string; name?: string } | null;
  };
}

/**
 * What a row of the Spaces view shares: its item, or its space.
 *
 * @param row - The row the command was run on.
 *
 * @returns What to share, or undefined for any other row.
 */
export function shareTargetOfRow(row: unknown): ShareTarget | undefined {
  const data = (row as ShareRowLike | null | undefined)?.data;
  const kind = SHARE_KINDS.find((one) => one === data?.type);
  if (!data || !kind) {
    return undefined;
  }
  const subject = kind === "space" ? data.space : data.document;
  return subject?.uid
    ? { kind, uid: subject.uid, name: subject.name || SHARE_LABELS[kind] }
    : undefined;
}

/**
 * What the page's stores hold where core's components expect the person's
 * token: not a token, and never sent.
 */
export const HOST_SIGNED_TOKEN = "signed-by-the-extension";

/** The sharing of one item on Spacer: itself, its invites, its links. */
const SPACER_SHARING =
  /^\/api\/spacer\/v1\/(notebooks|lexicals|decks|spaces)\/[^/]+\/sharing(\/(invites|links)(\/[^/]+)?)?$/;

/** What the panel reads of IAM: who the person is, and who can be named. */
const IAM_READS =
  /^\/api\/iam\/v1\/(whoami|principals\/shareable|principals\/search|users\/bulk|teams\/[^/]+)$/;

/**
 * Whether the extension signs a request of the Share page with the
 * person's token: over HTTPS, the sharing of one item on Spacer or one of
 * the panel's reads of IAM, and nothing else of either service.
 *
 * @param url - Where the request goes.
 * @param services - Spacer's and IAM's addresses.
 * @param services.spacerUrl - Spacer's address.
 * @param services.iamUrl - IAM's address.
 *
 * @returns Whether the request is signed.
 */
export function hostSigns(
  url: string,
  services: { spacerUrl: string; iamUrl: string },
): boolean {
  let asked: URL;
  try {
    asked = new URL(url);
  } catch {
    return false;
  }
  if (asked.protocol !== "https:") {
    return false;
  }
  const signed: [string, RegExp][] = [
    [services.spacerUrl, SPACER_SHARING],
    [services.iamUrl, IAM_READS],
  ];
  return signed.some(([service, routes]) => {
    try {
      return (
        new URL(service).origin === asked.origin && routes.test(asked.pathname)
      );
    } catch {
      return false;
    }
  });
}

/**
 * A request's headers without the one core's components made from
 * {@link HOST_SIGNED_TOKEN}: the extension then signs the request itself.
 *
 * @param headers - The headers of a request of the page.
 *
 * @returns The headers to send.
 */
export function withoutHostSigned(
  headers: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).filter(
      ([name, value]) =>
        name.toLowerCase() !== "authorization" ||
        value.trim() !== `Bearer ${HOST_SIGNED_TOKEN}`,
    ),
  );
}

/** Who the person is, as the panel shows them on their own row. */
export interface SharePerson {
  /** Their uid. */
  uid: string;
  /** Their handle. */
  handle: string;
  /** Their name. */
  displayName: string;
  /** Their picture, when they have one. */
  avatarUrl?: string;
}

/** What the extension tells the page. */
export type ShareHostMessage =
  | {
      /** What to show the sharing of. */
      type: "share";
      target: ShareTarget;
      /** Where the sharing is read and changed. */
      requestUrl: string;
      /** IAM's address: where people, teams and organizations are found. */
      iamUrl: string;
      person: SharePerson;
    }
  | { type: "theme-changed"; theme: "light" | "dark" };

/** What the page asks the extension. */
export type SharePageMessage = { type: "ready" } | { type: "close" };

/**
 * The page's message, when it is one the extension answers.
 *
 * @param raw - The message, before it is read.
 *
 * @returns The message, or undefined.
 */
export function sharePageMessageOf(raw: unknown): SharePageMessage | undefined {
  const type = (raw as { type?: unknown } | null)?.type;
  return type === "ready" || type === "close" ? { type } : undefined;
}
