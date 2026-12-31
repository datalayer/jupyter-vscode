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
  "board",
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
  board: "Board",
  space: "Space",
};

/** The words of the command. */
export const SHARE_WORDS = {
  signedOut: "Sign in to Datalayer to see who this is shared with.",
  nothing:
    "Open a notebook, a document, a deck, a spreadsheet or a board of a Datalayer space, or pick one in the Spaces view, to share it.",
  /**
   * The title of the sharing panel of an item.
   *
   * @param name - What the item is called.
   *
   * @returns The panel's title.
   */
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
          : target.kind === "board"
            ? "boards"
            : "lexicals";
  return `${spacerUrl.replace(/\/+$/, "")}/api/spacer/v1/${collection}/${encodeURIComponent(target.uid)}/sharing`;
}

/** The kind of the item a file name of a `datalayer:` address is. */
const KIND_OF_EXTENSION: ReadonlyArray<readonly [string, ShareKind]> = [
  [".ipynb", "notebook"],
  [".docs", "document"],
  [".deck", "deck"],
  [".cells", "spreadsheet"],
  [".board", "board"],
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

/** Under an item's sharing address: itself, its invites, its links. */
const SHARING_REST = /^(\/(invites|links)(\/[^/]+)?)?$/;

/** How the panel reads and changes the sharing of the item it shows. */
const SHARING_METHODS: readonly string[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
];

/**
 * What the panel reads of IAM, each with the method it is read by: who the
 * person is, and who can be named. No other method of these routes.
 */
const IAM_READS: readonly (readonly [string, RegExp])[] = [
  ["GET", /^\/api\/iam\/v1\/whoami$/],
  ["GET", /^\/api\/iam\/v1\/principals\/shareable$/],
  ["POST", /^\/api\/iam\/v1\/principals\/search$/],
  ["POST", /^\/api\/iam\/v1\/users\/bulk$/],
  ["GET", /^\/api\/iam\/v1\/teams\/[^/]+$/],
];

/**
 * Whether the extension signs a request of the Share page with the
 * person's token: over HTTPS, the sharing of the item the panel shows on
 * Spacer (and of no other item) or one of the panel's reads of IAM by its
 * own method, and nothing else of either service.
 *
 * @param request - The request of the page.
 * @param request.url - Where it goes.
 * @param request.method - Its HTTP method.
 * @param services - Spacer's and IAM's addresses.
 * @param services.spacerUrl - Spacer's address.
 * @param services.iamUrl - IAM's address.
 * @param target - What the panel shows the sharing of, or nothing.
 *
 * @returns Whether the request is signed.
 */
export function hostSigns(
  request: { url: string; method: string },
  services: { spacerUrl: string; iamUrl: string },
  target: Pick<ShareTarget, "kind" | "uid"> | undefined,
): boolean {
  let asked: URL;
  let spacer: URL;
  let iam: URL;
  try {
    asked = new URL(request.url);
    spacer = new URL(services.spacerUrl);
    iam = new URL(services.iamUrl);
  } catch {
    return false;
  }
  if (asked.protocol !== "https:") {
    return false;
  }
  const method = request.method.toUpperCase();
  if (target && asked.origin === spacer.origin) {
    const sharing = new URL(shareRequestUrl(spacer.origin, target)).pathname;
    if (
      SHARING_METHODS.includes(method) &&
      asked.pathname.startsWith(sharing) &&
      SHARING_REST.test(asked.pathname.slice(sharing.length))
    ) {
      return true;
    }
  }
  return (
    asked.origin === iam.origin &&
    IAM_READS.some(
      ([read, route]) => read === method && route.test(asked.pathname),
    )
  );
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
