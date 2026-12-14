#!/usr/bin/env node
// Publishes both packages, core first, with the same version (see docs/publishing.md).
// Run by .github/workflows/release.yml after lint, typecheck, tests and build.
//
//   DRY_RUN=true                checks everything and logs what it would do
//   CREATE_GITHUB_RELEASE=true  creates the GitHub Release vX.Y.Z (needs GITHUB_TOKEN)

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const flag = (name) => ["1", "true"].includes(process.env[name] ?? "");
const dryRun = flag("DRY_RUN");
const createRelease = flag("CREATE_GITHUB_RELEASE");

// The order matters: the adapter depends on the core.
const PACKAGES = ["packages/cms", "packages/cms-cloudflare"];
const EXAMPLES = ["examples/site", "examples/editor"];
const CORE = "@majornutcracker/cms";

const read = (dir) =>
  JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
const packages = PACKAGES.map((dir) => ({ dir, pkg: read(dir) }));
const version = packages[0].pkg.version;
const problems = [];

// Consistency gate
for (const { dir, pkg } of packages) {
  if (pkg.private) problems.push(`${pkg.name} is private.`);
  if (pkg.version !== version)
    problems.push(
      `${pkg.name} is ${pkg.version}, ${CORE} is ${version}: both are released with the same version.`,
    );
  if (!existsSync(join(root, dir, "dist")))
    problems.push(`${dir}/dist is missing: run yarn build first.`);
  for (const link of outwardLinks(dir))
    problems.push(
      `${link} links outside the package with "](../": npm ships it alone, use an https URL.`,
    );
}

const adapter = packages[1].pkg;
const pinned = adapter.devDependencies?.[CORE];
if (pinned !== version)
  problems.push(
    `${adapter.name} develops against ${CORE}@${pinned}, not ${version}: Yarn would install it from npm instead of linking the workspace.`,
  );
const peer = adapter.peerDependencies?.[CORE];
if (!caretAllows(peer, version))
  problems.push(
    `${adapter.name} accepts ${CORE}@"${peer}", which does not allow ${version}.`,
  );

for (const dir of EXAMPLES) {
  const deps = read(dir).dependencies ?? {};
  for (const { pkg } of packages)
    if (deps[pkg.name] && deps[pkg.name] !== version)
      problems.push(
        `${dir} depends on ${pkg.name}@${deps[pkg.name]}, not ${version}.`,
      );
}

if (
  !readFileSync(join(root, "CHANGELOG.md"), "utf8").includes(
    `## [${version}] - `,
  )
)
  problems.push(`CHANGELOG.md has no "## [${version}] - YYYY-MM-DD" section.`);

if (problems.length > 0) {
  console.error(`Refusing to publish ${version}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

// A prerelease (1.2.0-beta.1) goes under the dist-tag of its identifier (beta), never `latest`;
// npm 11 requires it.
const prerelease = version.includes("-");
const distTag = prerelease
  ? ["--tag", version.split("-")[1].split(".")[0]]
  : [];

for (const { dir, pkg } of packages) {
  if (onNpm(pkg.name, version)) {
    console.log(`Skip ${pkg.name}@${version} (already on npm)`);
    continue;
  }
  const args = ["publish", "--access", "public", "--provenance", ...distTag];
  if (dryRun) {
    console.log(`[dry-run] would run in ${dir}: npm ${args.join(" ")}`);
  } else {
    // Authenticates through npm trusted publishing (OIDC) in release.yml: no token.
    run("npm", args, join(root, dir));
  }
}

if (createRelease) {
  const tag = `v${version}`;
  if (releaseExists(tag)) {
    console.log(`GitHub Release ${tag} already exists`);
  } else if (dryRun) {
    console.log(`[dry-run] would create the GitHub Release ${tag}`);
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
        "--generate-notes",
        ...(prerelease ? ["--prerelease"] : []),
      ],
      root,
    );
  }
}

console.log(`${dryRun ? "Would publish" : "Published"} ${version}`);

/** Markdown files npm ships (README, CHANGELOG…) with links that leave the package. */
function outwardLinks(dir) {
  const found = [];
  for (const file of ["README.md", "CHANGELOG.md"]) {
    const path = join(root, dir, file);
    if (!existsSync(path)) continue;
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (line.includes("](../")) found.push(`${dir}/${file}:${i + 1}`);
      });
  }
  return found;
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

function onNpm(name, wanted) {
  try {
    const out = execFileSync("npm", ["view", `${name}@${wanted}`, "version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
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
