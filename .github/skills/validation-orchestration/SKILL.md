---
name: validation-orchestration
description: Choose, run and report Slater Sites checks for a change or PR. Use to select workspace tests, verify Astro builds and Worker behavior, or recover a failed or incomplete validation run.
---

# Validate a Slater Sites change

Use the [root setup instructions](../../../README.md) and confirm scripts against the current manifests. Run commands from the repository root. Start with the smallest check that exercises the behavior and include any checks explicitly requested.

## Choose checks by change

| Workspace | Unit tests | Integration tests | Production build |
| --- | --- | --- | --- |
| Ian Site | `npm run test:ian` | `npm run test:ian:integration` | `npm run build:ian` |
| Dad Site | `npm run test:dad` | `npm run test:dad:integration` | `npm run build:dad` |
| Global Field Guide | `npm run test:global` | No separate integration script | `npm run build:global` |

- **Documentation or agent guidance only** — Check paths, links, commands, skill frontmatter and consistency with the source as applicable. Skip app builds for prose-only changes.
- **Code or content** — Run relevant tests and build affected apps. Builds include `astro check`. Dad's build starts with the decorative image validator. For a quick registry check use `npm run validate:decorative-images --workspace=dad-site`.
- **Interactive UI** — Exercise changed routes in Playwright, including keyboard use and responsive states. `npm run test:ian:playwright` runs Ian's dev-server browser suite. Check which interactions the specs actually cover.
- **Worker routing, rendering, discovery or deployment inputs** — Use `npm run test:worker`. It builds all three apps and runs Playwright against local Wrangler servers using the generated Worker configurations. Check coverage in [the smoke specs](../../../tests/worker-smoke). Skip duplicate builds on unchanged inputs. Verify any new behavior the existing specs miss.
- **Shared lockfile** — Follow the README’s root clean-install and `npm run test:ian` steps. Run the relevant checks for each affected workspace.

## Recover and report

Finish edits before expensive checks. Avoid concurrent runs that share ports, fixtures or build output. Capture command, tested revision or working changes, exit status and a concise result. If output is lost, check the original process or reporter before retrying. Do not start another copy while the first may still be running.

Fix in-scope failures and repeat affected checks after edits. Preserve failures, distinguish blocked or unverified checks from passes and name the remaining verification step. Keep local results separate from Cloudflare checks, deployment and live-site observations.
