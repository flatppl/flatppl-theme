import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyBundle } from "./bundle.ts";

type Site = {
  repo: string;
  workflow: string;
  url: string;
  script?: string;
};

const sites: Site[] = [
  { repo: "flatppl.github.io", workflow: "pages.yml", url: "https://flatppl.org/", script: "src/fetch-theme.ts" },
  { repo: "flatppl-design", workflow: "deploy-docs.yml", url: "https://spec.flatppl.org/", script: "docs/templates/fetch-theme.js" },
  { repo: "flatppl-js", workflow: "pages.yml", url: "https://live.flatppl.org/", script: "packages/web/scripts/fetch-theme.mjs" },
  { repo: "flatppl-resources", workflow: "cheatsheets.yml", url: "https://learn.flatppl.org/" },
  { repo: "flatppl-examples", workflow: "pages.yml", url: "https://flatppl.org/flatppl-examples/" },
  { repo: "flatppl-python", workflow: "docs.yml", url: "https://flatppl.org/flatppl-python/" },
];

type Release = { tag: string; sha256: string };
const tagPattern = /^v\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/;

function command(cwd: string, program: string, ...args: string[]) {
  return execFileSync(program, args, {
    cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

async function download(root: string, tag: string) {
  const name = "flatppl-theme-" + tag + ".tar.gz";
  const repo = "flatppl/flatppl-theme";
  const assets = JSON.parse(command(root, "gh", "release", "view", tag, "-R", repo, "--json", "assets")).assets;
  const asset = assets.find((entry: { name: string }) => entry.name === name);
  if (!asset?.digest) throw new Error("Missing release asset or digest for " + name);
  command(root, "gh", "release", "download", tag, "-R", repo, "--pattern", name);
  const sha256 = createHash("sha256").update(await readFile(join(root, name))).digest("hex");
  if ("sha256:" + sha256 !== asset.digest) throw new Error(name + ": SHA-256 mismatch");

  const dir = join(root, "bundle");
  await mkdir(dir);
  command(root, "tar", "-xzf", name, "-C", dir);
  const errors = await verifyBundle(dir);
  if (errors.length) throw new Error(errors.join("\n"));
  const manifest = await Bun.file(join(dir, "manifest.json")).json();
  if (manifest.source.release !== tag || "v" + manifest.version !== tag) throw new Error("Wrong release in " + name);
  console.log("Verified", tag, sha256);
  return { tag, sha256 };
}

// Only touch the theme pin. Other dependencies can use the same version.
export function updatePin(file: string, text: string, { tag, sha256 }: Release): string {
  function replace(pattern: RegExp, value: string) {
    const matches = [...text.matchAll(pattern)];
    if (matches.length !== 1) throw new Error(file + ": expected one theme pin matching " + pattern);
    text = text.replace(pattern, (_, prefix) => prefix + value);
  }
  if (file === "README.md") {
    replace(/(FLATPPL_THEME_REF`, default `)v[\w.+-]+/g, tag);
  } else if (file.endsWith(".yml")) {
    replace(/(archive="\$RUNNER_TEMP\/flatppl-theme-)v[\w.+-]+(?=\.tar\.gz")/g, tag);
    replace(/(flatppl\/flatppl-theme\/releases\/download\/)v[\w.+-]+\/flatppl-theme-v[\w.+-]+\.tar\.gz/g,
      tag + "/flatppl-theme-" + tag + ".tar.gz");
    replace(/(echo ")[0-9a-f]{64}(?=  \$archive" \| sha256sum --check)/g, sha256);
  } else {
    replace(/(const (?:THEME_REF|DEFAULT_REF|THEME_PIN) = ["'])v[\w.+-]+(?=["'])/g, tag);
  }
  return text;
}

async function stage(dir: string, site: Site, release: Release) {
  const files = [site.script ?? ".github/workflows/" + site.workflow];
  if (site.repo === "flatppl-design") files.push("README.md");
  for (const file of files) {
    const path = join(dir, file);
    await writeFile(path, updatePin(file, await readFile(path, "utf8"), release));
  }
  command(dir, "git", "add", "--", ...files);
  command(dir, "git", "diff", "--cached", "--check");
  // Exercise the consumer's own release download and manifest checks.
  if (site.script) {
    const env: NodeJS.ProcessEnv = { ...process.env, FLATPPL_THEME_NO_SIBLING: "1" };
    delete env.FLATPPL_THEME_REF;
    delete env.FLATPPL_THEME_DIR;
    execFileSync(site.script.endsWith(".ts") ? "bun" : "node", [site.script], { cwd: dir, env, stdio: "inherit" });
  }
  return command(dir, "git", "diff", "--cached");
}

type Pull = { url: string; headRefOid: string; reviewDecision: string | null };
type Plan = { site: Site; dir: string; repo: string; pull?: Pull };

function findPull(dir: string, repo: string, branch: string, diff: string): Pull | undefined {
  const [pull] = JSON.parse(command(dir, "gh", "pr", "list", "-R", repo, "--base", "main", "--head", branch,
    "--state", "open", "--json", "url,headRefOid,reviewDecision,isCrossRepository",
    "--jq", "map(select(.isCrossRepository == false))"));
  if (!pull) return;
  // Compare the entire PR with the changes generated from current main.
  command(dir, "git", "fetch", "--quiet", "origin", "refs/heads/" + branch);
  if (command(dir, "git", "rev-parse", "FETCH_HEAD") !== pull.headRefOid ||
      command(dir, "git", "diff", "HEAD...FETCH_HEAD") !== diff) {
    throw new Error(pull.url + " differs from the expected theme update");
  }
  return pull;
}

function openPull({ dir, repo, pull }: Plan, branch: string, tag: string) {
  if (pull) return console.log("Already open:", pull.url);
  const title = "Use flatppl-theme " + tag;
  command(dir, "git", "switch", "-c", branch);
  command(dir, "git", "commit", "-S", "-m", title);
  command(dir, "git", "push", "origin", "HEAD:refs/heads/" + branch);
  console.log(command(dir, "gh", "pr", "create", "-R", repo, "--base", "main", "--head", branch,
    "--title", title, "--body", "Update the pinned FlatPPL theme to " + tag + "."));
}

async function waitForPages({ site, dir, repo }: Plan, sha: string) {
  for (let i = 0; i < 12; i++) {
    const run = command(dir, "gh", "run", "list", "-R", repo, "--workflow", site.workflow,
      "--commit", sha, "--event", "push", "--limit", "1", "--json", "databaseId", "--jq", ".[0].databaseId // empty");
    if (run) {
      execFileSync("gh", ["run", "watch", run, "-R", repo, "--exit-status", "--compact", "--interval", "15"], { stdio: "inherit" });
      return;
    }
    await Bun.sleep(5000);
  }
  throw new Error("No Pages run for " + repo + " at " + sha);
}

async function get(url: URL, tag: string) {
  url.searchParams.set("theme-release", tag);
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ": HTTP " + response.status);
  return response.text();
}

async function verifyLive(site: Site, root: string, tag: string) {
  const html = await get(new URL(site.url), tag);
  const tokens = await readFile(join(root, "bundle/tokens.css"), "utf8");
  if (site.repo === "flatppl-python") {
    // Furo embeds the hex colours in the page for both modes.
    for (const [declaration] of tokens.matchAll(/--fp-[\w-]+: #[\da-f]+;/gi)) {
      if (!html.includes(declaration)) throw new Error(site.url + " missing " + declaration);
    }
  } else {
    // Playground fingerprints its files. Follow the actual links on each page.
    for (const [pattern, name] of [
      [/href="([^"]*\btokens(?:\.[\da-f]+)?\.css)"/, "tokens.css"],
      [/src="([^"]*\bshell(?:\.[\da-f]+)?\.js)"/, "shell.js"],
    ] as const) {
      const path = html.match(pattern)?.[1];
      if (!path) throw new Error(site.url + " missing " + name);
      const actual = await get(new URL(path, site.url), tag);
      const expected = name === "tokens.css" ? tokens : await readFile(join(root, "bundle", name), "utf8");
      if (actual !== expected) throw new Error(site.url + " differs from " + tag + " in " + name);
    }
  }
  console.log("Verified live:", site.url);
}

async function rollout(root: string, tag: string, merge: boolean, dryRun: boolean) {
  const release = await download(root, tag);
  const branch = "flatppl-theme-" + tag;
  const plans: Plan[] = [];
  for (const site of sites) {
    const repo = "flatppl/" + site.repo;
    const dir = join(root, site.repo);
    command(root, "gh", "repo", "clone", repo, dir, "--", "--quiet", "--single-branch", "--branch=main", "--filter=blob:none");
    const diff = await stage(dir, site, release);
    if (!diff) {
      console.log(repo, "already at", tag);
      continue;
    }
    if (dryRun) {
      console.log(repo, diff);
      continue;
    }
    const pull = findPull(dir, repo, branch, diff);
    plans.push({ site, repo, dir, pull });
  }
  if (dryRun) return;
  if (!merge) {
    for (const plan of plans) openPull(plan, branch, tag);
    return;
  }

  // Check all six sites before merging the first change.
  const ready = plans.map((plan) => {
    const { repo, pull } = plan;
    if (!pull) throw new Error("No open " + branch + " pull request for " + repo);
    if (pull.reviewDecision && pull.reviewDecision !== "APPROVED") throw new Error("Review pending: " + pull.url);
    execFileSync("gh", ["pr", "checks", pull.url, "--watch", "--fail-fast"], { stdio: "inherit" });
    return { plan, pull };
  });
  const deployments = ready.map(({ plan, pull }) => {
    command(plan.dir, "gh", "pr", "merge", pull.url, "--squash", "--match-head-commit", pull.headRefOid);
    const sha = command(plan.dir, "gh", "pr", "view", pull.url, "--json", "mergeCommit", "--jq", ".mergeCommit.oid");
    if (!sha) throw new Error("Merge not complete: " + pull.url);
    return { plan, sha };
  });
  for (const { plan, sha } of deployments) await waitForPages(plan, sha);
  for (const site of sites) await verifyLive(site, root, tag);
}

if (import.meta.main) {
  const args = Bun.argv.slice(2);
  const merge = args[0] === "--merge";
  if (merge) args.shift();
  const [tag, option] = args;
  if (!tagPattern.test(tag) || args.length > 2 || (option !== undefined && (merge || option !== "--dry-run"))) {
    throw new Error("usage: bun run rollout <tag> [--dry-run] or bun run rollout:merge <tag>");
  }
  const root = await mkdtemp(join(tmpdir(), "flatppl-rollout-"));
  try {
    await rollout(root, tag, merge, option === "--dry-run");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
