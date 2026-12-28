/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share panel's page, mounted: the initial color mode read from VS
 * Code's body classes, then the page.
 *
 * @module webview/share/main
 */

import React from "react";
import { createRoot } from "react-dom/client";

import { SharePage } from "./SharePage";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root container not found");
}
const dark =
  document.body.classList.contains("vscode-dark") ||
  document.body.classList.contains("vscode-high-contrast");
createRoot(container).render(
  <SharePage initialColorMode={dark ? "dark" : "light"} />,
);
