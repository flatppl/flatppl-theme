import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const output = resolve(root, "_site");

await rm(output, { recursive: true, force: true });
await cp(resolve(root, "dist"), output, { recursive: true });

const preview = await readFile(resolve(root, "preview", "index.html"), "utf8");
await writeFile(resolve(output, "index.html"), preview.replaceAll("../", "./"));
await writeFile(resolve(output, ".nojekyll"), "");

// GitHub Pages serves this project's 404.html for missing URLs under /flatppl-theme/.
const [notFound, header, footer] = await Promise.all(
  ["404.html", "header.html", "footer.html"].map((file) => readFile(resolve(output, file), "utf8")),
);
await writeFile(resolve(output, "404.html"), notFound
  .replaceAll("{{active}}", "site")
  .replaceAll("{{theme}}", "/flatppl-theme")
  .replace("<!-- flatppl-theme:header -->", header.trim())
  .replace("<!-- flatppl-theme:footer -->", footer.trim()));
