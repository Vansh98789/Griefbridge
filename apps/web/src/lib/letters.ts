/**
 * Helpers for letter drafts: finding what is still left to fill in, and getting a letter out of
 * the app (an email link, or a page the browser can save as a PDF).
 */

/** [UPPERCASE PLACEHOLDERS] such as [ACCOUNT NUMBER]. Matches the backend's rule. */
const PLACEHOLDER = /\[[A-Z][A-Z0-9 '\u2019\-/.,&]{1,60}\]/g;

/** The marker the server puts where a number could not be matched to the user's documents. */
export const CHECK_NUMBER = "[CHECK THIS NUMBER]";

/** The distinct placeholders in some text, in the order they appear. */
export function findPlaceholders(text: string): string[] {
  const seen: string[] = [];
  for (const match of text.match(PLACEHOLDER) ?? []) {
    if (!seen.includes(match)) seen.push(match);
  }
  return seen;
}

/** Many mail programs cut off a link longer than this. */
export const MAILTO_SAFE_LENGTH = 1800;

/** A link that opens the user's email program with the letter filled in. No recipient is set. */
export function buildMailto(subject: string, body: string): string {
  const crlfBody = body.replace(/\r?\n/g, "\r\n"); // email expects CRLF line breaks
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(crlfBody)}`;
}

export function mailtoMayBeTooLong(subject: string, body: string): boolean {
  return buildMailto(subject, body).length > MAILTO_SAFE_LENGTH;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** A plain, printable page for the letter. All text is escaped. */
export function letterToHtml(subject: string, body: string): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(subject || "Letter")}</title>
<style>
  @page { margin: 25mm; }
  body { font-family: Georgia, "Times New Roman", serif; font-size: 12pt; line-height: 1.55; color: #111; }
  h1 { font-size: 12pt; font-weight: bold; margin: 0 0 1.2em; }
  .body { white-space: pre-wrap; }
</style>
</head>
<body>
<h1>${escapeHtml(subject)}</h1>
<div class="body">${escapeHtml(body)}</div>
</body>
</html>`;
}

/**
 * Opens the browser's print window for the letter, where "Save as PDF" is a choice. This avoids
 * a PDF library, and it handles every language and character the letter might contain.
 */
export function printLetter(subject: string, body: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(frame);

  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw new Error("Couldn't open the print window.");
  }
  doc.open();
  doc.write(letterToHtml(subject, body));
  doc.close();

  // Let the page lay out, print, then tidy up a little later (some browsers print asynchronously).
  requestAnimationFrame(() => {
    win.focus();
    win.print();
    setTimeout(() => frame.remove(), 2000);
  });
}
