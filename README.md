# FlatPPL theme

Whiteboard III (light) and Slate (dark) share the same tokens across FlatPPL sites.
Use `--fp-edge` for interactive boundaries and `--fp-border` for decorative rules.

The [example site](https://flatppl.org/flatppl-theme/) shows the current
shell, theme switch, syntax colours, and shared components.

This repository owns the design tokens, product header and footer, shared web
components, theme script, and brand assets. Consumer repositories vendor pinned
release bundles. They keep their host adapters and page layouts locally.

Do not load this theme from a CDN or use this repository as a submodule. Each
consumer build must remain self-contained and reproducible.

## Files

- `tokens.css` defines the shared light and dark values.
- `syntax-map.json` maps grammar scopes and host classes to syntax tokens.
- `components.css` defines shared controls and prose components.
- `header.html` and `footer.html` define the product shell fragments.
- `head-meta.html` holds the description, link-card and canonical tags.
- `404.html` is the shared page for missing URLs.
- `shell.css` and `shell.js` style and operate the product shell.
- `assets/` contains the brand mark, wordmark, original art, and favicon set.
- `scripts/` builds and verifies the release bundle.

Host adapters must set `data-fp-active="site|spec|learn|play|docs"` on the root
element. `shell.js` then adds `aria-current="page"` to the active product link.
Load `shell.js` synchronously in the document head to apply the saved theme
before rendering.

Body text in `.fp-prose` uses `--fp-size-prose`. Every text token reaches
WCAG AA contrast (4.5:1) on `--fp-bg`, `--fp-surface` and `--fp-surface-2` in
both themes, and `test/contrast.test.ts` checks this.

### Reading pages

Add `.fp-reading` to the body. Put a labelled `nav.fp-contents` with a
unique ID before `main`. Use `.fp-contents-list` for the section links.
The shell adds the Contents pill and close button. Set `data-fp-sections`
on the nav to track a flat list of headings. Nested outlines can set
`aria-current` themselves. To remember the desktop choice, give
`data-fp-storage` a local storage key.

### Page metadata

Put `head-meta.html` in each page head and fill its placeholders with
HTML-escaped values:

- `{{title}}`: the page title without the site suffix.
- `{{description}}`: one sentence about the page.
- `{{url}}`: the absolute canonical URL of the page.
- `{{image}}`: the absolute URL of the site's copy of `assets/og-image.png`.

`assets/og-image.png` is the 1200x630 link-card image. Run `bun run og-image`
with `rsvg-convert` installed to rebuild it from `assets/logo-master.svg`.

### Missing pages

Publish `404.html` at the site root. GitHub Pages serves it for every missing
URL at any path depth, so its links are absolute or root-relative. Fill its
placeholders, and replace `<!-- flatppl-theme:header -->` and
`<!-- flatppl-theme:footer -->` with `header.html` and `footer.html`:

- `{{active}}`: the `data-fp-active` value of the site.
- `{{theme}}`: the root-relative path of the site's bundle copy, without a
  trailing slash, such as `/theme`.

## Development

```sh
bun install --frozen-lockfile
bun test
bun run check
bun run preview
```

Open `http://localhost:8002/preview/` for the shell preview.

`bun run build` writes `dist/manifest.json` with the source commit and a
SHA-256 digest for every bundled file. Test the bundle with `FLATPPL_THEME_DIR`
in Site, Spec, Learn and Playground. Run `bun run scripts/verify-bundle.ts dist`
to check the bundle here.

Test Python with `FLATPPL_THEME_DIR` as well. For Examples, stage `tokens.css`
and `shell.js` in `assets/theme/` before building with Jekyll.

After all six sites accept the candidate, tag the checked commit with
`v<package version>`. The release workflow publishes the archive.

### Roll out a published release

Run these commands from this repository with Bun, Node, Git, tar and
an authenticated GitHub CLI. Configure Git commit signing and use an
account that can push workflow changes to the six repositories.

```sh
bun run rollout v0.1.16 --dry-run
bun run rollout v0.1.16
```

Replace the example tag with the release to deploy. The optional dry run
prints the diffs. Both commands check the archive digest and bundle, update
the pins in temporary clones of `main`, and run the three consumers' fetch
checks. The second command pushes signed commits and opens PRs for the
sites that need changes. It reuses matching open PRs.

After reviewing the PRs, run the merge command to approve the rollout.

```sh
bun run rollout:merge v0.1.16
```

It checks the PR diffs, review requirements and CI results before merging.
It squash-merges the checked revisions, waits for Pages and compares the
live tokens and shell with the release. Python embeds the colours in HTML.
Rerun the merge command to check sites that already use the release.

| Site | Theme pin |
| --- | --- |
| flatppl.github.io | `src/fetch-theme.ts` |
| flatppl-design | `docs/templates/fetch-theme.js` |
| flatppl-js | `packages/web/scripts/fetch-theme.mts` |
| flatppl-resources | `.github/workflows/cheatsheets.yml` |
| flatppl-examples | `.github/workflows/pages.yml` |
| flatppl-python | `.github/workflows/docs.yml` |

Use the archive SHA-256 for the three workflow pins. For the other three,
set `FLATPPL_THEME_NO_SIBLING=1` to test the release instead of a local checkout.

## Licensing

`assets/logo-master.svg` is the editable logo source. Headers and favicons
share its flat graph and plot layers on the squircle background of
`assets/proposals/squircle.svg`, in `assets/logo.svg` and `assets/favicon.svg`.
That background is a superellipse with exponent 4.5, sampled at 128 points.
The 16 pixel icons keep the plot-only mark with a thicker curve, because the
graph smears at that size.
Run `bun run icons` with
`rsvg-convert` installed to regenerate the SVG, PNG, ICO, and touch icons.
The ICO contains 16, 32, and 48 pixel images.

The master keeps background, board texture, graph nodes, arrows, plot, text,
and solid outlines on named layers. Root `data-*` attributes toggle each layer
and effect. Chalk blur follows the grain, and the 0.9-unit outline stays inside
the shapes. The board uses seeded diagonal grain, fine dust, and faint wipe marks.

`assets/proposals/circle.svg` and `assets/proposals/squircle.svg` preserve
alternative header designs for future use. Current headers use the squircle
graph and plot mark beside the FlatPPL name.

Code, CSS, JavaScript, and HTML templates use the MIT License. FlatPPL brand
assets use the Creative Commons Attribution 4.0 International License. See
[`LICENSE.md`](LICENSE.md) for the file-level rules.
