import { describe, expect, it } from "vitest";
import {
  jobSettingsRecord,
  settingsBody,
  settingsForm,
  settingsGaps,
  type JobSettingsForm,
} from "@/domain/client-job-settings";

const saved = jobSettingsRecord.parse({
  clientId: 1,
  avionteCompanyId: 1001,
  datalinkCompanyKey: null,
  settings: {
    template: "Hourly",
    office: { id: 301, name: "North" },
    openStatusId: 1,
    jobTypeIds: { Seasonal: 13 },
    markup: 42.5,
    payBands: [{ title: "Packer", min: 17, target: 18.5, max: 20 }],
    customDetails: {
      resume: { id: 704, name: "Resume", type: "checkbox", defaultValue: "No" },
      shiftDetail: { id: 703, name: "Shifts\r\n", type: "text" },
    },
    requirePositionCategory: true,
    positionCategories: [{ id: 801, name: "Packer" }],
  },
  sites: [
    {
      siteId: 3,
      name: "Main Floor",
      address: "100 Example Way",
      contactName: "",
      contactPhone: "",
      avionteBranchId: 2003,
      avionteAddressId: null,
      datalinkBranchKey: "PACK",
      datalinkLocation: null,
    },
  ],
  updatedAt: null,
});
const edited = (values: Record<string, string>, bands?: JobSettingsForm["bands"]) => {
  const form = settingsForm(saved);
  return settingsBody({ values: { ...form.values, ...values }, bands: bands ?? form.bands }, saved);
};

describe("client job settings", () => {
  it("send back exactly what was saved when nothing changed", () => {
    expect(edited({})).toEqual({ body: { settings: saved.settings }, problems: {} });
  });
  it("keep the exact Avionté custom-detail name", () => {
    expect(edited({})["body"]).toMatchObject({
      settings: { customDetails: { shiftDetail: { name: "Shifts\r\n" } } },
    });
  });
  it("send company IDs and sites only when they changed, and null when emptied", () => {
    const { body, problems } = edited({
      avionteCompanyId: "",
      "site.3.avionteAddressId": "3003",
      "site.3.datalinkBranchKey": " ",
    });
    expect(problems).toEqual({});
    expect(body["avionteCompanyId"]).toBeNull();
    expect(body).not.toHaveProperty("datalinkCompanyKey");
    expect(body["sites"]).toEqual([{ siteId: 3, avionteAddressId: 3003, datalinkBranchKey: null }]);
  });
  it("leave out an emptied setting", () => {
    const { body } = edited({ template: "", "office.id": "", "office.name": "" }, []);
    expect(body["settings"]).not.toHaveProperty("template");
    expect(body["settings"]).not.toHaveProperty("office");
    expect(body["settings"]).not.toHaveProperty("payBands");
  });
  it("refuse a name without its ID, a wrong number and a wrong markup", () => {
    const { problems } = edited({
      "contact.name": "Pat",
      "spanish.defaultValue": "No",
      openStatusId: "1.5",
      "jobType.Seasonal": "9999999999",
      markup: "501",
    });
    expect(Object.keys(problems).sort()).toEqual(
      [
        "contact.id",
        "jobType.Seasonal",
        "markup",
        "openStatusId",
        "spanish.id",
        "spanish.name",
      ].sort(),
    );
  });
  it("refuse pay rates that are out of order, incomplete or listed twice", () => {
    const { problems } = edited({}, [
      { title: "Packer", min: "17", target: "18", max: "20" },
      { title: "packer ", min: "17", target: "18", max: "20" },
      { title: "Loader", min: "20", target: "18", max: "21" },
      { title: "Welder", min: "20", target: "", max: "21" },
    ]);
    expect(Object.keys(problems)).toEqual(["band.1", "band.2", "band.3"]);
  });
  it("send the headcount settings only when they changed, and refuse wrong ones", () => {
    const headcount = { conversionHours: 480, showTimerackId: false, vmsClientKey: null };
    const record = { ...saved, headcount };
    const change = (values: Record<string, string>) => {
      const form = settingsForm(record);
      return settingsBody({ ...form, values: { ...form.values, ...values } }, record);
    };
    expect(change({}).body).not.toHaveProperty("headcount");
    expect(change({ conversionHours: "", showTimerackId: "yes" }).body["headcount"]).toEqual({
      conversionHours: null,
      showTimerackId: true,
      vmsClientKey: null,
    });
    expect(Object.keys(change({ conversionHours: "4.5", vmsClientKey: "a b" }).problems)).toEqual([
      "conversionHours",
      "vmsClientKey",
    ]);
  });
  it("name what still stops creating the job", () => {
    const gaps = settingsGaps(saved);
    expect(gaps).toContain("US FED overtime rule");
    expect(gaps).toContain("Main Floor: address ID");
    expect(gaps).toContain("Job type Direct Hire");
    expect(gaps).not.toContain("Job type Seasonal");
    expect(gaps).not.toContain("Main Floor: branch ID");
  });
});
