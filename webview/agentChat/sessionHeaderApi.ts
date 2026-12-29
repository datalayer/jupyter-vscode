/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Where a Datalayer session's title bar reads and changes it, in VS Code:
 * its sharing, its information and an ended session's rename through the
 * extension host, which holds the person's token; a live session's rename
 * on the runtime that holds it (`PUT …/sessions/{uid}`), through the
 * network bridge as the chat's own requests go.
 *
 * @module webview/agentChat/sessionHeaderApi
 */

import { sessionInfoOf } from "@datalayer/agent-runtimes/lib/portable/sessionInfo";
import { agentSessionsClient } from "@datalayer/agent-runtimes/lib/portable/sessions";

import {
  checkedSessionTitle,
  type SessionSharing,
  type SessionSharingRead,
  sessionUidOf,
} from "../../src/chat/sessionSharing";
import type { SessionSharingApi } from "./sessionChatHeader";

/** What the extension host answers of a session, by its address. */
export interface SessionHostCalls {
  /** Its sharing and its people's names, read once when it is shown. */
  read: (address: string) => Promise<SessionSharingRead>;
  /** Its sharing, saved whole. */
  save: (address: string, sharing: SessionSharing) => Promise<void>;
  /** Its information as ai-agents answers it, read when its (i) opens. */
  info: (address: string) => Promise<unknown>;
  /** An ended session renamed at ai-agents; answers the title kept. */
  renameEnded: (address: string, title: string) => Promise<string>;
}

/** Where a live session is: the runtime that holds it, and the token it takes. */
export interface SessionRuntimePlace {
  /** The runtime's agent-runtimes address. */
  runtimeUrl: string;
  /** The runtime's own token; `undefined` when the bridge signs its requests. */
  token: string | undefined;
  /** The agent's ULID, under which its sessions are addressed. */
  agentUid: string;
  /** It ended: renamed at ai-agents, not on a runtime. */
  ended: boolean;
}

/**
 * The title bar's calls for a session on Datalayer.
 *
 * @param host - What the extension host answers.
 * @param place - Where the session is, and whether it ended.
 *
 * @returns The calls `useSessionChatHeader` makes.
 */
export function vscodeSessionApi(
  host: SessionHostCalls,
  place: SessionRuntimePlace,
): SessionSharingApi {
  return {
    read: host.read,
    save: host.save,
    info: async (address) => sessionInfoOf(await host.info(address)),
    rename: async (address, title) => {
      if (place.ended) {
        return host.renameEnded(address, title);
      }
      const renamed = await agentSessionsClient({
        baseUrl: place.runtimeUrl,
        agentUid: place.agentUid,
        getAccessToken: () => place.token,
        fetch: (input, init) => fetch(input, init),
      }).rename(sessionUidOf(address), checkedSessionTitle(title));
      return renamed.title;
    },
  };
}
