/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Who a session is shared with, in a dialog, as on the web: the agent's
 * collaborators, each with what they do in it — nothing, read it, or read
 * it and write in it, the last offered only to somebody the agent lets talk
 * to it; whoever the sharing still names who is no collaborator any more is
 * only removed. Read only for somebody it is shared with.
 *
 * It draws the read its chat's title bar already holds
 * (`useSessionChatHeader`): opening it asks nothing. Each change is saved
 * whole by its owner; a refusal is the service's sentence, said above the
 * list.
 *
 * @module webview/agentChat/SessionSharingDialog
 */

import { UNNAMED_SESSION } from "@datalayer/agent-runtimes/lib/portable/sessionInfo";
import React from "react";
import { Button, Dialog, Label, Select, Text } from "@primer/react";
import {
  OrganizationIcon,
  PeopleIcon,
  PersonIcon,
  StopIcon,
} from "@primer/octicons-react";
import { Box, Notice } from "@datalayer/primer-addons";
import {
  principalNameOf,
  SESSION_SHARING_WORDS,
  type SessionLevel,
  sessionLevelLabel,
  sessionLevelOf,
  type SessionPrincipalKind,
  type SessionSharingRead,
  sessionSharingRows,
} from "../../src/chat/sessionSharing";

const ICONS = {
  user: PersonIcon,
  team: PeopleIcon,
  organization: OrganizationIcon,
} as const;

const KIND_WORDS: Record<SessionPrincipalKind, string> = {
  user: "Person",
  team: "Team",
  organization: "Organization",
};

/** Props for {@link SessionSharingDialog}. */
export interface SessionSharingDialogProps {
  /** The session's name, under the dialog's title. */
  name: string;
  /** The read its chat's title bar holds; `null` while it is read. */
  read: SessionSharingRead | null;
  /** The service's sentence for the last change refused; `""` for none. */
  refusal: string;
  /** The row being saved (`kind:uid`); `""` for none. */
  saving: string;
  /** Somebody given a level, or (`undefined`) none. */
  onChange: (
    kind: SessionPrincipalKind,
    uid: string,
    level: SessionLevel | undefined,
  ) => void;
  /** The dialog closed. */
  onClose: () => void;
}

/**
 * The *Share* dialog of a session.
 *
 * @param props - Component props.
 *
 * @returns React element.
 */
export function SessionSharingDialog(
  props: SessionSharingDialogProps,
): React.JSX.Element {
  const { name, read, refusal, saving, onChange, onClose } = props;
  const named = name || UNNAMED_SESSION;
  return (
    <Dialog
      title={SESSION_SHARING_WORDS.title}
      subtitle={named}
      onClose={onClose}
      width="large"
    >
      <Box
        display="flex"
        flexDirection="column"
        gap={2}
        data-session-sharing=""
      >
        <Text as="p" sx={{ m: 0, fontSize: 1, color: "fg.muted" }}>
          {SESSION_SHARING_WORDS.one} {SESSION_SHARING_WORDS.rules}
        </Text>
        {refusal ? (
          <Notice tone="danger" icon={StopIcon} data-session-sharing-refused="">
            {refusal}
          </Notice>
        ) : null}
        {read === null ? (
          <Text as="p" sx={{ m: 0, fontSize: 1 }}>
            {SESSION_SHARING_WORDS.reading}
          </Text>
        ) : !read.ok ? (
          <Notice tone="danger" icon={StopIcon} data-session-sharing-refused="">
            {read.message}
          </Notice>
        ) : (
          <SharingRows read={read} saving={saving} onChange={onChange} />
        )}
      </Box>
    </Dialog>
  );
}

/** The rows of a read: who it is shared with, and who it may be. */
function SharingRows({
  read,
  saving,
  onChange,
}: {
  read: Extract<SessionSharingRead, { ok: true }>;
  saving: string;
  onChange: SessionSharingDialogProps["onChange"];
}): React.JSX.Element {
  const rows = sessionSharingRows(read);
  const intro = !read.mayShare
    ? SESSION_SHARING_WORDS.readOnlySharing
    : read.everyone
      ? SESSION_SHARING_WORDS.everyone
      : SESSION_SHARING_WORDS.within;
  const none =
    !read.mayShare || read.everyone
      ? SESSION_SHARING_WORDS.notSharedYet
      : SESSION_SHARING_WORDS.noCollaborators;
  return (
    <Box
      display="flex"
      flexDirection="column"
      gap={2}
      data-session-sharing-read-only={read.mayShare ? undefined : ""}
    >
      <Text as="p" sx={{ m: 0, fontSize: 1, color: "fg.muted" }}>
        {intro}
      </Text>
      {rows.length === 0 ? (
        <Notice tone="accent" data-session-collaborators-none="">
          {none}
        </Notice>
      ) : (
        <Box
          as="ul"
          sx={{
            listStyle: "none",
            m: 0,
            p: 0,
            border: "1px solid",
            borderColor: "border.default",
            borderRadius: 2,
          }}
        >
          {rows.map((row, index) => {
            const Icon = ICONS[row.kind];
            const name = principalNameOf(read.names, row.kind, row.uid);
            const key = `${row.kind}:${row.uid}`;
            return (
              <Box
                as="li"
                key={key}
                display="flex"
                alignItems="center"
                gap={2}
                px={3}
                py={2}
                borderTop={index ? "1px solid" : undefined}
                borderColor="border.muted"
                data-session-collaborator={key}
                data-session-collaborator-level={row.level ?? ""}
              >
                <Box sx={{ color: "fg.muted", display: "flex" }}>
                  <Icon size={16} />
                </Box>
                <Box
                  flex={1}
                  minWidth={0}
                  display="flex"
                  flexDirection="column"
                >
                  <Text
                    sx={{
                      fontSize: 1,
                      fontWeight: "bold",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                    title={row.uid}
                  >
                    {name}
                  </Text>
                  <Text sx={{ fontSize: 0, color: "fg.muted" }}>
                    {!row.collaborator
                      ? SESSION_SHARING_WORDS.noLonger
                      : row.offered.length === 1
                        ? `${KIND_WORDS[row.kind]} · ${SESSION_SHARING_WORDS.readsOnly}`
                        : KIND_WORDS[row.kind]}
                  </Text>
                </Box>
                {row.offered.length > 0 ? (
                  <Select
                    size="small"
                    aria-label={SESSION_SHARING_WORDS.levelOf(name)}
                    value={row.level ?? ""}
                    disabled={Boolean(saving)}
                    onChange={(event) =>
                      onChange(
                        row.kind,
                        row.uid,
                        sessionLevelOf(event.target.value),
                      )
                    }
                    data-session-collaborator-select=""
                  >
                    <Select.Option value="">
                      {SESSION_SHARING_WORDS.notShared}
                    </Select.Option>
                    {row.offered.map((level) => (
                      <Select.Option key={level} value={level}>
                        {sessionLevelLabel(level)}
                      </Select.Option>
                    ))}
                  </Select>
                ) : (
                  <>
                    <Label variant={row.collaborator ? "default" : "attention"}>
                      {sessionLevelLabel(row.level)}
                    </Label>
                    {read.mayShare && !row.collaborator ? (
                      <Button
                        size="small"
                        variant="danger"
                        disabled={Boolean(saving)}
                        onClick={() => onChange(row.kind, row.uid, undefined)}
                        data-session-collaborator-remove=""
                      >
                        {SESSION_SHARING_WORDS.remove}
                      </Button>
                    ) : null}
                  </>
                )}
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}

export default SessionSharingDialog;
