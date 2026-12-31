/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The home page's *New* button, among the page's own actions in its header:
 * the main part creates a document, the menu a notebook, a spreadsheet or a
 * deck, each through the host's own command (`HOME_ARTIFACTS`).
 *
 * @module webview/home/NewArtifactButton
 */

import React, { memo } from "react";
import { SplitButton } from "@datalayer/primer-addons";
import {
  FileIcon,
  FileMediaIcon,
  type Icon,
  ProjectIcon,
  RowsIcon,
  TableIcon,
} from "@primer/octicons-react";
import {
  HOME_ARTIFACTS,
  type HomeArtifact,
  type HomePageMessage,
} from "../../src/ui/home/homeSnapshot";

/** Each artifact's mark in the *New* button. */
const ARTIFACT_ICONS: Record<HomeArtifact, Icon> = {
  document: FileIcon,
  notebook: RowsIcon,
  spreadsheet: TableIcon,
  deck: FileMediaIcon,
  board: ProjectIcon,
};

/** The menu: document, notebook, spreadsheet, deck, board; built once. */
const NEW_OPTIONS = HOME_ARTIFACTS.map(({ artifact, label }) => ({
  value: artifact,
  label,
  icon: ARTIFACT_ICONS[artifact],
}));

/** Props for {@link NewArtifactButton}. */
export interface NewArtifactButtonProps {
  /** Sends the host the `new` message for the chosen artifact. */
  post: (message: HomePageMessage) => void;
}

function NewArtifactButtonOf({ post }: NewArtifactButtonProps) {
  return (
    <SplitButton<HomeArtifact>
      size="small"
      aria-label="Create"
      menuLabel="Create another kind"
      options={NEW_OPTIONS}
      onRun={(artifact) => post({ type: "new", artifact })}
      onPick={(artifact) => post({ type: "new", artifact })}
    />
  );
}

/** The home page's *New* split button: document first, then the menu's kinds. */
export const NewArtifactButton = memo(NewArtifactButtonOf);
