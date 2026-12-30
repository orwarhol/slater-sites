# Slater Sites changelog

Selected changes to `main`, newest first. Historical dates are UTC merge dates. Each entry links to the review and the code that landed. Validation notes describe the versions tested at the time.

For a significant change, add a short entry in the same PR. Record the affected area, why it changed, the checks that mattered and any remaining limitation or condition for removing a workaround. Link the PR once its number is known. Use the PR number until the merge date and commit are available. Record reversals as new entries.

## Unreleased

### Shared SVG selector resolution · [PR #221](https://github.com/orwarhol/slater-sites/pull/221)

Scoped `css-select` 7.0.0 to SVGO 4.1.0, resolving its `domutils` 3.2.2 copy to 4.1.2 without moving unrelated dependencies. The previous selector cannot safely use domutils 4 alone: an ordinary default-adapter query fails. On Node 22.23.4, the new selector passes that query and Astro's SVG style-inlining check, consistent with the selector checks in [PR #218](https://github.com/orwarhol/slater-sites/pull/218).

For this change only, the owner authorized a seeded-lock exception: npm 11.19.1 generated the targeted update with `npm update css-select --package-lock-only --progress=false --prefer-offline`; Node 22.23.4/npm 10.9.2 still performs the clean install without rewriting it. On the baseline as well as the candidate, a from-scratch npm 10.9.2 resolution hit Arborist `edgesOut` while resolving optional Vitest peers; that resolver error is not itself an SVG consumer failure. Its seeded update removed native `libc` metadata, while from-scratch alternatives introduced unrelated graph churn. The targeted npm 11 result preserved all 34 `libc` entries and the Satteri guard added in [61bb1bb](https://github.com/orwarhol/slater-sites/commit/61bb1bbf47636ef9e8f601819cfffd301acf4e13). PR #218 also used a targeted generated graph to preserve native metadata. This exception does not change the repository's normal regeneration rule.

The shared-lock and native-platform tests, all workspace units, full and production audits, Ian and Dad integration, Ian browser tests, three builds and 40 built-Worker checks passed. The first Worker browser run lacked its matching browser; the browser stage passed after installing that browser in the disposable clone cache. SVGO uses a separate selector adapter when optimizing SVGs, and its installed browser bundle is prebuilt; neither is changed by the npm graph override. No bundle markers were found in the generated site outputs, and these configurations do not enable Astro's SVG optimizer. Reassess that boundary if SVG optimization or external SVG inputs are introduced. Remove the scoped override and its lockfile guard when a compatible upstream selector is supplied natively; roll back the manifest and lockfile together if compatibility regresses.

## 2026-12-29

### Ian Site redirect tests · [PR #219](https://github.com/orwarhol/slater-sites/pull/219) · [ed04634](https://github.com/orwarhol/slater-sites/commit/ed04634f5808ca90d979a0fca8910b85afa437e6)

Moved the integration server from port 4322 to 4392. The change isolated concurrent local suites without changing the deployed Worker.

## 2026-12-13

### Shared dependency overrides · [PR #218](https://github.com/orwarhol/slater-sites/pull/218) · [f6b4bd8](https://github.com/orwarhol/slater-sites/commit/f6b4bd8d2e7f1070b51fefa84cdda72b37d1bee2)

Updated `ws` and `fast-xml-parser` in the shared dependency graph. A root override moved `css-what` from 7.0.0 to 8.1.0 even though SVGO 4.1.0 and `css-select` 6.0.0 requested `^7.0.0`. The PR reports identical SVG style inlining before and after, a passing CommonJS selector compilation check and a clean install across all three workspaces. Those checks covered the exercised selectors on Node 22.23.4.

### Workspace validation · [PR #217](https://github.com/orwarhol/slater-sites/pull/217) · [84d0bbe](https://github.com/orwarhol/slater-sites/commit/84d0bbe819bd028bbd4f5390032c048a2d6c053f)

Added implementation, review and validation guidance. The shared lockfile gets one clean install at the root. Site builds remain app-specific.

## 2026-12-01

### Static delivery and discovery · [PR #215](https://github.com/orwarhol/slater-sites/pull/215) · [7311f5e](https://github.com/orwarhol/slater-sites/commit/7311f5e37ea95218d68d0ba369d694fdf93d5dc3)

Dad Site began prerendering public HTML and RSS, including collection detail routes. Ian Site retained its blog-only feed and résumé sitemap exclusion.

## 2026-11-26

### Optional video on Dad Site · [PR #211](https://github.com/orwarhol/slater-sites/pull/211) · [8ee9e62](https://github.com/orwarhol/slater-sites/commit/8ee9e629dad59c888c382f1ca654c63fbe15d896)

Added a validated `videoUrl` field to poetry and novels for Cloudflare Stream playback on detail pages.

## 2026-11-25

### Poetry artwork · [PR #210](https://github.com/orwarhol/slater-sites/pull/210) · [c1dc10f](https://github.com/orwarhol/slater-sites/commit/c1dc10f04e9fe337325b6ca14e1861d17b412649)

Completed the decorative image registry for Dad Site. Kept decorative mappings separate from primary image selections.
