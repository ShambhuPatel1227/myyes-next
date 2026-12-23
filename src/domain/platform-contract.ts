import { z } from "zod";

const id = z.number().int().positive();
const key = z.string().min(1);
const accessToken = z.object({ accessToken: key, expiresIn: id });
export const platformTokens = accessToken.extend({
  refreshToken: key,
  tokenType: z.literal("Bearer"),
});
export const browserSession = z.object({ session: accessToken.nullable() });

const moduleSchema = z.object({
  code: key,
  name: key,
  permissions: z.array(z.object({ code: key, action: key, uiKeys: z.array(key) })),
});
export type EffectiveModule = z.infer<typeof moduleSchema>;

const identity = z.object({
  id,
  email: key,
  firstName: z.string(),
  lastName: z.string(),
  role: z.object({ id, code: key, name: key }),
  permissions: z.array(key),
  modules: z.array(moduleSchema).optional(),
  capabilities: z.array(key).optional(),
  consoleAdmin: z.boolean(),
});
export const platformProfile = z
  .discriminatedUnion("userType", [
    identity.extend({
      userType: z.literal("client"),
      activeClientId: id,
      scope: z.object({ clientId: id, allSites: z.boolean(), siteIds: z.array(id) }),
    }),
    identity.extend({
      userType: z.literal("staff"),
      activeClientId: id.nullable(),
      scope: z.object({
        allClients: z.boolean(),
        clientIds: z.array(id),
        branchIds: z.array(id),
        previewClientIds: z.array(id),
      }),
    }),
  ])
  .refine((p) => p.modules !== undefined || p.capabilities !== undefined)
  .refine(
    (p) => p.userType === "staff" || (!p.consoleAdmin && p.scope.clientId === p.activeClientId),
  );

export const platformScope = z.object({
  clients: z.array(z.object({ id, name: key })),
  sites: z.array(z.object({ id, name: key, clientId: id })),
});
