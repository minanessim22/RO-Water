## Summary

<!-- What does this pull request change and why? Link the issue if there is one. -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Refactor / tests
- [ ] Documentation / CI / tooling
- [ ] Dependency update

## Checklist

- [ ] `pnpm run typecheck` passes
- [ ] `pnpm run build` passes (includes `generate-sw.mjs` and `verify-dist.mjs`)
- [ ] `pnpm test` passes (build `dist/` first, the service-worker test reads it)
- [ ] Tests were added or updated when domain logic changed
- [ ] Documentation updated when behaviour, storage keys or the Supabase contract changed (`README.md`, `docs/`, the sub-package `README.md`)
- [ ] No secrets, plant data, emails or tokens are included
- [ ] CSP rules are unchanged: no inline script, no `eval`, no new external origin
- [ ] UI changes work in both themes and on a phone viewport

## Screenshots / recordings (UI changes)

<!-- Drag images here. Remove sensitive plant data first. -->
