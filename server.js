// Rijim's test app (phase 2, step 4): one page and a health check, nothing else.
// The page is the platform's birth certificate (index.html, the founder's text and design, 10 December
// 2026), served exactly as written except the "Born" value. It shows no version numbers, internal
// names or server details (the founder, 8 December 2026).
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");

const PORT = 8080; // the declared port in every project namespace's baseline

// "Born" shows "December 2026" until the page first answers with the production certificate; then
// that exact date comes in as HELLO_BORN, set in the app's Deployment (change 3 of step 4), with no
// rebuild and no edit on a server.
const BORN_AS_WRITTEN = "<dd>December 2026</dd>";
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const BORN_FORMAT = new RegExp(`^([1-9]|[12][0-9]|3[01]) (${MONTHS}) 20[0-9]{2}$`);

function stop(message) {
  console.error(message);
  process.exit(1);
}

function countOf(text, part) {
  return text.split(part).length - 1;
}

function buildPage() {
  const page = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  if (countOf(page, BORN_AS_WRITTEN) !== 1) stop(`index.html: want exactly one ${BORN_AS_WRITTEN}`);
  if (countOf(page, "<style>") !== 1 || countOf(page, "</style>") !== 1) {
    stop("index.html: want exactly one <style> block");
  }
  // The Content-Security-Policy allows this one style block by its SHA-256 hash, so no other
  // style can run on the page. The "Born" value is outside the block, so the hash never changes.
  const style = page.slice(page.indexOf("<style>") + "<style>".length, page.indexOf("</style>"));
  const styleHash = crypto.createHash("sha256").update(style, "utf8").digest("base64");

  const born = process.env.HELLO_BORN;
  let html = page;
  if (born !== undefined && born !== "") {
    // Only a plain date such as "14 December 2026" goes into the page: nothing that could be markup.
    if (!BORN_FORMAT.test(born)) stop("HELLO_BORN: want a date such as 14 December 2026");
    html = page.replace(BORN_AS_WRITTEN, `<dd>${born}</dd>`);
  }
  return { html, styleHash };
}

const { html: PAGE, styleHash: STYLE_HASH } = buildPage();

const CSP = [
  "default-src 'none'", // nothing loads: no script, image, font, stylesheet or connection
  `style-src 'sha256-${STYLE_HASH}'`, // the page's one style block, by hash
  "base-uri 'none'", // these three do not fall back to default-src, so each is set
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const app = express();
app.disable("x-powered-by"); // no framework name in the answers
app.set("query parser", false); // no query string is ever parsed: the app reads none

app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  next();
});

app.get("/", (req, res) => res.type("html").send(PAGE));
app.get("/healthz", (req, res) => res.type("text").send("ok"));
app.use((req, res) => res.status(404).type("text").send("not found"));

const server = app.listen(PORT, () => console.log(`listening on ${PORT}`));

// Kubernetes stops a pod with SIGTERM: finish open requests, then exit.
process.on("SIGTERM", () => server.close(() => process.exit(0)));
