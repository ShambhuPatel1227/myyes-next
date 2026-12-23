# myYES client portal and staff console (Next.js)

The Next.js version of `myyes-client-compass`. Same screens, sample data and rules; the TanStack
Start and Lovable parts are gone.

```sh
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
npm run lint && npm run typecheck && npm test
```

Sample accounts are listed on the sign-in pages (`/portal/login`, `/admin/login`). All data is
fictional and lives in memory: a full page reload signs you out and resets it.

## Layout

| Path                                  | What it holds                                              |
| ------------------------------------- | ---------------------------------------------------------- |
| `src/app`                             | Routes. Pages are thin: metadata plus one screen component |
| `src/components/myyes`                | The screens and the shell                                  |
| `src/domain`                          | Business rules as pure functions, with tests in `src/test` |
| `src/api`                             | Sample data, to be replaced by live services               |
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
