/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Entry point of the board editor's page (`datalayer.board-editor`, a
 * `.board` file's custom editor).
 *
 * @module webview/board/main
 */

import React from "react";
import { createRoot } from "react-dom/client";

import { BoardFileEditor } from "./BoardFileEditor";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root container not found");
}
createRoot(container).render(<BoardFileEditor />);
