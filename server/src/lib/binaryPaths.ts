// File extensions that mark a binary file (images, archives, fonts, media, Office files...). One list, used by the
// AI review skip rules and by the GitHub reader (a binary file is never read as text).

export const BINARY_EXTS: ReadonlySet<string> = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "tiff", "pdf", "zip", "gz", "tar", "7z", "rar",
  "woff", "woff2", "ttf", "otf", "eot", "mp3", "mp4", "mov", "avi", "wav", "ogg", "webm",
  "exe", "dll", "so", "dylib", "class", "jar", "pyc", "bin", "db", "sqlite", "sqlite3", "docx", "xlsx", "pptx",
]);

/** True when the path's extension is in BINARY_EXTS (case ignored). */
export function isBinaryPath(path: string): boolean {
  const base = path.toLowerCase().split("/").pop() ?? "";
  const ext = base.includes(".") ? base.split(".").pop()! : "";
  return BINARY_EXTS.has(ext);
}
