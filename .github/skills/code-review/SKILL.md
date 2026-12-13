---
name: code-review
description: Review Slater Sites pull requests and diffs for regressions in Astro rendering, content, accessibility, localized routes, metadata and Cloudflare Worker behavior. Use for Copilot code review and review-only requests.
---

# Review a Slater Sites pull request

Compare the cumulative diff with the base and the requested outcome. Trace a concrete input through the affected code before reporting a defect. Keep reviews read-only unless remediation was requested.

## Check the behavior at risk

Select only the relevant checks.

- **Ian Site** — Keep blog RSS limited to posts and the résumé out of the sitemap. Check MDX slide IDs, hash navigation and focus when reviewing the résumé.
- **Dad Site** — Preserve poem hard breaks and stanzas. Check ordinary tags and the independent `decorativeImage` registry key separately. Consider works without dates or covers and video entries with a different detail layout. Check Dark Reader separately when styles overlap.
- **Both personal sites** — Verify that gallery links still accept slugs and one-based numbers. For URL changes, check canonical, RSS and sitemap destinations, redirect status and query preservation, and a genuine 404. A static asset may satisfy a request before middleware runs.
- **Global Field Guide** — Distinguish a physical translation from an inherited guide. Check both the requested edition and the source shown to readers. For example, a missing Canadian French guide should try French from France before US English. Preserve system metadata.
- **UI** — Look for clipped content, lost keyboard access, invisible focus, missing alternatives, contrast problems and motion that ignores user preferences.
- **Shared changes** — Trace each affected workspace. Check whether a future change to one rule now requires editing multiple independent copies. For build changes, check the root workspace install, each affected app’s build output and the built Worker tests.

## Report useful findings

Lead with the reader or maintainer impact. Give the changed location, triggering input, actual versus expected behavior and a proportionate fix or regression test. Distinguish a must-fix regression from a useful follow-up. Avoid speculative rewrites and style-only findings.

Check whether tests exercise the claimed behavior. A dev-server test alone cannot establish how a built Worker routes a request. If no actionable defect is evident, say so and identify any material uncertainty.
