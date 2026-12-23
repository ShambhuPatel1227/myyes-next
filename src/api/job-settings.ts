/** Job order defaults YES keeps per client. They fill the parts of an Avionté job order a client never sees. */
export interface PayBand {
  min: number;
  target: number;
  max: number;
}
export interface JobSettings {
  office: string;
  manager: string;
  everify: "Yes" | "No";
  template: string;
  /** Left empty on purpose: it shows how a missing value stops an approval. */
  wcCode: string;
  /** Percent, e.g. "42". */
  markup: string;
  jobBranch: string;
  salesRep: string;
  jobOwner: string;
  background: "Yes" | "No";
  drugTest: "Yes" | "No";
  resume: "Yes" | "No";
  spanish: "Yes" | "No";
  bands: Record<string, PayBand>;
}

const band = (min: number, target: number, max: number): PayBand => ({ min, target, max });
const standard: JobSettings = {
  office: "Light industrial",
  manager: "",
  everify: "Yes",
  template: "Light industrial, hourly",
  wcCode: "",
  markup: "42",
  jobBranch: "",
  salesRep: "House account",
  jobOwner: "",
  background: "Yes",
  drugTest: "Yes",
  resume: "No",
  spanish: "No",
  bands: {
    Packer: band(17, 18.5, 20),
    "Machine Operator": band(19, 21, 23.5),
    "Line Lead": band(21, 23, 26),
    "Forklift Operator": band(20, 22, 24.5),
    "Quality Inspector": band(19.5, 21, 23),
    "Material Handler": band(17.5, 19, 21),
    "Sanitation Tech": band(17, 18.5, 20.5),
  },
};
const byClient: Record<string, Partial<JobSettings>> = {
  futurecomp: {
    office: "Valley, Warehouse",
    manager: "Marco Diaz",
    template: "Warehouse, hourly",
    markup: "45",
    salesRep: "Jordan Blake",
    background: "No",
    bands: {
      ...standard.bands,
      "Warehouse Associate": band(20.5, 21.5, 23),
      "Line Worker": band(18, 19.5, 21),
      "Shipping Clerk": band(19, 20.5, 22),
    },
  },
};

export function jobSettings(
  client: { id: string; branch: string; primary: { name: string } } | undefined,
  accountManager: string,
): JobSettings {
  const own = client ? byClient[client.id] : undefined;
  return {
    ...standard,
    ...own,
    manager: own?.manager ?? client?.primary.name ?? "",
    jobBranch: client?.branch ?? "",
    jobOwner: accountManager,
  };
}
