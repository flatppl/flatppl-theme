import { expect, test } from "bun:test";
import { updatePin } from "../scripts/rollout.ts";

const release = { tag: "v0.1.17", sha256: "a".repeat(64) };

test("update the three script pins and the Spec documentation only", () => {
  for (const pin of ["THEME_REF", "DEFAULT_REF", "THEME_PIN"]) {
    const source = `export const ${pin} = 'v0.1.16'; // other package v0.1.16`;
    expect(updatePin("fetch-theme.js", source, release)).toBe(source.replace("v0.1.16", release.tag));
  }
  const doc = "(tag `FLATPPL_THEME_REF`, default `v0.1.16`) and v0.1.16";
  expect(updatePin("README.md", doc, release)).toBe(doc.replace("v0.1.16", release.tag));
});

test("change the archive name, release URL and digest together, once", () => {
  const workflow = (version: string, digest: string) => [
    'archive="$RUNNER_TEMP/flatppl-theme-' + version + '.tar.gz"',
    "https://github.com/flatppl/flatppl-theme/releases/download/" + version + "/flatppl-theme-" + version + ".tar.gz",
    'echo "' + digest + '  $archive" | sha256sum --check',
    'echo "' + "b".repeat(64) + '  $other" | sha256sum --check',
  ].join("\n");
  const old = workflow("v0.1.16", "b".repeat(64));
  const updated = updatePin("docs.yml", old, release);
  expect(updated).toBe(workflow(release.tag, release.sha256));
  expect(updatePin("docs.yml", updated, release)).toBe(updated);
  expect(() => updatePin("docs.yml", old.replace("$archive", "$unknown"), release)).toThrow("docs.yml");
  expect(() => updatePin("docs.yml", old + "\n" + old, release)).toThrow("docs.yml");
});
