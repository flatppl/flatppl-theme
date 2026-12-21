import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const syntaxTokens = ["red", "string", "yellow", "green", "cyan", "blue", "purple", "comment", "binding"].map((token) => `syn-${token}`);
const textTokens = ["text", "text-strong", "text-muted", "text-faint", "accent", "brand"];
// Code blocks sit on surface and inline code on surface-2.
const backgrounds = ["bg", "surface", "surface-2"];

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const [red, green, blue] = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function variables(block: string): Map<string, string> {
  return new Map([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((match) => [match[1], match[2]]));
}

async function palettes(): Promise<[string, Map<string, string>][]> {
  const css = await readFile(resolve(import.meta.dir, "..", "tokens.css"), "utf8");
  const light = variables(css.match(/:root\s*{([\s\S]*?)\n}/)?.[1] ?? "");
  const dark = variables(css.match(/:root\[data-theme="dark"\]\s*{([\s\S]*?)\n}/)?.[1] ?? "");
  return [["light", light], ["dark", dark]];
}

async function failuresFor(tokens: string[], minimum = 4.5): Promise<string[]> {
  const failures: string[] = [];
  for (const [name, palette] of await palettes()) {
    for (const backgroundName of backgrounds) {
      const background = palette.get(`--fp-${backgroundName}`);
      if (!background) {
        failures.push(`${name} ${backgroundName} is missing`);
        continue;
      }
      for (const token of tokens) {
        const colour = palette.get(`--fp-${token}`);
        if (!colour) failures.push(`${name} ${token} is missing`);
        else if (contrast(colour, background) < minimum) failures.push(`${name} ${token} on ${backgroundName}`);
      }
    }
  }
  return failures;
}

describe("contrast", () => {
  test("each syntax colour meets WCAG AA on every code background", async () => {
    expect(await failuresFor(syntaxTokens)).toEqual([]);
  });

  test("each text colour meets WCAG AA on every page and panel background", async () => {
    expect(await failuresFor(textTokens)).toEqual([]);
  });

  test("control edges stand out against each background", async () => {
    expect(await failuresFor(["edge"], 3)).toEqual([]);
  });
});
