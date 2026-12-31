# myYES client portal and staff console (Next.js)

The Next.js version of `myyes-client-compass`. Same screens, sample data and rules; the TanStack
Start and Lovable parts are gone.

```sh
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
npm run lint && npm run typecheck && npm test
```

## Authentication and access

Run the platform migrations through 008 before deploying the API, then deploy this frontend.
Clients (`/portal/login`) and YES staff (`/admin/login`) both use their platform email and password.
Each person then lands on the first page their role can open. There is no local sign-in fallback.

- Set `NEXT_PUBLIC_API_URL` at build time. Its default is `http://localhost:3001/api/v1`.
  The API's `APP_URL` and `CORS_ORIGIN` must match the frontend origin. Use HTTPS in production.
  Configure trusted proxies per the backend guide for per-visitor throttling.
- The Next.js session handler holds the rotating refresh token in an HttpOnly cookie.
  Staff and client users have separate ones (`myyes_superadmin_refresh`, `myyes_clientadmin_refresh`),
  so one browser can be signed in to both areas. Signing in or out of one never changes the other.
  Within one area, the latest sign-in replaces the earlier one in every tab.
  Access tokens stay in memory. The provider clears account state and platform query caches on logout.
- The area guard reads `/me` and `/access/scope`. Navigation and actions use the effective
  modules and permission keys from the platform. Assign existing screen keys on permission rows. Role administration
  follows the API's Super Admin policy.
- Account directories and role management use platform APIs. Operational records, reports,
  governance inventories and preview content still use the existing in-memory datasets.
  Client and site names connect that content to platform scope. Never use these datasets
  or frontend visibility checks to authorize server operations.

## Layout

| Path                                  | What it holds                                              |
| ------------------------------------- | ---------------------------------------------------------- |
| `src/app`                             | Routes. Pages are thin: metadata plus one screen component |
| `src/components/myyes`                | The screens and the shell                                  |
| `src/domain`                          | Business rules as pure functions, with tests in `src/test` |
| `src/api`                             | Platform service and local business data                   |
| `src/lib/navigation.tsx`, `search.ts` | Links, typed URL filters and the unsaved-form warning      |
| `src/proxy.ts`                        | Redirects from older addresses                             |

## Brand

Source: `Brand Guidelines 2024 Style Guide YES.pdf`.

- Colours are tokens in the myYES block of `src/styles.css`: `#2674B9`, `#004EA8`, `#002F6C`,
  `#000000`, `#90E0EF`. Change them there, never in components.
  `#2674B9` is the main colour (buttons, links, logo); `#004EA8` is its hover and small text on
  pale blue; `#002F6C` frames the sidebar and banners.
- Text is Roboto. Headings are Avenir Bold where the device has it; Nunito Sans stands in elsewhere
  until YES supplies a licensed Avenir web font (see `src/app/fonts.ts`).
- The logo is `public/images/yes-mark.png`, drawn by `LogoMark`. Never redraw or restyle it.
- Green, amber and red are for status only.

## Shared controls

Use these instead of new markup, so both portals keep one look:

- `components/myyes/controls.tsx`: `SearchInput`, `DateInput` and `DateRange` (typed as MM/DD/YYYY, values
  stay `YYYY-MM-DD`), `Picker` (a list with search from nine options on), `PageControls`.
- `components/myyes/primitives.tsx`: `Button` (`primary`, `small` for rows, `danger`, `busy`), `Badge`,
  `Modal`, `Empty`. `admin-ui.tsx`: `Choose` (a labelled filter), `DataTable`, `Drawer`, `Confirm`.
- Short fixed lists stay a plain `<select>`; the shared rules at the end of `src/styles.css` dress it.
  Heights come from `--control-h` and `--control-h-compact`.
