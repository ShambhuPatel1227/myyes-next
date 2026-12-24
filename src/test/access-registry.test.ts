import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import registry from "@/domain/access-registry.json";
import { adminGroups, portalGroups } from "@/components/myyes/nav";

// `access-registry.json` is written by `npm run access:export` in myyes-weam-backend.
const keysFor = (audience: string) =>
  new Set(
    registry.modules
      .filter((m) => m.audience === audience)
      .flatMap((m) => m.permissions.flatMap((p) => [...p.uiKeys, ...p.adminUiKeys])),
  );
const client = keysFor("client");
const staff = keysFor("staff");
const src = join(__dirname, "..");
const read = (file: string) => readFileSync(join(src, file), "utf8");
const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("test"))
  .map((file) => ({ file, text: read(file) }));

/** The path-to-key tables in guard.tsx. */
const guard = read("components/myyes/guard.tsx");
const table = (name: string): Record<string, string> => {
  const body = new RegExp(`const ${name}[^=]*= \\{([^}]*)\\}`).exec(guard)?.[1] ?? "";
  return Object.fromEntries(
    [...body.matchAll(/"?([\w-]+)"?: "([\w-]+)"/g)].map((m) => [m[1]!, m[2]!]),
  );
};
/** Pages without a permission: signing in, and choosing a client to preview. */
const OPEN = [
  "accept-invite",
  "forgot-password",
  "login",
  "reset-password",
  "select-client",
  "setup-password",
];

describe("the frontend against the module registry", () => {
  it("uses only registered keys in the menus", () => {
    const unknown = (groups: typeof portalGroups | typeof adminGroups, keys: Set<string>) =>
      groups.flatMap((g) => g.items.map((i) => i[3] as string)).filter((k) => !keys.has(k));
    expect(unknown(portalGroups, client)).toEqual([]);
    expect(unknown(adminGroups, staff)).toEqual([]);
  });

  it.each([
    ["portal", "portalKeys", client],
    ["admin", "adminKeys", staff],
  ] as const)("has a registered key for every %s page", (area, name, keys) => {
    const map = table(name);
    expect(Object.keys(map).length).toBeGreaterThan(0);
    const pages = readdirSync(join(src, "app", area), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !OPEN.includes(d.name))
      .map((d) => d.name);
    expect(pages.length).toBeGreaterThan(10);
    expect(pages.filter((page) => !keys.has(map[page] ?? page))).toEqual([]);
  });

  it("uses only registered keys for buttons and sections", () => {
    const used = sources.flatMap(({ file, text }) =>
      [...text.matchAll(/\b(?:can\(\s*[\w.!]+,|sees\(|show\()\s*"([^"]+)"/g)].map((m) => ({
        file,
        key: m[1]!,
      })),
    );
    expect(used.length).toBeGreaterThan(40);
    expect(used.filter(({ key }) => !client.has(key) && !staff.has(key))).toEqual([]);
  });

  it("uses every key of a live module somewhere", () => {
    const text = sources.map((s) => s.text).join("\n");
    const pages = ["portal", "admin"].flatMap((a) => readdirSync(join(src, "app", a)));
    const unused = registry.modules
      .filter((m) => m.live)
      .flatMap((m) => m.permissions.flatMap((p) => [...p.uiKeys, ...p.adminUiKeys]))
      .filter((k) => !text.includes(`"${k}"`) && !pages.includes(k) && !text.includes(`${k}:`));
    expect([...new Set(unused)]).toEqual([]);
  });

  it("lists every permission once", () => {
    const codes = registry.modules.flatMap((m) => m.permissions.map((p) => p.code));
    expect(new Set(codes).size).toBe(codes.length);
  });
});
