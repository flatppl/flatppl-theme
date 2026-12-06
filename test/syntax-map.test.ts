import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

// Every Skylighting token class. An unmapped class keeps the colour of Pandoc's built-in style.
const pandocClasses = [
  "al", "an", "at", "bn", "bu", "cf", "ch", "cn", "co", "cv", "do", "dt", "dv", "er", "ex",
  "fl", "fu", "im", "in", "kw", "op", "ot", "pp", "re", "sc", "ss", "st", "va", "vs", "wa",
];

test("each Pandoc highlight class maps to exactly one colour", async () => {
  const map = JSON.parse(await readFile(resolve(import.meta.dir, "..", "syntax-map.json"), "utf8"));
  const mapped: string[] = [...map.groups, map.neutral].flatMap((group) => group.pandocClasses);
  expect([...mapped].sort()).toEqual(pandocClasses);
});
