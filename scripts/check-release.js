#!/usr/bin/env node
/* Release consistency check.
   Run before every build or upload: npm run check:release (also part of npm test).
   It fails when the version or versionCode drifts between the places that ship. */
"use strict";

const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");

const errors = [];
function read(rel) { return fs.readFileSync(path.join(root, rel), "utf8"); }
function must(rel, text, what) {
  if (text.indexOf(what) < 0) errors.push(rel + ": missing " + what);
  return text;
}
function match(rel, text, re, label) {
  const m = text.match(re);
  if (!m) { errors.push(rel + ": cannot read " + label); return ""; }
  return m[1];
}

let pkg;
try { pkg = JSON.parse(read("package.json")); } catch (e) { console.error("check-release: package.json is not valid JSON"); process.exit(1); }
const version = String(pkg.version || "");
if (!/^\d+\.\d+\.\d+$/.test(version)) errors.push("package.json: version must look like 1.2.0");

// CONFIG.VERSION in js/config.js
const config = read("js/config.js");
const configVer = match("js/config.js", config, /VERSION:\s*"([^"]+)"/, "CONFIG.VERSION");
if (configVer !== version) errors.push("js/config.js: CONFIG.VERSION is " + configVer + ", expected " + version);

// Build info used by the in-app update check
const bi = read("js/build-info.js");
const biVer = match("js/build-info.js", bi, /versionName:\s*"([^"]+)"/, "versionName");
const biCode = Number(match("js/build-info.js", bi, /versionCode:\s*(\d+)/, "versionCode"));
const biCommit = match("js/build-info.js", bi, /commit:\s*"([^"]+)"/, "commit");
if (biVer !== version) errors.push("js/build-info.js: versionName is " + biVer + ", expected " + version);
if (!Number.isInteger(biCode) || biCode < 1) errors.push("js/build-info.js: versionCode must be a positive integer");
if (biCommit !== "dev") errors.push("js/build-info.js: commit must stay \"dev\" in the repo (CI overwrites it)");

// Android Gradle versionCode / versionName
const gradle = read("android/app/build.gradle");
const grVer = match("android/app/build.gradle", gradle, /versionName\s+"([^"]+)"/, "versionName");
const grCode = Number(match("android/app/build.gradle", gradle, /versionCode\s+(\d+)/, "versionCode"));
if (grVer !== version) errors.push("android/app/build.gradle: versionName is " + grVer + ", expected " + version);
if (grCode !== biCode) errors.push("android/app/build.gradle: versionCode " + grCode + " does not match js/build-info.js (" + biCode + ")");
const minCode = 3;
if (grCode < minCode) errors.push("android/app/build.gradle: versionCode must be at least " + minCode + " for this release line");

// package-lock root version
try {
  const lock = JSON.parse(read("package-lock.json"));
  if (lock.version !== version) errors.push("package-lock.json: version is " + lock.version + ", expected " + version);
  const rootPkg = lock.packages && lock.packages[""];
  if (!rootPkg || rootPkg.version !== version) errors.push("package-lock.json: packages[\"\"].version must be " + version);
} catch (e) { errors.push("package-lock.json: not valid JSON"); }

// Service worker cache name must be bumped with a release and list the QR helper.
const sw = read("sw.js");
const cache = match("sw.js", sw, /CACHE\s*=\s*"([^"]+)"/, "CACHE");
if (!/^viking-raid-v\d+$/.test(cache)) errors.push("sw.js: CACHE must look like viking-raid-vNN, got " + cache);
if (sw.indexOf("./js/qr.js") < 0 && sw.indexOf("js/qr.js") < 0) errors.push("sw.js: SHELL must include js/qr.js");

// Invite base URL: empty or a clean https origin/path (no query or hash).
const invite = match("js/config.js", config, /INVITE_BASE_URL:\s*"([^"]*)"/, "INVITE_BASE_URL");
if (invite && !/^https:\/\/[^?#\s]+$/.test(invite)) errors.push("js/config.js: INVITE_BASE_URL must be empty or a clean https URL, got " + invite);
if (invite) {
  const r = read("README.md");
  if (r.indexOf(invite) < 0) errors.push("README.md: mention the public invite URL " + invite);
}

// HTML and service worker must agree on the scripts in the app shell.
const html = read("index.html");
const scripts = Array.from(html.matchAll(/<script\s+src="([^"]+)"/g)).map(function (m) { return m[1]; });
scripts.forEach(function (src) {
  if (src.indexOf("http") === 0) return;
  if (sw.indexOf('"' + src + '"') < 0 && sw.indexOf('"./' + src + '"') < 0) errors.push("sw.js: SHELL is missing " + src + " (loaded by index.html)");
});
if (html.indexOf('id="guideOpen"') < 0) errors.push("index.html: missing Saga Guide button");
if (html.indexOf('id="valhallaBox"') < 0) errors.push("index.html: missing Valhalla box");
const privacyUrl = "https://viking-raid-9aeiik.freebuff.site/privacy";
if (html.indexOf('id="privacyLink"') < 0) errors.push("index.html: missing Privacy Policy link");
else if (html.indexOf('href="' + privacyUrl + '"') < 0) errors.push("index.html: Privacy Policy link must point to " + privacyUrl);
if (!fs.existsSync(path.join(root, "privacy.html"))) errors.push("privacy.html: missing privacy policy page");
if (read("scripts/build-web.js").indexOf('"privacy.html"') < 0) errors.push("scripts/build-web.js: INCLUDE must list privacy.html");

// Device QA doc must state the current version and build.
const qa = read("LAUNCH_DEVICE_QA.md");
const qaNeed = "App version: `" + version + "`, build (`versionCode`) `" + grCode + "`";
if (qa.indexOf(qaNeed) < 0) errors.push("LAUNCH_DEVICE_QA.md: update the app version line to: " + qaNeed);

if (errors.length) {
  console.error("Release check FAILED (" + errors.length + "):");
  errors.forEach(function (e) { console.error(" - " + e); });
  process.exit(1);
}
console.log("Release check passed: v" + version + " (build " + grCode + ", cache " + cache + ")");
