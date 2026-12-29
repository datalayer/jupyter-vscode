/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * What a session's chat shows in its title bar, as on the web: who the
 * session is for — the person who opened it and whoever it is shared with,
 * by name — and its *Share*, which opens who it is shared with
 * (`SessionSharingDialog`). Handed to agent-runtimes' chat with its
 * `ChatSessionHeaderProvider`, which draws them as the collaborators
 * stack, bright for who is in the session now.
 *
 * Its name too, renamed in place by its person alone (said from that same
 * read: nothing more is asked to draw it), and the (i) of its information,
 * read in one call only when it is opened.
 *
 * Fast: one read for the session shown (its sharing and, in the same call
 * to the extension host, the names of the people it names in one batch from
 * IAM), when it is shown; the dialog draws that read, so opening it asks
 * nothing; a change saved is drawn from what was saved, never read again.
 * Only a change refused reads it once more, to show what the service still
 * holds. Nothing polls.
 *
 * @module webview/agentChat/sessionChatHeader
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@primer/react";
import { ShareAndroidIcon } from "@primer/octicons-react";
import {
  SESSION_SHARING_WORDS,
  type SessionLevel,
  type SessionMember,
  sessionMembersOf,
  type SessionPrincipalKind,
  type SessionSharing,
  type SessionSharingRead,
  sessionSharingWith,
  sessionUidOf,
  mayRenameSession,
} from "../../src/chat/sessionSharing";
import type { SessionInfo } from "@datalayer/agent-runtimes/lib/portable/sessionInfo";
import { SessionSharingDialog } from "./SessionSharingDialog";

/** What the chat's title bar is told of the session (agent-runtimes' `ChatSessionHeader`). */
export type SessionChatHeader = {
  sessionUid: string;
  members: SessionMember[];
  loading: boolean;
  actions: React.ReactNode;
  /** Its address: with `loadInfo`, the (i) of its information. */
  address: string;
  /** Its name, drawn first on the bar. */
  name: string;
  /** Renames it: said to its person alone. */
  rename?: (name: string) => Promise<void>;
  /** Reads its information in one call, when its (i) opens. */
  loadInfo: () => Promise<SessionInfo>;
};

/** Where a session's sharing and information are read, and where it is saved and renamed. */
export interface SessionSharingApi {
  /** Its sharing and its people's names, read once when it is shown. */
  read: (address: string) => Promise<SessionSharingRead>;
  /** Its sharing, saved whole. */
  save: (address: string, sharing: SessionSharing) => Promise<void>;
  /** Its information, read when its (i) opens. */
  info: (address: string) => Promise<SessionInfo>;
  /** Renames it; answers the name kept. */
  rename: (address: string, name: string) => Promise<string>;
}

/**
 * The title bar's say of one session, by its address; `null` while none is
 * shown. Its sharing dialog is `dialog`, drawn by the page.
 *
 * @param api - Where the sharing is read and saved; stable.
 * @param address - The session's address, `<AGENT_ULID>:<SESSION_ULID>`; `""` for none.
 * @param sessionName - The session's name, under the dialog's title.
 *
 * @returns The header for `ChatSessionHeaderProvider`, and the dialog.
 */
export function useSessionChatHeader(
  api: SessionSharingApi,
  address: string,
  sessionName: string,
): { header: SessionChatHeader | null; dialog: React.JSX.Element | null } {
  const [read, setRead] = useState<SessionSharingRead | null>(null);
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState("");
  const [saving, setSaving] = useState("");
  // Its name as last renamed here; the listing's until then.
  const [named, setNamed] = useState(sessionName);

  useEffect(() => {
    setNamed(sessionName);
  }, [address, sessionName]);

  useEffect(() => {
    setRead(null);
    setOpen(false);
    setRefusal("");
    if (!address) {
      return undefined;
    }
    let live = true;
    void api.read(address).then((said) => {
      if (live) {
        setRead(said);
      }
    });
    return () => {
      live = false;
    };
  }, [api, address]);

  const change = useCallback(
    async (
      kind: SessionPrincipalKind,
      uid: string,
      level: SessionLevel | undefined,
    ) => {
      if (!read?.ok || !read.mayShare) {
        return;
      }
      const next = sessionSharingWith(read.sharing, kind, uid, level);
      setSaving(`${kind}:${uid}`);
      setRefusal("");
      try {
        await api.save(address, next);
        setRead({ ...read, sharing: next });
      } catch (error) {
        // Nothing was kept: what is shown is what the service still says.
        setRefusal(error instanceof Error ? error.message : String(error));
        setRead(await api.read(address));
      } finally {
        setSaving("");
      }
    },
    [api, address, read],
  );

  const header = useMemo(
    (): SessionChatHeader | null =>
      address
        ? {
            sessionUid: sessionUidOf(address),
            members: read?.ok ? sessionMembersOf(read) : [],
            loading: read === null,
            address,
            name: named,
            ...(mayRenameSession(read)
              ? {
                  rename: async (next: string) => {
                    setNamed(await api.rename(address, next));
                  },
                }
              : {}),
            loadInfo: () => api.info(address),
            actions: (
              <Button
                size="small"
                variant="invisible"
                leadingVisual={ShareAndroidIcon}
                onClick={() => setOpen(true)}
                title={SESSION_SHARING_WORDS.shareHint}
                data-session-chat-share=""
              >
                {SESSION_SHARING_WORDS.share}
              </Button>
            ),
          }
        : null,
    [api, address, read, named],
  );

  const dialog = open ? (
    <SessionSharingDialog
      name={sessionName}
      read={read}
      refusal={refusal}
      saving={saving}
      onChange={(kind, uid, level) => void change(kind, uid, level)}
      onClose={() => {
        setOpen(false);
        setRefusal("");
      }}
    />
  ) : null;
  return { header, dialog };
}
