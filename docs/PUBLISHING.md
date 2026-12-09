# Publishing

Releases use [Changesets](https://github.com/changesets/changesets). Four packages are published to npm; the backends and sample apps are **not** published (they run from source in this repository).

| Package | Folder |
| --- | --- |
| `@kanoza/image-library` | `packages/core` |
| `@kanoza/image-library-react` | `packages/react` |
| `@kanoza/image-library-vue` | `packages/vue` |
| `@kanoza/image-library-angular` | `packages/angular/lib` (built with ng-packagr into `dist/`) |

## One-time setup

1. Own the `@kanoza` scope on npm (or change the scope in every `package.json` and import).
2. Sign in on the machine that will publish: `npm login`. Publishing needs two-factor authentication or an automation token; never commit a token.
3. Packages are public (`publishConfig.access: public`).

## Making a change releasable

Every pull request that changes a published package adds a changeset:

```bash
npm run changeset      # pick packages, choose major/minor/patch, write a one-line summary
```

Commit the generated file in `.changeset/`.

## Releasing

From an up-to-date `main` with CI green:

```bash
npm ci
npm run version-packages   # applies the changesets: bumps versions, updates CHANGELOGs and internal dependency ranges
git add -A && git commit -m "chore: version packages"
npm run release            # builds everything, then `changeset publish` publishes what changed and tags it
git push --follow-tags
```

`npm run release` runs `npm run build` first, which builds the core package, the React and Vue wrappers and the Angular library. `changeset publish` skips any version that is already on npm, so a failed run can be repeated.

Before publishing, check the tarball contents without uploading anything:

```bash
npm pack --dry-run -w @kanoza/image-library -w @kanoza/image-library-react -w @kanoza/image-library-vue -w @kanoza/image-library-angular
npm run size
npm run check:ssr
```

## The v1.0.0 release

The first release is a major changeset (`.changeset/v1.md`) that moves all four packages from `0.0.0` to `1.0.0`. Because the wrappers depend on the core package, `updateInternalDependencies` keeps their ranges in step.

## Checklist before `npm run release`

- [ ] CI is green on `main` (frontend, Python, C#, Java and end-to-end jobs).
- [ ] `npm run size` passes (the budgets are in `packages/core/scripts/check-size.mjs`).
- [ ] The README screenshots are current (`npm run screenshots`).
- [ ] `npm pack --dry-run` lists only `dist/` (and `scss/` for the core package), plus `README.md`, `LICENSE` and `package.json`. Each package folder holds a copy of the root `LICENSE`; update all copies together if it ever changes.
- [ ] You are logged in to npm with rights to the `@kanoza` scope.

## Automating it later

A GitHub Actions workflow using `changesets/action` can open a "Version Packages" pull request and publish on merge. It needs an `NPM_TOKEN` repository secret, so it is not enabled by default; add it when you are ready to give CI that access.
