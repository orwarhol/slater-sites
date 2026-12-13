---
name: implementation
description: Implement Slater Sites features, bug fixes and requested PR repairs in the affected Astro workspace. Use for source, content, styling, routing or build changes.
---

# Implement a Slater Sites change

## Locate the behavior

1. Confirm the target app, branch, requested outcome and what should stay unchanged. For a repair, check the report against the current code and reproduce the failure when practical.
2. Trace one real example from its source to the rendered page or HTTP response. Read the closest tests. Check callers before changing a shared helper, schema or workspace dependency.
3. Extend the code that already owns the behavior. For example, use the personal site's `src/data/redirects.ts` for legacy paths and the Field Guide's `src/lib/locales.ts` for fallback order. Avoid copying a decision into page templates.

## Make and verify the change

- Work through one observable behavior at a time. Add or extend a regression test where the defect can recur. For a schema change, exercise existing entries with omitted optional fields as well as the new case.
- Preserve collection IDs, intentional line breaks, accessible names and existing deep links unless the task changes them. For a route move, check internal links, redirects, discovery metadata and the old URL with a query string.
- Check the affected layout and interactions in a browser for UI work. Include narrow and wide screens and relevant reader modes. Keep app-specific styling local.
- If the preferred implementation fails, use the evidence to try another supported approach within scope, then a distinct fallback if useful. Stop when the behavior is proven or further work would require a new product decision, wider access or weaker acceptance criteria. Report any remaining blocker.

## Finish the PR

Inspect the full diff against the base. For shared changes, trace one likely next edit, such as adding a locale. If the change now requires duplicating a rule in several places, fix that duplication where practical. Keep unrelated cleanup out.

Update affected authoring or setup guidance. Follow [validation](../validation-orchestration/SKILL.md) for the relevant checks. When delivering a PR, use the [template](../../pull_request_template.md). For requested review fixes, identify what was corrected, the evidence for it and any unresolved feedback.
