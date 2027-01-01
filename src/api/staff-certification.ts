import { queryOptions } from "@tanstack/react-query";
import { certificationReport } from "@/domain/staff-certification";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

const URL = "/staff/certification";
export const staffCertificationKey = (email: string) =>
  ["platform", email, "staff-certification"] as const;

export const certificationReportOptions = (email: string) =>
  queryOptions({
    queryKey: [...staffCertificationKey(email), "report"],
    queryFn: () => read(certificationReport, api("superadmin", URL)),
    retry,
  });

export const exportCertification = () => apiFile("superadmin", `${URL}/export`);
