import { queryOptions } from "@tanstack/react-query";
import { accessReviewReport, savedFinding } from "@/domain/access-review";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

const URL = "/staff/access-review";
export const accessReviewKey = (email: string) => ["platform", email, "access-review"] as const;

export const accessReviewOptions = (email: string) =>
  queryOptions({
    queryKey: [...accessReviewKey(email), "report"],
    queryFn: () => read(accessReviewReport, api("superadmin", URL)),
    retry,
  });

export const exportAccessReview = () => apiFile("superadmin", `${URL}/export`);

export const saveAccessFinding = (body: object) =>
  read(savedFinding, api("superadmin", `${URL}/finding`, { method: "POST", body }));
