import { z } from "zod";

/** What YES saves once per client so every job order starts filled in (`/staff/clients/:id/job-settings`). */

export const JOB_TYPES = ["Temp to Perm", "Short Term", "Seasonal", "Direct Hire"] as const;
/** Avionté knows these by number and people know them by name, so both are saved. */
export const REFS = [
  ["office", "Office"],
  ["contact", "Client contact"],
  ["workersCompCode", "Workers' comp code"],
  ["salesRep", "Sales rep"],
  ["jobOwner", "Job owner"],
  ["overtimeRule", "US FED overtime rule"],
] as const;
export const DETAILS = [
  ["backgroundCheck", "Background check"],
  ["drugTest", "Drug test"],
  ["shiftDetail", "Shift"],
  ["resume", "Resume"],
  ["spanish", "Spanish"],
] as const;
export const DETAIL_TYPES = ["text", "checkbox", "numeric", "minmax", "time"] as const;

const id = z.number().int().positive();
const text = z.string();
const ref = z.object({ id, name: text }).optional();
const detail = z.object({ id, name: text, type: text, defaultValue: text.optional() }).optional();
const each = <K extends string, T extends z.ZodType>(keys: readonly K[], schema: T) =>
  z.object(Object.fromEntries(keys.map((key) => [key, schema])) as Record<K, T>);

export const jobSettingsRecord = z.object({
  clientId: id,
  avionteCompanyId: id.nullable(),
  datalinkCompanyKey: id.nullable(),
  settings: z.object({
    template: text.optional(),
    office: ref,
    contact: ref,
    workersCompCode: ref,
    salesRep: ref,
    jobOwner: ref,
    overtimeRule: ref,
    openStatusId: id.optional(),
    defaultJobType: z.enum(JOB_TYPES).optional(),
    jobTypeIds: each(JOB_TYPES, id.optional()).optional(),
    markup: z.number().optional(),
    payBands: z
      .array(z.object({ title: text, min: z.number(), target: z.number(), max: z.number() }))
      .optional(),
    customDetails: each(
      DETAILS.map(([key]) => key),
      detail,
    ).optional(),
    requirePositionCategory: z.boolean().optional(),
    positionCategories: z.array(z.object({ id, name: text })).optional(),
  }),
  sites: z.array(
    z.object({
      siteId: id,
      name: text,
      address: text,
      contactName: text,
      contactPhone: text,
      avionteBranchId: id.nullable(),
      avionteAddressId: id.nullable(),
      datalinkBranchKey: text.nullable(),
      datalinkLocation: text.nullable(),
    }),
  ),
  /** What the client sees in Headcount. Missing until the platform sends it. */
  headcount: z
    .object({
      conversionHours: id.nullable(),
      showTimerackId: z.boolean(),
      vmsClientKey: text.nullable(),
    })
    .optional(),
  updatedAt: text.nullable(),
});
export type JobSettingsRecord = z.infer<typeof jobSettingsRecord>;

/** Every input by its path, for example `office.id` or `site.3.address`, as the text people type. */
export interface JobSettingsForm {
  values: Record<string, string>;
  bands: { title: string; min: string; target: string; max: string }[];
}

const SITE_TEXT = ["address", "contactName", "contactPhone"] as const;
const SITE_IDS = ["avionteBranchId", "avionteAddressId"] as const;
const SITE_KEYS = ["datalinkBranchKey", "datalinkLocation"] as const;

export function settingsForm({ settings: s, sites, ...ids }: JobSettingsRecord): JobSettingsForm {
  const values: Record<string, string> = {};
  const put = (key: string, value: string | number | null | undefined) => {
    values[key] = String(value ?? "");
  };
  put("avionteCompanyId", ids.avionteCompanyId);
  put("datalinkCompanyKey", ids.datalinkCompanyKey);
  if (ids.headcount) {
    put("conversionHours", ids.headcount.conversionHours);
    put("showTimerackId", ids.headcount.showTimerackId ? "yes" : "");
    put("vmsClientKey", ids.headcount.vmsClientKey);
  }
  put("template", s.template);
  put("openStatusId", s.openStatusId);
  put("defaultJobType", s.defaultJobType);
  put("markup", s.markup);
  for (const [key] of REFS) {
    put(`${key}.name`, s[key]?.name);
    put(`${key}.id`, s[key]?.id);
  }
  for (const type of JOB_TYPES) put(`jobType.${type}`, s.jobTypeIds?.[type]);
  for (const [key] of DETAILS) {
    const saved = s.customDetails?.[key];
    put(`${key}.name`, saved?.name);
    put(`${key}.id`, saved?.id);
    put(`${key}.type`, saved?.type ?? "text");
    put(`${key}.defaultValue`, saved?.defaultValue);
  }
  for (const site of sites)
    for (const key of [...SITE_TEXT, ...SITE_IDS, ...SITE_KEYS])
      put(`site.${site.siteId}.${key}`, site[key]);
  const bands = (s.payBands ?? []).map((b) => ({
    title: b.title,
    min: String(b.min),
    target: String(b.target),
    max: String(b.max),
  }));
  return { values, bands };
}

const MAX_ID = 2_147_483_647;
const decimal = /^\d+(\.\d{1,2})?$/;

/**
 * The body to save and what is wrong with the form, by input. The settings replace the saved ones,
 * so an emptied value is left out. Company IDs and sites are sent only when they changed.
 */
export function settingsBody(form: JobSettingsForm, saved: JobSettingsRecord) {
  const problems: Record<string, string> = {};
  const before = settingsForm(saved).values;
  const value = (key: string) => (form.values[key] ?? "").trim();
  const changed = (key: string) => value(key) !== (before[key] ?? "").trim();
  const number = (key: string) => {
    const typed = value(key);
    if (!typed) return undefined;
    if (/^[1-9]\d*$/.test(typed) && Number(typed) <= MAX_ID) return Number(typed);
    problems[key] = "Enter the number from Avionté";
    return undefined;
  };
  const pair = (key: string, extra = "") => {
    const name = value(`${key}.name`);
    const known = number(`${key}.id`);
    if (!name && !value(`${key}.id`) && !extra) return undefined;
    if (!name) problems[`${key}.name`] = "Enter its name";
    if (!value(`${key}.id`)) problems[`${key}.id`] = "Enter its Avionté ID";
    return { id: known, name };
  };

  const settings: Record<string, unknown> = {};
  const set = (key: string, item: unknown) => {
    if (item !== undefined && item !== "") settings[key] = item;
  };
  set("template", value("template"));
  for (const [key] of REFS) set(key, pair(key));
  set("openStatusId", number("openStatusId"));
  set("defaultJobType", value("defaultJobType"));
  const types = JOB_TYPES.flatMap((type) => {
    const known = number(`jobType.${type}`);
    return known === undefined ? [] : [[type, known]];
  });
  if (types.length) settings["jobTypeIds"] = Object.fromEntries(types);
  const markup = value("markup");
  if (markup && (!decimal.test(markup) || Number(markup) > 500))
    problems["markup"] = "Enter a percent from 0 to 500";
  else if (markup) settings["markup"] = Number(markup);
  const details = DETAILS.flatMap(([key]) => {
    const defaultValue = value(`${key}.defaultValue`);
    // Keep Avionté's exact detail name, including trailing CR/LF.
    const name = form.values[`${key}.name`] ?? "";
    const known = number(`${key}.id`);
    if (!name.trim() && !value(`${key}.id`) && !defaultValue) return [];
    if (!name.trim()) problems[`${key}.name`] = "Enter its name";
    if (!value(`${key}.id`)) problems[`${key}.id`] = "Enter its Avionté ID";
    return [
      [key, { id: known, name, type: value(`${key}.type`), ...(defaultValue && { defaultValue }) }],
    ];
  });
  if (details.length) settings["customDetails"] = Object.fromEntries(details);

  const titles = new Set<string>();
  const bands = form.bands.map((band, i) => {
    const title = band.title.trim();
    const [min, target, max] = [band.min, band.target, band.max].map((typed) => {
      const pay = typed.trim();
      return decimal.test(pay) && Number(pay) >= 1 && Number(pay) <= 1000 ? Number(pay) : null;
    }) as [number | null, number | null, number | null];
    // A job order uses the first band with its title, so a second one would never apply.
    if (!title) problems[`band.${i}`] = "Enter the job title";
    else if (titles.has(title.toLowerCase())) problems[`band.${i}`] = "This title is listed twice";
    else if (min === null || target === null || max === null)
      problems[`band.${i}`] = "Enter three pay rates from 1 to 1000";
    else if (min > target || target > max)
      problems[`band.${i}`] = "Pay must run from min to target to max";
    titles.add(title.toLowerCase());
    return { title, min, target, max };
  });
  if (bands.length) settings["payBands"] = bands;
  if (saved.settings.positionCategories?.length) {
    settings["positionCategories"] = saved.settings.positionCategories;
  }
  if (saved.settings.requirePositionCategory) settings["requirePositionCategory"] = true;

  const body: Record<string, unknown> = { settings };
  for (const key of ["avionteCompanyId", "datalinkCompanyKey"]) {
    const known = number(key);
    if (changed(key)) body[key] = known ?? null;
  }
  if (saved.headcount && ["conversionHours", "showTimerackId", "vmsClientKey"].some(changed)) {
    const hours = value("conversionHours");
    const vmsClientKey = value("vmsClientKey");
    if (hours && !(/^[1-9]\d*$/.test(hours) && Number(hours) <= 10_000))
      problems["conversionHours"] = "Enter whole hours from 1 to 10,000";
    if (vmsClientKey && !/^[A-Za-z0-9_-]{1,50}$/.test(vmsClientKey))
      problems["vmsClientKey"] = "Use letters, numbers, - and _";
    body["headcount"] = {
      conversionHours: hours ? Number(hours) : null,
      showTimerackId: value("showTimerackId") === "yes",
      vmsClientKey: vmsClientKey || null,
    };
  }
  const sites = saved.sites.flatMap(({ siteId }) => {
    const site: Record<string, unknown> = {};
    const path = (key: string) => `site.${siteId}.${key}`;
    for (const key of SITE_TEXT) if (changed(path(key))) site[key] = value(path(key));
    for (const key of SITE_IDS) {
      const known = number(path(key));
      if (changed(path(key))) site[key] = known ?? null;
    }
    for (const key of SITE_KEYS) if (changed(path(key))) site[key] = value(path(key)) || null;
    return Object.keys(site).length ? [{ siteId, ...site }] : [];
  });
  if (sites.length) body["sites"] = sites;
  return { body, problems };
}

export const sameForm = (a: JobSettingsForm, b: JobSettingsForm) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * What stops a job order from being created for this client, because it can only be set here.
 * The other settings are defaults: when they are empty, staff type them on each order.
 */
export function settingsGaps({ settings: s, sites, avionteCompanyId }: JobSettingsRecord) {
  return [
    ...(avionteCompanyId ? [] : ["Avionté company ID"]),
    ...(s.openStatusId ? [] : ["Open status ID"]),
    ...(s.overtimeRule ? [] : ["US FED overtime rule"]),
    ...JOB_TYPES.filter((type) => !s.jobTypeIds?.[type]).map((type) => `Job type ${type}`),
    ...DETAILS.filter(([key]) => !s.customDetails?.[key]).map(([, label]) => `${label} detail`),
    ...sites.flatMap((site) => [
      ...(site.avionteBranchId ? [] : [`${site.name}: branch ID`]),
      ...(site.avionteAddressId ? [] : [`${site.name}: address ID`]),
    ]),
  ];
}
