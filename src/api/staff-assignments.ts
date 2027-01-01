import { queryOptions } from "@tanstack/react-query";
import { assignmentOptions, assignmentReport, savedAssignment } from "@/domain/staff-assignments";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

const URL = "/staff/assignments";
export const staffAssignmentsKey = (email: string) =>
  ["platform", email, "staff-assignments"] as const;

export const assignmentReportOptions = (email: string) =>
  queryOptions({
    queryKey: [...staffAssignmentsKey(email), "report"],
    queryFn: () => read(assignmentReport, api("superadmin", URL)),
    retry,
  });

/** The staff and clients this person may put together. Needs `users.edit`. */
export const assignmentChoicesOptions = (email: string) =>
  queryOptions({
    queryKey: [...staffAssignmentsKey(email), "options"],
    queryFn: () => read(assignmentOptions, api("superadmin", `${URL}/options`)),
    retry,
  });

export const exportAssignments = () => apiFile("superadmin", `${URL}/export`);

export const createAssignment = (body: object) =>
  read(savedAssignment, api("superadmin", URL, { method: "POST", body }));

export const saveAssignment = (id: number, body: object) =>
  read(savedAssignment, api("superadmin", `${URL}/${id}`, { method: "PATCH", body }));

export const handOverAssignment = (id: number, body: object) =>
  read(savedAssignment, api("superadmin", `${URL}/${id}/hand-over`, { method: "POST", body }));

export const removeAssignment = (id: number, version: number) =>
  api<void>("superadmin", `${URL}/${id}/remove`, { method: "POST", body: { version } });
