/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share button of an editor's header: the same one in the notebook,
 * the document, the deck and the spreadsheet editors, at the right edge,
 * after the people who are in the item's room.
 *
 * It asks the extension for the item's Share panel
 * (`datalayer.shareItem`) and asks the service nothing itself, so an
 * editor opens no slower for having it. An editor shows it for an item in
 * its room only: an item of a space, opened by somebody signed in.
 *
 * @module webview/components/ShareButton
 */

// React stays in scope: the webviews compile JSX with the classic runtime.
import React from "react";
import { Button } from "@primer/react";
import { ShareAndroidIcon } from "@primer/octicons-react";

/** What the editor's page posts to the extension to open the Share panel. */
export const SHARE_MESSAGE = { type: "share" } as const;

/** What the Share button takes. */
export interface ShareButtonProps {
  /** Asks the extension for the Share panel: the page's own way to post to it. */
  onShare: () => void;
}

/**
 * The Share button of an editor's header.
 *
 * @param props - How the page asks the extension for the Share panel.
 * @param props.onShare - Called at each press.
 *
 * @returns The button.
 */
export function ShareButton({ onShare }: ShareButtonProps): React.JSX.Element {
  return (
    <Button
      size="small"
      leadingVisual={ShareAndroidIcon}
      onClick={onShare}
      data-testid="share-button"
    >
      Share
    </Button>
  );
}

export default ShareButton;
