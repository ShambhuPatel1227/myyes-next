import type { User } from "@/domain/myyes";

/** Inputs to pure permission checks. No credentials, sign-in or session state. */
export function withGrants(...capabilities: string[]): User {
  return {
    area: "portal",
    email: "",
    name: "",
    role: "custom",
    platformRole: "custom",
    capabilities,
  };
}
