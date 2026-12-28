/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share panel's page: core's `ShareAccessComponent`, the panel of the
 * web application, on what the extension says to share — who it is shared
 * with and at which level, an invitation by email, view-only links.
 * Spacer says who may change the sharing; the panel is read-only for
 * anybody else.
 *
 * The component reads the person and Spacer's and IAM's addresses from
 * core's stores: they are given here what the extension said, with a
 * stand-in where a token goes (`./hostSigned`). The IAM store asks nothing
 * by itself in this page — no credits read every minute, no profile read:
 * the sharing is read once when the panel opens, the people of the
 * account once, and a search as the person types.
 *
 * @module webview/share/SharePage
 */

// React stays in scope: the webviews compile JSX with the classic runtime.
import React, { useEffect, useState } from "react";
import { ShareAccessComponent } from "@datalayer/core/lib/components/sharing/ShareAccessComponent";
import { coreStore, iamStore } from "@datalayer/core/lib/state";
import { Box, CenteredSpinner } from "@datalayer/primer-addons";

import {
  HOST_SIGNED_TOKEN,
  SHARE_LABELS,
  type ShareHostMessage,
  type SharePageMessage,
} from "../../src/ui/share/shareTarget";
import { vscode } from "../agentChat/vscodeApi";
import { PrimerVSCodeTheme } from "../theme/PrimerVSCodeTheme";

/** What the extension said to share. */
export type Shared = Extract<ShareHostMessage, { type: "share" }>;

type IamState = ReturnType<typeof iamStore.getState>;

// The store's own reads are for an application that holds a token: here
// they ask nothing.
iamStore.setState({
  refreshCredits: async () => undefined,
  refreshUser: async () => undefined,
});

/**
 * Gives core's stores what the extension said: who the person is, a
 * stand-in for their token, Spacer's and IAM's addresses.
 *
 * @param shared - What the extension said to share.
 */
export function tellStores(shared: Shared): void {
  iamStore.setState({
    token: HOST_SIGNED_TOKEN,
    user: shared.person as unknown as IamState["user"],
  });
  coreStore.getState().setConfiguration({
    iamUrl: shared.iamUrl,
    spacerUrl: new URL(shared.requestUrl).origin,
  });
}

/**
 * Asks the extension.
 *
 * @param message - What the page asks.
 */
function post(message: SharePageMessage): void {
  vscode.postMessage(message);
}

/** Props of the page. */
export interface SharePageProps {
  /** VS Code's color mode when the page opens. */
  initialColorMode: "light" | "dark";
}

/**
 * The Share panel's page.
 *
 * @param props - The page's props.
 *
 * @returns React element.
 */
export function SharePage({
  initialColorMode,
}: SharePageProps): React.JSX.Element {
  const [colorMode, setColorMode] = useState(initialColorMode);
  const [shared, setShared] = useState<Shared | undefined>();

  useEffect(() => {
    const onMessage = (event: MessageEvent<ShareHostMessage>): void => {
      const message = event.data;
      if (message?.type === "share") {
        tellStores(message);
        setShared(message);
      } else if (message?.type === "theme-changed") {
        setColorMode(message.theme);
      }
    };
    window.addEventListener("message", onMessage);
    // Listening: the extension says what to share.
    post({ type: "ready" });
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <PrimerVSCodeTheme colorMode={colorMode}>
      <Box sx={{ p: 4, maxWidth: 720 }} data-testid="share-page">
        {shared ? (
          <ShareAccessComponent
            // Another item: another panel, read again.
            key={shared.requestUrl}
            isOpen
            displayMode="inline"
            requestUrl={shared.requestUrl}
            resourceLabel={SHARE_LABELS[shared.target.kind]}
            resourceName={shared.target.name}
            defaultAccessLevel="view"
            {...(shared.target.kind === "space"
              ? {
                  principalKinds: ["personal", "team", "organization"] as const,
                }
              : {})}
            // Beyond accounts: an email invitation for someone without one,
            // and view-only links anyone may open.
            allowInvites
            allowLinks
            onClose={() => post({ type: "close" })}
          />
        ) : (
          <CenteredSpinner message="Reading who this is shared with…" />
        )}
      </Box>
    </PrimerVSCodeTheme>
  );
}
