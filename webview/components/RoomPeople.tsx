/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The people of an item's room and its Share button, as every editor's
 * header ends: at the right edge of the editor's first row, the people
 * first, Share just after them, nothing behind. The notebook's and the
 * document's toolbars end with this group; the deck's, the spreadsheet's
 * and the board's headers are their packages', which end the same way
 * (their own people, then the Share button they are given).
 *
 * @module webview/components/RoomPeople
 */

// React stays in scope: the webviews compile JSX with the classic runtime.
import React from "react";
import { Box } from "@datalayer/primer-addons";

import { ShareButton } from "./ShareButton";

/** The size of a face in an editor's header: the one the packages' own headers draw. */
export const ROOM_AVATAR_SIZE = 24;

/** How many faces a header shows before "+N". */
export const ROOM_AVATAR_MAX = 5;

/** The width a toolbar keeps free for the group: five faces, their "+N" and Share. */
export const ROOM_PEOPLE_WIDTH = 240;

/** What the group takes. */
export interface RoomPeopleProps {
  /** The people of the room, as the editor's package draws them. */
  children: React.ReactNode;
  /** Asks the extension for the Share panel. */
  onShare: () => void;
  /** The group's test id. */
  testId: string;
}

/**
 * The people of the room, then Share.
 *
 * @param props - The people, how Share is asked for, and the test id.
 *
 * @returns The group.
 */
export function RoomPeople({
  children,
  onShare,
  testId,
}: RoomPeopleProps): React.JSX.Element {
  return (
    <Box
      data-testid={testId}
      data-room-people=""
      sx={{
        display: "flex",
        alignItems: "center",
        flexShrink: 0,
        gap: 2,
        paddingRight: 2,
      }}
    >
      {children}
      <ShareButton onShare={onShare} />
    </Box>
  );
}
