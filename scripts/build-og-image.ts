import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const WIDTH = 1200;
const HEIGHT = 630;
const LOGO = 460;
const BOARD = "#224535";

const root = resolve(import.meta.dir, "..");
const assets = join(root, "assets");
const master = await readFile(join(assets, "logo-master.svg"), "utf8");

// The textured board would show as a square on the wider card, so the card and logo share one flat ground.
const logo = master
  .replace('data-board="on"', 'data-board="off"')
  .replace('data-background="on"', 'data-background="off"')
  .replace(/ width="256" height="256"/, ` x="${(WIDTH - LOGO) / 2}" y="${(HEIGHT - LOGO) / 2}" width="${LOGO}" height="${LOGO}"`);
if (logo === master) throw new Error("logo-master.svg no longer has the expected root attributes");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${BOARD}"/>
  ${logo}
</svg>
`;

const temporary = await mkdtemp(join(tmpdir(), "flatppl-og-"));
try {
  const source = join(temporary, "og-image.svg");
  await writeFile(source, svg);
  const process = Bun.spawn([
    "rsvg-convert", "--width", String(WIDTH), "--height", String(HEIGHT), source,
    "--output", join(assets, "og-image.png"),
  ], { stdout: "pipe", stderr: "pipe" });
  const [code, error] = await Promise.all([process.exited, new Response(process.stderr).text()]);
  if (code !== 0) throw new Error(`rendering the preview image failed: ${error}`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
