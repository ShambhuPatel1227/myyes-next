# Working in this project

- Import `Link`, `useNavigate`, `useSearch` and friends from `@/lib/navigation`, not from
  `next/link` or `next/navigation`: they keep URL filters typed and respect unsaved forms.
- New URL filters go in `searchSchema` (`src/domain/myyes.ts`).
- A new page is `src/app/<area>/<name>/page.tsx` plus an entry in `src/components/myyes/nav.ts`. Its key must be in the backend's module registry (`docs/module-registry.md` there); a test checks menus, pages and buttons against `src/domain/access-registry.json`.
- `src/lib/pop-guard.ts` must stay registered in `src/instrumentation-client.ts`: it has to run
  before Next's own back-button listener.
- Session data lives in `DemoProvider` (`context.tsx`). Never write it to localStorage.
  The one thing kept there is whether a user has closed the product tour (`src/lib/tour-status.ts`).
- Staff (`superadmin`) and client (`clientadmin`) sign-ins are independent: each has its own cookie,
  tokens, lock and channel in `src/api/platform.ts`. Always pass the right area to `api()`. A staff
  preview of the portal uses `superadmin`.
- Permission checks go through `can()`. Rules belong in `src/domain`, not in components.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
