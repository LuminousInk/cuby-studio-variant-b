#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  listArchiveEntries,
  parseTvfLine,
  sha256Hex,
  tarBinary,
  validateArchiveEntries,
  validateEntry,
  validateUrl,
} from "./fetch-cc0.mjs";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const zipRoot = path.join(repoRoot, ".qa-input", "zipcheck");

let failures = 0;
let passes = 0;

function check(label, actual, expected) {
  const ok = actual === expected;
  if (ok) {
    passes += 1;
    console.log(`PASS ${label}`);
  } else {
    failures += 1;
    console.log(
      `FAIL ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

console.log("host checks");
check("https://dl.polyhaven.org/a", validateUrl("https://dl.polyhaven.org/a").ok, true);
check("https://ambientcg.com/get?file=a", validateUrl("https://ambientcg.com/get?file=a").ok, true);
check("http://ambientcg.com/a", validateUrl("http://ambientcg.com/a").ok, false);
check("https://evil.example/a", validateUrl("https://evil.example/a").ok, false);
check("https://ambientcg.com.evil.example/a", validateUrl("https://ambientcg.com.evil.example/a").ok, false);

console.log("entry checks");
check("a/b.jpg", validateEntry("a/b.jpg").ok, true);
check("../x.jpg", validateEntry("../x.jpg").ok, false);
check("/etc/x.jpg", validateEntry("/etc/x.jpg").ok, false);
check("C:\\x.jpg", validateEntry("C:\\x.jpg").ok, false);
check("a/../../x.jpg", validateEntry("a/../../x.jpg").ok, false);
check("a\\..\\x.jpg", validateEntry("a\\..\\x.jpg").ok, false);
check("run.exe", validateEntry("run.exe").ok, false);
check(
  "link entry refused",
  validateArchiveEntries([{ name: "l.png", isLink: true, isDir: false }]).length,
  1,
);

console.log("tar listing parser");
check(
  "file, time format",
  parseTvfLine("-rw-rw-rw-  0 0      0          67 Dec 03 01:11 tex.png")?.name,
  "tex.png",
);
check(
  "file, year format, space in name",
  parseTvfLine("-rw-r--r--  0 0      0        1234 Dec 03  2025 a b.jpg")?.name,
  "a b.jpg",
);
check(
  "file, four-digit size",
  parseTvfLine("-rw-r--r--  0 0      0        1234 Dec 03 01:11 x.png")?.name,
  "x.png",
);
check(
  "symlink flagged",
  parseTvfLine("lrwxrwxrwx  0 0  0  0 Dec 03 01:11 link.png -> /etc/passwd")?.isLink,
  true,
);
check(
  "directory flagged",
  parseTvfLine("drwxr-xr-x  0 0      0           0 Dec 03 01:11 dir/")?.isDir,
  true,
);
check("unparseable line returns null", parseTvfLine("garbage"), null);

console.log("sha256");
check(
  "sha256('abc')",
  sha256Hex("abc"),
  "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
);

console.log("zip round trip");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const srcDir = path.join(zipRoot, "src");
const outDir = path.join(zipRoot, "out");
const zipPath = path.join(zipRoot, "tex.zip");

await fs.rm(zipRoot, { recursive: true, force: true });
await fs.mkdir(srcDir, { recursive: true });
await fs.writeFile(path.join(srcDir, "tex.png"), png);

let zipMade = false;
try {
  execFileSync(
    tarBinary(),
    ["-a", "-c", "-f", ".qa-input/zipcheck/tex.zip", "-C", ".qa-input/zipcheck/src", "tex.png"],
    { cwd: repoRoot, stdio: "pipe" },
  );
  zipMade = true;
} catch (error) {
  failures += 1;
  console.log(`FAIL could not create a zip with ${tarBinary()}: ${error.message}`);
}

if (zipMade) {
  const signature = (await fs.readFile(zipPath)).subarray(0, 4).toString("hex");
  check("zip signature PK\\x03\\x04", signature, "504b0304");
  const entries = listArchiveEntries(zipPath);
  check("archive entry count", entries.length, 1);
  check("archive entry name", entries[0]?.name, "tex.png");
  check("archive entry check", validateArchiveEntries(entries).length, 0);

  await fs.mkdir(outDir, { recursive: true });
  execFileSync(
    tarBinary(),
    ["-xf", ".qa-input/zipcheck/tex.zip", "-C", ".qa-input/zipcheck/out"],
    { cwd: repoRoot, stdio: "pipe" },
  );
  const extracted = await fs.readFile(path.join(outDir, "tex.png"));
  check("extracted bytes", extracted.equals(png), true);
}

console.log(`\n${passes} passed, ${failures} failed`);
if (failures > 0) process.exitCode = 1;
