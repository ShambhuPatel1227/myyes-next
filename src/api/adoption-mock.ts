/** Requests that reached a branch by phone or email, recorded by staff so portal use can be compared. */
export interface OfflineRequest {
  id: string;
  /** Client name. */
  client: string;
  channel: "Phone" | "Email";
  type: string;
  note: string;
  /** The day it came in, YYYY-MM-DD. */
  at: string;
  by: string;
}
/** Fictional non-enterprise clients that are outside the demo workspace, for the adoption page. */
export interface SampleClient {
  name: string;
  branch: string;
  status: "Active" | "Invited" | "Not started";
  lastLogin: string | null;
  /** Client users who signed in this week. */
  users: number;
  portal: number;
  offline: number;
}
const row = (
  name: string,
  branch: string,
  offline: number,
  status: SampleClient["status"] = "Not started",
  portal = 0,
  users = 0,
  lastLogin: string | null = null,
): SampleClient => ({ name, branch, status, lastLogin, users, portal, offline });
const on = (
  name: string,
  branch: string,
  portal: number,
  offline: number,
  users: number,
  day: string,
) => row(name, branch, offline, "Active", portal, users, `${day}T18:00:00Z`);

export const sampleClients: SampleClient[] = [
  on("Alder Creek Foods", "West Valley", 9, 4, 3, "2026-12-10"),
  on("Basin Cold Storage", "Ogden", 7, 2, 2, "2026-12-09"),
  on("Copper Fork Cabinets", "Valley", 6, 5, 2, "2026-12-10"),
  on("Dunmore Plastics", "West Valley", 5, 6, 1, "2026-12-08"),
  on("Eastgate Fulfillment", "Valley", 8, 1, 4, "2026-12-10"),
  on("Fairlane Bottling", "Provo", 4, 7, 1, "2026-12-07"),
  on("Granite Peak Printing", "Ogden", 3, 3, 1, "2026-12-09"),
  on("Harrow Metal Works", "West Valley", 2, 8, 1, "2026-12-04"),
  on("Ironwood Furniture", "Provo", 5, 2, 2, "2026-12-10"),
  on("Juniper Textiles", "Valley", 1, 6, 0, "2026-11-24"),
  on("Kestrel Auto Parts", "Ogden", 2, 2, 1, "2026-12-08"),
  row("Larkspur Dairy", "Ogden", 5, "Invited"),
  row("Millbrook Seeds", "Provo", 3, "Invited"),
  row("Northfork Lumber", "Ogden", 6, "Invited"),
  row("Oakline Doors", "Valley", 4, "Invited"),
  row("Pioneer Pallets", "West Valley", 7, "Invited"),
  row("Quarry Stone Supply", "Provo", 2, "Invited"),
  row("Redwillow Bakery", "West Valley", 6),
  row("Sagebrush Meats", "Ogden", 8),
  row("Tanner Brothers Steel", "West Valley", 5),
  row("Uplands Produce", "Provo", 4),
  row("Vista Window Co.", "Valley", 3),
  row("Westbrook Candies", "Provo", 2),
  row("Yarrow Cosmetics", "Valley", 5),
  row("Zenith Displays", "West Valley", 1),
  row("Ashgrove Nursery", "Ogden", 0),
  row("Blue Mesa Trucking", "Valley", 4),
  row("Canyon Rim Paper", "West Valley", 3),
  row("Deerfield Pet Supply", "Provo", 2),
  row("Elkhorn Sporting", "Ogden", 3),
  row("Foxglove Linens", "Valley", 1),
  row("Gateway Recycling", "West Valley", 6),
  row("Hollow Tree Toys", "Provo", 1),
  row("Inland Tile", "Ogden", 2),
  row("Jasper Electronics", "West Valley", 4),
  row("Keystone Trailers", "Valley", 2),
  row("Lone Pine Packaging", "Provo", 3),
];

const call = (
  n: number,
  client: string,
  channel: OfflineRequest["channel"],
  type: string,
  at: string,
  by: string,
  note: string,
): OfflineRequest => ({ id: `OFF-${n}`, client, channel, type, at, by, note });
export const offlineRequests: OfflineRequest[] = [
  call(
    7,
    "Future Comp",
    "Phone",
    "Removal",
    "2026-12-09",
    "Priya Shah",
    "Asked to let one packer go at Site A.",
  ),
  call(
    6,
    "Northwind Packaging Co.",
    "Email",
    "New order",
    "2026-12-08",
    "Marcus Bell",
    "Two forklift drivers for the weekend.",
  ),
  call(
    5,
    "Bluebird Home Goods",
    "Phone",
    "New order",
    "2026-12-08",
    "Elena Marsh",
    "Five pickers before the holidays.",
  ),
  call(
    4,
    "Future Comp",
    "Email",
    "Question",
    "2026-12-07",
    "Sam Ortiz",
    "Weekly hours for three line workers.",
  ),
  call(
    3,
    "Northwind Packaging Co.",
    "Phone",
    "Headcount change",
    "2026-12-04",
    "Marcus Bell",
    "Add two to the night shift.",
  ),
  call(
    2,
    "Bluebird Home Goods",
    "Email",
    "Associate change",
    "2026-12-03",
    "Elena Marsh",
    "Move an associate to day shift.",
  ),
  call(
    1,
    "Future Comp",
    "Phone",
    "New order",
    "2026-12-02",
    "Priya Shah",
    "Two shipping clerks, entered by the branch.",
  ),
];
