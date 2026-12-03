#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

export const ALLOWED_HOSTS = ["dl.polyhaven.org", "ambientcg.com"];
export const ALLOWED_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".exr",
  ".hdr",
  ".webp",
  ".gltf",
  ".glb",
  ".bin",
  ".txt",
  ".json",
  ".md",
]);
export const ALLOWED_KINDS = new Set(["texture", "hdri", "model"]);

const CREDITS_PATH = path.resolve(
  import.meta.dirname,
  "../../../docs/aspen-master/CREDITS.md",
);

export function tarBinary() {
  if (process.platform !== "win32") return "tar";
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  return path.join(systemRoot, "System32", "tar.exe");
}

export function sha256Hex(data) {
  return createHash("sha256").update(data).digest("hex");
}

export function validateUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "invalid URL" };
  }
  if (url.protocol !== "https:") {
    return { ok: false, reason: `protocol ${url.protocol} not allowed` };
  }
  if (!ALLOWED_HOSTS.includes(url.hostname)) {
    return { ok: false, reason: `host ${url.hostname} not allowed` };
  }
  return { ok: true };
}

export function validatePath(name) {
  if (typeof name !== "string" || name.length === 0) {
    return { ok: false, reason: "empty entry" };
  }
  const normalized = name.replace(/\\/g, "/");
  if (normalized.startsWith("/")) {
    return { ok: false, reason: "absolute path" };
  }
  if (/^[A-Za-z]:/.test(normalized)) {
    return { ok: false, reason: "drive letter" };
  }
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === "..")) {
    return { ok: false, reason: "parent segment" };
  }
  return { ok: true };
}

export function validateEntry(name) {
  const pathCheck = validatePath(name);
  if (!pathCheck.ok) return pathCheck;
  const ext = path.posix.extname(name.replace(/\\/g, "/")).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { ok: false, reason: `extension ${ext || "(none)"} not allowed` };
  }
  return { ok: true };
}

export function parseTvfLine(line) {
  const match = line.match(
    /^(\S)(\S{9})\s+.*?\s(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+(?:\d{2}:\d{2}(?::\d{2})?|\d{4})\s+(.*)$/,
  );
  if (!match) return null;
  const type = match[1];
  const isLink = type === "l" || type === "h";
  let name = match[3];
  if (isLink) {
    const arrow = name.indexOf(" -> ");
    if (arrow !== -1) name = name.slice(0, arrow);
  }
  return { name, type, isLink, isDir: type === "d" };
}

export function listArchiveEntries(zipPath) {
  const cwd = path.dirname(zipPath);
  const archive = path.basename(zipPath);
  const options = { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
  const tar = tarBinary();
  const names = execFileSync(tar, ["-tf", archive], options)
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  const verbose = execFileSync(tar, ["-tvf", archive], options)
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map(parseTvfLine);
  if (verbose.some((meta) => meta === null) || verbose.length !== names.length) {
    throw new Error(
      `archive listing mismatch: ${names.length} names, ${verbose.length} type lines`,
    );
  }
  return names.map((name, index) => {
    const meta = verbose[index];
    return {
      name,
      type: meta.type,
      isLink: meta.isLink,
      isDir: name.endsWith("/") || meta.isDir,
    };
  });
}

export function validateArchiveEntries(entries) {
  const failures = [];
  for (const entry of entries) {
    if (entry.isLink) {
      failures.push({ name: entry.name, reason: "link entry" });
      continue;
    }
    const pathCheck = validatePath(entry.name);
    if (!pathCheck.ok) {
      failures.push({ name: entry.name, reason: pathCheck.reason });
      continue;
    }
    if (entry.isDir) continue;
    const entryCheck = validateEntry(entry.name);
    if (!entryCheck.ok) {
      failures.push({ name: entry.name, reason: entryCheck.reason });
    }
  }
  return failures;
}

export function filenameFromUrl(raw) {
  const url = new URL(raw);
  let decoded;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    decoded = url.pathname;
  }
  let base = path.posix.basename(decoded.replace(/\\/g, "/"));
  if (!base || base === "." || base === "/") base = "";
  const fileParam = url.searchParams.get("file");
  if (fileParam && (!base || !path.posix.extname(base) || base === "get")) {
    let param = fileParam.replace(/\\/g, "/");
    try {
      param = decodeURIComponent(param);
    } catch {
      /* keep raw */
    }
    base = path.posix.basename(param);
  }
  base = base.replace(/[\x00-\x1f:]/g, "");
  if (!base || base === "." || base === "..") base = "download";
  return base;
}

export function parseArgs(argv) {
  const args = {
    manifest: undefined,
    out: undefined,
    only: undefined,
    dryRun: false,
    maxMb: 300,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const [flag, inline] = token.includes("=")
      ? token.split(/=(.*)/s, 2)
      : [token, undefined];
    const value = () => {
      if (inline !== undefined) return inline;
      i += 1;
      return argv[i];
    };
    if (flag === "--manifest") args.manifest = value();
    else if (flag === "--out") args.out = value();
    else if (flag === "--only") args.only = value();
    else if (flag === "--dry-run") args.dryRun = true;
    else if (flag === "--max-mb") args.maxMb = Number(value());
    else throw new Error(`unknown argument: ${token}`);
  }
  return args;
}

function validateManifest(manifest) {
  if (!manifest || typeof manifest !== "object" || !Array.isArray(manifest.assets)) {
    throw new Error("manifest must contain an assets array");
  }
  for (const asset of manifest.assets) {
    const missing = ["id", "url", "licence", "author", "sourcePage", "kind"].filter(
      (key) => typeof asset[key] !== "string" || asset[key].length === 0,
    );
    if (missing.length > 0) {
      throw new Error(`asset ${asset.id ?? "?"} missing ${missing.join(", ")}`);
    }
    if (
      !/^[A-Za-z0-9._-]+$/.test(asset.id) ||
      asset.id === "." ||
      asset.id === ".."
    ) {
      throw new Error(`asset id ${asset.id} is not a safe directory name`);
    }
    if (asset.licence !== "CC0-1.0") {
      throw new Error(`asset ${asset.id} licence must be CC0-1.0`);
    }
    if (!ALLOWED_KINDS.has(asset.kind)) {
      throw new Error(`asset ${asset.id} has invalid kind ${asset.kind}`);
    }
    if (asset.sha256 !== undefined && !/^[a-fA-F0-9]{64}$/.test(asset.sha256)) {
      throw new Error(`asset ${asset.id} sha256 must be 64 hex characters`);
    }
  }
}

async function fetchWithRedirects(startUrl, maxBytes, maxHops = 3) {
  let current = startUrl;
  for (let hop = 0; hop <= maxHops; hop += 1) {
    const check = validateUrl(current);
    if (!check.ok) throw new Error(`refused URL ${current}: ${check.reason}`);
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(30 * 60 * 1000),
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (hop === maxHops) throw new Error("too many redirects");
      const location = response.headers.get("location");
      if (!location) throw new Error("redirect without location");
      try {
        await response.body?.cancel();
      } catch {
        /* ignore */
      }
      current = new URL(location, current).toString();
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error(`content-length ${declared} exceeds --max-mb`);
    }
    return { response, finalUrl: current };
  }
  throw new Error("too many redirects");
}

async function downloadToFile(response, dest, maxBytes) {
  const hash = createHash("sha256");
  let bytes = 0;
  const handle = await fs.open(dest, "w");
  try {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error("download exceeds --max-mb");
      hash.update(value);
      await handle.write(Buffer.from(value));
    }
  } catch (error) {
    await handle.close();
    await fs.rm(dest, { force: true });
    throw error;
  }
  await handle.close();
  return { sha256: hash.digest("hex"), bytes };
}

async function sha256File(filePath) {
  const hash = createHash("sha256");
  let bytes = 0;
  const handle = await fs.open(filePath, "r");
  try {
    const buffer = Buffer.alloc(1024 * 1024);
    for (;;) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (bytesRead === 0) break;
      bytes += bytesRead;
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    await handle.close();
  }
  return { sha256: hash.digest("hex"), bytes };
}

async function pruneDisallowed(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await pruneDisallowed(full);
      const remaining = await fs.readdir(full);
      if (remaining.length === 0) await fs.rmdir(full);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) await fs.rm(full, { force: true });
    } else {
      await fs.rm(full, { force: true, recursive: true });
    }
  }
}

async function listFilesRecursive(dir, exclude) {
  const files = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(full, exclude)));
    } else if (entry.isFile() && full !== exclude) {
      files.push(full);
    }
  }
  return files;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function appendCredits(asset, assetDir, files) {
  let existing = "";
  try {
    existing = await fs.readFile(CREDITS_PATH, "utf8");
  } catch {
    existing = "";
  }
  const marker = new RegExp(
    `(?:^|\\n)\\s*-?\\s*id:\\s*${escapeRegExp(asset.id)}\\s*(?:\\n|$)`,
  );
  if (marker.test(existing)) return false;

  const fileLines = [];
  for (const file of files) {
    const relative = path.relative(assetDir, file).split(path.sep).join("/");
    const { sha256, bytes } = await sha256File(file);
    fileLines.push(`  - \`${relative}\` sha256 \`${sha256}\` (${bytes} bytes)`);
  }
  const section = [
    "",
    `## CC0 asset: ${asset.id}`,
    "",
    `- id: ${asset.id}`,
    `- source page: ${asset.sourcePage}`,
    "- licence: CC0-1.0",
    `- author: ${asset.author}`,
    "- files:",
    ...fileLines,
    "",
  ].join("\n");
  await fs.appendFile(CREDITS_PATH, section);
  return true;
}

async function processAsset(asset, args, maxBytes) {
  const outDir = path.resolve(args.out);
  const assetDir = path.join(outDir, asset.id);
  await fs.mkdir(assetDir, { recursive: true });

  const filename = filenameFromUrl(asset.url);
  const dest = path.join(assetDir, filename);

  const { response, finalUrl } = await fetchWithRedirects(asset.url, maxBytes);
  const { sha256, bytes } = await downloadToFile(response, dest, maxBytes);

  if (asset.sha256 && asset.sha256.toLowerCase() !== sha256) {
    await fs.rm(dest, { force: true });
    throw new Error(`sha256 mismatch: expected ${asset.sha256}, got ${sha256}`);
  }

  if (path.extname(filename).toLowerCase() === ".zip") {
    const entries = listArchiveEntries(dest);
    const failures = validateArchiveEntries(entries);
    if (failures.length > 0) {
      await fs.rm(dest, { force: true });
      const detail = failures.map((f) => `${f.name} (${f.reason})`).join(", ");
      throw new Error(`refused archive: ${detail}`);
    }
    const archiveDir = path.dirname(dest);
    const targetRel = path.relative(archiveDir, assetDir) || ".";
    execFileSync(tarBinary(), ["-xf", path.basename(dest), "-C", targetRel], {
      cwd: archiveDir,
    });
    await pruneDisallowed(assetDir);
  }

  const sourcePath = path.join(assetDir, "SOURCE.json");
  const files = await listFilesRecursive(assetDir, sourcePath);

  const source = {
    id: asset.id,
    url: asset.url,
    finalUrl,
    licence: asset.licence,
    author: asset.author,
    sourcePage: asset.sourcePage,
    sha256,
    bytes,
    retrieved: new Date().toISOString().slice(0, 10),
  };
  await fs.writeFile(sourcePath, `${JSON.stringify(source, null, 2)}\n`);

  await appendCredits(asset, assetDir, files);

  return { sha256, bytes };
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);

  if (!args.out) throw new Error("--out is required");
  if (!args.manifest) throw new Error("--manifest is required");
  if (!Number.isFinite(args.maxMb) || args.maxMb <= 0) {
    throw new Error("--max-mb must be a positive number");
  }

  const manifestPath = path.resolve(args.manifest);
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  validateManifest(manifest);

  let assets = manifest.assets;
  if (args.only) {
    assets = assets.filter((asset) => asset.id === args.only);
    if (assets.length === 0) throw new Error(`--only ${args.only} matched no asset`);
  }

  if (args.dryRun) {
    let failed = false;
    for (const asset of assets) {
      const check = validateUrl(asset.url);
      if (!check.ok) failed = true;
      console.log(
        `${asset.id}\t${asset.url}\thost=${check.ok ? "pass" : `fail (${check.reason})`}`,
      );
    }
    if (failed) process.exitCode = 1;
    return;
  }

  const maxBytes = Math.floor(args.maxMb * 1024 * 1024);
  let failed = false;
  for (const asset of assets) {
    try {
      const result = await processAsset(asset, args, maxBytes);
      console.log(
        `${asset.id}\t${result.bytes}\t${result.sha256.slice(0, 12)}\tok`,
      );
    } catch (error) {
      failed = true;
      console.log(
        `${asset.id}\t0\t${"-".repeat(12)}\tfailed: ${error.message}`,
      );
    }
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  main().catch((error) => {
    console.error(`error: ${error.message}`);
    process.exitCode = 1;
  });
}
