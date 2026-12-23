#!/usr/bin/env node
// Publishes one package (see docs/publishing.md). Run by .github/workflows/release.yml after lint,
// typecheck, tests and build:
//
//   node scripts/publish-package.mjs packages/cms-cloudflare
//
//   DRY_RUN=true                checks everything and logs what it would do
//   CREATE_GITHUB_RELEASE=true  creates the GitHub Release <name>@<version> (needs GH_TOKEN)

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const flag = (name) => ["1", "true"].includes(process.env[name] ?? "");
const dryRun = flag("DRY_RUN");
const createRelease = flag("CREATE_GITHUB_RELEASE");

const CORE = "@majornutcracker/cms";
const CORE_DIR = "packages/cms";

const dir = process.argv[2];
if (!dir || !existsSync(join(root, dir, "package.json"))) {
  console.error("Usage: node scripts/publish-package.mjs <package-dir>");
  process.exit(1);
}

const read = (d) =>
  JSON.parse(readFileSync(join(root, d, "package.json"), "utf8"));
const pkg = read(dir);
const core = read(CORE_DIR);
const { name, version } = pkg;
const isCore = name === CORE;
/** The adapters whose compatibility with the core this release must keep. */
const adapters = isCore
  ? readdirSync(join(root, "packages"))
      .map((d) => `packages/${d}`)
      .filter(
        (d) => d !== CORE_DIR && existsSync(join(root, d, "package.json")),
      )
  : [dir];

const problems = [];

// Consistency gate
if (pkg.private) problems.push(`${name} is private.`);
if (!existsSync(join(root, dir, "dist")))
  problems.push(`${dir}/dist is missing: run yarn build first.`);
for (const link of outwardLinks())
  problems.push(
    `${link} links outside the package with "](../": npm ships it alone, use an https URL.`,
  );
const notes = changelogSection();
if (!notes)
  problems.push(
    `${dir}/CHANGELOG.md has no "## [${version}] - YYYY-MM-DD" section with its changes.`,
  );

for (const adapterDir of adapters) {
  const adapter = read(adapterDir);
  if (line(adapter.version) !== line(core.version))
    problems.push(
      `${adapter.name} is ${adapter.version} and ${CORE} is ${core.version}: both share major.minor.`,
    );
  const peer = adapter.peerDependencies?.[CORE];
  if (!caretAllows(peer, core.version))
    problems.push(
      `${adapter.name} accepts ${CORE}@"${peer}", which does not allow ${core.version}.`,
    );
  // Yarn 1 installs the published core, without a warning, when the range does not allow the local one
  if (!linksCore(adapterDir))
    problems.push(
      `${adapter.name} was not built against ${CORE_DIR}: run yarn install --check-files.`,
    );
}

if (problems.length > 0) {
  console.error(`Refusing to publish ${name}@${version}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

// The adapter was built and tested against this core: whoever installs it must be able to get it
if (!isCore && !onNpm(CORE, core.version)) {
  const message = `${CORE}@${core.version} is not on npm yet: publish it before ${name}.`;
  if (!dryRun) {
    console.error(message);
    process.exit(1);
  }
  console.warn(`[dry-run] ${message}`);
}

// A prerelease (1.2.0-beta.1) goes under the dist-tag of its identifier (beta), never `latest`;
// npm 11 requires it.
const prerelease = version.includes("-");

if (onNpm(name, version)) {
  console.log(`Skip ${name}@${version} (already on npm)`);
} else {
  const args = [
    "publish",
    "--access",
    "public",
    "--provenance",
    ...(prerelease ? ["--tag", version.split("-")[1].split(".")[0]] : []),
  ];
  if (dryRun) {
    console.log(`[dry-run] would run in ${dir}: npm ${args.join(" ")}`);
  } else {
    // Authenticates through npm trusted publishing (OIDC) in release.yml: no token.
    run("npm", args, join(root, dir));
  }
}

if (createRelease || dryRun) {
  const tag = `${name}@${version}`;
  if (dryRun) {
    console.log(
      `[dry-run] would create the GitHub Release ${tag}:\n\n${notes}\n`,
    );
  } else if (releaseExists(tag)) {
    console.log(`GitHub Release ${tag} already exists`);
  } else {
    run(
      "gh",
      [
        "release",
        "create",
        tag,
        "--title",
        tag,
        "--target",
        process.env.GITHUB_SHA || "HEAD",
        "--notes",
        notes,
        // «Latest» on GitHub is always the core
        ...(prerelease
          ? ["--prerelease"]
          : [`--latest=${isCore ? "true" : "false"}`]),
      ],
      root,
    );
  }
}

console.log(`${dryRun ? "Would publish" : "Published"} ${name}@${version}`);

/** major.minor of a version. */
function line(v) {
  return v.split(".").slice(0, 2).join(".");
}

/** The changes of this version in the package's CHANGELOG, or "" if it has none. */
function changelogSection() {
  const path = join(root, dir, "CHANGELOG.md");
  if (!existsSync(path)) return "";
  const lines = readFileSync(path, "utf8").split("\n");
  const from = lines.findIndex((l) => l.startsWith(`## [${version}] - `));
  if (from < 0) return "";
  const rest = lines.slice(from + 1);
  // Until the next version or the comparison links at the end
  const to = rest.findIndex((l) => /^(## |\[[^\]]+\]: )/.test(l));
  return rest
    .slice(0, to < 0 ? undefined : to)
    .join("\n")
    .trim();
}

/** Markdown files npm ships (README, CHANGELOG) with links that leave the package. */
function outwardLinks() {
  const found = [];
  for (const file of ["README.md", "CHANGELOG.md"]) {
    const path = join(root, dir, file);
    if (!existsSync(path)) continue;
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((l, i) => {
        if (l.includes("](../")) found.push(`${dir}/${file}:${i + 1}`);
      });
  }
  return found;
}

/** Whether the adapter resolves the core to the workspace, not to a copy from npm. */
function linksCore(adapterDir) {
  const own = join(root, adapterDir, "node_modules", CORE);
  const shared = join(root, "node_modules", CORE);
  const used = existsSync(own) ? own : shared;
  return (
    existsSync(used) &&
    realpathSync(used) === realpathSync(join(root, CORE_DIR))
  );
}

/** Whether a caret range (^0.1.0, ^1.2.0) accepts the version. */
function caretAllows(range, wanted) {
  const match = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(range ?? "");
  if (!match) return false;
  const [base, have] = [match.slice(1), wanted.split("-")[0].split(".")].map(
    (parts) => parts.map(Number),
  );
  const fixed = base[0] > 0 ? 1 : 2; // ^1.2.0 fixes the major, ^0.2.0 the minor too
  for (let i = 0; i < fixed; i++) if (have[i] !== base[i]) return false;
  for (let i = fixed; i < 3; i++)
    if (have[i] !== base[i]) return have[i] > base[i];
  return true;
}

function onNpm(wantedName, wanted) {
  try {
    const out = execFileSync(
      "npm",
      ["view", `${wantedName}@${wanted}`, "version"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    return out.trim() === wanted;
  } catch {
    return false;
  }
}

function releaseExists(tag) {
  try {
    execFileSync("gh", ["release", "view", tag], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function run(command, args, cwd) {
  console.log(`$ ${command} ${args.join(" ")}`);
  execFileSync(command, args, { cwd, stdio: "inherit", env: process.env });
}
