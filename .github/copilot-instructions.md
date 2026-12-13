# Slater Sites

Work within the requested app or shared files. These Astro and TypeScript sites use npm workspaces and one root lockfile. Each builds from its own directory for a separate Cloudflare Worker.

- `apps/ian-site` contains the blog, creative projects, gallery and MDX résumé.
- `apps/dad-site` contains poetry, novels and movies, and a gallery.
- `apps/global-field-guide` serves regional travel guides with locale fallback.

## Choose the relevant workflow

- [Implementation](skills/implementation/SKILL.md) for features, fixes and review remediation.
- [Code review](skills/code-review/SKILL.md) for reviewing a PR or diff. Report findings without editing unless asked to fix them.
- [Validation](skills/validation-orchestration/SKILL.md) for choosing and running checks, investigating failures and reporting results.

## Repository conventions

- Check versions and scripts in the root and affected app manifests. Use the [README](../README.md) for setup. Keep scripts and configuration app-local where possible. Preserve the adapter, Wrangler settings and postbuild asset handling.
- Follow existing TypeScript and Astro patterns. Check `src/content.config.ts` and the readers of a collection before changing its shape. Preserve authored text, Markdown whitespace, routes and metadata outside the request.
- Prefer the app's `src/styles/global.css` tokens and stable classes for reusable styles. Preserve contrast, keyboard navigation, visible focus, reduced motion and responsive layouts.
- Keep equivalent behavior consistent where the personal sites share a pattern. Test affected consumers of shared changes. Similarity alone does not expand the scope of edits.
- For delivery, open or update one PR using the [template](pull_request_template.md). Report actual checks and material gaps. Merge, deployment and Cloudflare configuration changes require separate authorization.

## Dependency management

- Consolidate all open Dependabot updates across workspaces into one PR. Run `npm audit` and address open Dependabot security alerts in the same change. Never merge individual Dependabot PRs. Close superseded originals only when authorized.
- Keep transitive security overrides in the root `package.json`. Check the dependency tree and use nested overrides where consumers need incompatible versions.
- When changing overrides, regenerate the root lockfile from scratch in a clean checkout with `npm install --package-lock-only`. Inspect the resolved versions and unrelated churn, rerun `npm audit` and follow the README’s lockfile verification steps from the repository root.

Follow the [GitHub Community Guidelines](https://docs.github.com/en/site-policy/github-terms/github-community-guidelines).
