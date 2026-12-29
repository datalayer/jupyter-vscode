/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The path of a space notebook's or document's `datalayer:` URI:
 * `/Space/<uid>/Name.ext`. The segment before the file name is the uid,
 * which names the document's room: the editor joins the room it reads
 * there, so a path without the uid would join another room.
 */

/**
 * The `datalayer:` path of a space notebook or document.
 *
 * @param spaceName - Name of the space, or undefined for none.
 * @param uid - The document's uid, which names its room.
 * @param name - The document's name, without its extension.
 * @param extension - The file extension, such as ".docs" or ".ipynb".
 *
 * @returns The path, the uid before the file name.
 */
export function documentPathOf(
  spaceName: string | undefined,
  uid: string,
  name: string,
  extension: string,
): string {
  const space = (spaceName ?? "")
    .replace(/:/g, "-")
    .replace(/[<>"\\|?*]/g, "_")
    .trim();
  // A slash in the name would push the uid out of its segment.
  const fileName = `${name.replace(/\//g, "_")}${extension}`;
  return space ? `${space}/${uid}/${fileName}` : `${uid}/${fileName}`;
}

/**
 * The uid a `datalayer:` path names: the segment before the file name.
 *
 * @param path - The path of a `datalayer:` URI.
 *
 * @returns The uid, or undefined when the path has no segment before the
 * file name.
 */
export function documentUidOfPath(path: string): string | undefined {
  const parts = path.split("/").filter((part) => part !== "");
  return parts.length >= 2 ? parts[parts.length - 2] : undefined;
}

/**
 * Whether a `datalayer:` path names a document's room.
 *
 * @param path - The path of a `datalayer:` URI.
 * @param uid - The uid of the document, which names its room.
 *
 * @returns True when the uid is the segment before the file name.
 */
export function isDocumentPathOf(path: string, uid: string): boolean {
  return documentUidOfPath(path) === uid;
}
