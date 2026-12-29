/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * A session's sharing: read with the person's token in two requests at
 * most (the sharing, then the names in one batch), whoever it names drawn
 * as its members, its person first; the dialog's rows; a save sends the
 * two levels whole; a refusal is the service's sentence.
 */

import { describe, expect, it, vi } from "vitest";

import {
  isSessionAddress,
  mayRenameSession,
  readSessionInfo,
  readSessionSharing,
  renameEndedSession,
  saveSessionSharing,
  SESSION_SHARING_WORDS,
  sessionMembersOf,
  sessionSharingOf,
  type SessionSharingRead,
  sessionSharingRows,
  sessionSharingUrl,
  sessionSharingWith,
} from "../../chat/sessionSharing";

const AGENT = "01HZY7N3Q2K8R5T6V9W0X1A2B3";
const SESSION = "01HZY7P4R6S8T0V2W4X6Y8Z0A2";
const ADDRESS = `${AGENT}:${SESSION}`;
const OPENER = "u-opener";
const READER = "u-reader";

const ANSWER = {
  success: true,
  sharing: {
    access: {
      view: { userUids: [READER], teamUids: ["t-1"], organizationUids: [] },
      execute: { userUids: [], teamUids: [], organizationUids: [] },
    },
  },
  owners: [{ uid: OPENER }],
  collaborators: [
    { kind: "user", uid: READER, level: "execute" },
    { kind: "team", uid: "t-1", level: "view" },
    { kind: "user", uid: "u-other", level: "execute" },
  ],
  everyone: false,
  may_share: true,
};

function world(answers: Array<() => Response>, token: string | null = "tok") {
  const fetched = vi.fn(async (_url: unknown, _init?: unknown) => {
    const next = answers.shift();
    if (!next) {
      throw new Error("asked once too often");
    }
    return next();
  });
  return {
    fetched,
    deps: {
      aiAgentsUrl: "https://agents.example/",
      iamUrl: "https://iam.example",
      token,
      me: "u-opener",
      fetch: fetched as unknown as typeof fetch,
    },
  };
}

const ok = (read: SessionSharingRead) => {
  if (!read.ok) {
    throw new Error(read.message);
  }
  return read;
};

describe("a session’s sharing", () => {
  it("knows an address and where its sharing is", () => {
    expect(isSessionAddress(ADDRESS)).toBe(true);
    expect(isSessionAddress(SESSION)).toBe(false);
    expect(isSessionAddress(`${AGENT}:../x`)).toBe(false);
    expect(
      sessionSharingUrl("https://agents.example//", ADDRESS.toLowerCase()),
    ).toBe(
      `https://agents.example/api/ai-agents/v1/agents/sessions/${encodeURIComponent(ADDRESS)}/sharing`,
    );
  });

  it("reads the sharing, then names its people in one batch", async () => {
    const { deps, fetched } = world([
      () => Response.json(ANSWER),
      () =>
        Response.json({
          users: [
            { uid: OPENER, first_name_t: "Ada", last_name_t: "L" },
            { uid: READER, handle_s: "reader" },
          ],
        }),
    ]);
    const read = ok(await readSessionSharing(deps, ADDRESS));
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(fetched.mock.calls[0]![0]).toBe(
      sessionSharingUrl(deps.aiAgentsUrl, ADDRESS),
    );
    expect(fetched.mock.calls[0]![1]).toMatchObject({
      headers: { Authorization: "Bearer tok" },
    });
    expect(fetched.mock.calls[1]![0]).toBe(
      "https://iam.example/api/iam/v1/users/bulk",
    );
    expect(
      JSON.parse(String((fetched.mock.calls[1]![1] as RequestInit).body)),
    ).toEqual({
      userIds: [OPENER, "u-other", READER].sort(),
    });
    expect(read.mayShare).toBe(true);
    expect(sessionMembersOf(read)).toEqual([
      { kind: "user", uid: OPENER, name: "Ada L", role: "Opened it" },
      { kind: "user", uid: READER, name: "@reader", role: "Read" },
      { kind: "team", uid: "t-1", name: "Team @t-1", role: "Read" },
    ]);
  });

  it("draws short handles when IAM does not answer", async () => {
    const { deps } = world([
      () => Response.json(ANSWER),
      () => new Response("", { status: 500 }),
    ]);
    const read = ok(await readSessionSharing(deps, ADDRESS));
    expect(sessionMembersOf(read)[0]!.name).toBe("@u-opener");
  });

  it("says the refusal, and asks nothing signed out", async () => {
    const refused = world([
      () => Response.json({ detail: "Not yours." }, { status: 403 }),
    ]);
    expect(await readSessionSharing(refused.deps, ADDRESS)).toEqual({
      ok: false,
      message: "Not yours.",
    });
    expect(refused.fetched).toHaveBeenCalledTimes(1);
    const out = world([], null);
    expect(await readSessionSharing(out.deps, ADDRESS)).toEqual({
      ok: false,
      message: SESSION_SHARING_WORDS.signedOut,
    });
    expect(out.fetched).not.toHaveBeenCalled();
  });

  it("offers each collaborator what the agent gives them, read only when not theirs", async () => {
    const { deps } = world([
      () => Response.json(ANSWER),
      () => Response.json({ users: [] }),
    ]);
    const read = ok(await readSessionSharing(deps, ADDRESS));
    expect(
      sessionSharingRows(read).map((row) => [row.uid, row.level, row.offered]),
    ).toEqual([
      [READER, "view", ["view", "execute"]],
      ["t-1", "view", ["view"]],
      ["u-other", undefined, ["view", "execute"]],
    ]);
    expect(
      sessionSharingRows({ ...read, mayShare: false }).every(
        (row) => row.offered.length === 0,
      ),
    ).toBe(true);
  });

  it("names somebody once, at one level", () => {
    const sharing = sessionSharingOf(ANSWER.sharing);
    const raised = sessionSharingWith(sharing, "user", READER, "execute");
    expect(raised.access.view.userUids).toEqual([]);
    expect(raised.access.execute.userUids).toEqual([READER]);
    const removed = sessionSharingWith(raised, "user", READER, undefined);
    expect(removed.access.execute.userUids).toEqual([]);
  });

  it("saves the two levels whole, and says a refusal", async () => {
    const sharing = sessionSharingOf(ANSWER.sharing);
    const saved = world([() => Response.json({ success: true })]);
    await saveSessionSharing(saved.deps, ADDRESS, sharing);
    const init = saved.fetched.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual(sharing);
    const refused = world([
      () =>
        Response.json(
          { detail: "Beyond the agent’s sharing." },
          { status: 400 },
        ),
    ]);
    await expect(
      saveSessionSharing(refused.deps, ADDRESS, sharing),
    ).rejects.toThrow("Beyond the agent’s sharing.");
  });

  it("lets its person alone rename it, from the read held", async () => {
    const { deps } = world([
      () => Response.json(ANSWER),
      () => Response.json({ users: [] }),
    ]);
    const read = ok(await readSessionSharing(deps, ADDRESS));
    expect(read.me).toBe(OPENER);
    expect(mayRenameSession(read)).toBe(true);
    expect(mayRenameSession({ ...read, me: READER })).toBe(false);
    expect(mayRenameSession(null)).toBe(false);
  });

  it("reads its information in one call, and renames an ended one at ai-agents", async () => {
    const info = world([() => Response.json({ address: ADDRESS, turns: 3 })]);
    expect(await readSessionInfo(info.deps, ADDRESS)).toEqual({
      address: ADDRESS,
      turns: 3,
    });
    expect(info.fetched.mock.calls[0]![0]).toBe(
      `https://agents.example/api/ai-agents/v1/agents/sessions/${encodeURIComponent(ADDRESS)}/info`,
    );
    const renamed = world([() => Response.json({ title: "Q4 plan" })]);
    expect(await renameEndedSession(renamed.deps, ADDRESS, "  Q4 plan ")).toBe(
      "Q4 plan",
    );
    const init = renamed.fetched.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Q4 plan" });
    await expect(
      renameEndedSession(renamed.deps, ADDRESS, "x".repeat(201)),
    ).rejects.toThrow("at most 200");
    const refused = world([
      () =>
        Response.json(
          { detail: "Only its person renames it." },
          { status: 403 },
        ),
    ]);
    await expect(
      renameEndedSession(refused.deps, ADDRESS, "A"),
    ).rejects.toThrow("Only its person renames it.");
  });
});
