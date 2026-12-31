"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/api/platform";
import { clientListOptions, clientPagesOptions, saveClientPages } from "@/api/roles";
import { nestSubmodules, type ClientPage } from "@/domain/roles";
import { useFilters, Choose } from "./admin-ui";
import { Badge, Button, Empty, Section } from "./primitives";
import { useLeaveGuard } from "./use-leave-guard";

const problem = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Please try again.";

/** Which portal pages are on for one client. A page that is off is off for every role there. */
export function ClientPages({ email }: { email: string }) {
  const [f, set] = useFilters();
  const clients = useQuery(clientListOptions(email));
  const chosen = clients.data?.find((c) => String(c.id) === f.client) ?? clients.data?.[0];
  if (clients.isError)
    return (
      <Section title="Client pages">
        <div className="panel-form">
          <div className="form-error" role="alert">
            {problem(clients.error)}
          </div>
          <div className="form-actions">
            <Button primary onClick={() => void clients.refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Section>
    );
  if (!clients.data) return <div className="loading-skeleton" role="status" aria-label="Loading" />;
  if (!chosen)
    return (
      <Section title="Client pages">
        <Empty text="No clients yet." hint="" />
      </Section>
    );
  return (
    <>
      <div className="filter-panel">
        <Choose
          label="Client"
          value={String(chosen.id)}
          onChange={(v) => set({ client: v })}
          options={clients.data.map((c): [string, string] => [String(c.id), c.name])}
        />
      </div>
      <ClientPageList key={chosen.id} email={email} client={chosen} />
    </>
  );
}

function ClientPageList({
  email,
  client,
}: {
  email: string;
  client: { id: number; name: string };
}) {
  const queries = useQueryClient();
  const options = clientPagesOptions(email, client.id);
  const pages = useQuery(options);
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const isOn = (page: ClientPage) => draft[page.code] ?? page.isEnabled;
  const changes = (pages.data ?? []).filter((p) => isOn(p) !== p.isEnabled);
  const guard = useLeaveGuard(changes.length > 0, ["client", "tab"]);
  const save = useMutation({
    mutationFn: () =>
      saveClientPages(
        client.id,
        changes.map((p) => ({ code: p.code, isEnabled: isOn(p) })),
      ),
    onSuccess: (saved) => {
      queries.setQueryData(options.queryKey, saved);
      setDraft({});
      toast.success(`Pages saved for ${client.name}`);
    },
    onError: (error) => {
      toast.error(problem(error));
      void queries.invalidateQueries({ queryKey: options.queryKey });
    },
  });
  if (pages.isError)
    return (
      <Section title={client.name}>
        <div className="panel-form">
          <div className="form-error" role="alert">
            {problem(pages.error)}
          </div>
          <div className="form-actions">
            <Button primary onClick={() => void pages.refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Section>
    );
  if (!pages.data) return <div className="loading-skeleton" role="status" aria-label="Loading" />;
  const parents = new Map(pages.data.map((p) => [p.code, p]));
  return (
    <Section
      title={client.name}
      subtitle="Turning a page on gives nobody access by itself: a person's role needs it too."
      action={
        <Badge>
          {pages.data.filter(isOn).length} of {pages.data.length} on
        </Badge>
      }
    >
      <fieldset className="client-pages" disabled={save.isPending}>
        <legend className="sr-only">Pages for {client.name}</legend>
        {nestSubmodules(pages.data, (p) => p.parentModule).map((page) => {
          const parent = page.parentModule ? parents.get(page.parentModule) : undefined;
          return (
            <label key={page.code} className={parent ? "is-submodule" : undefined}>
              <input
                type="checkbox"
                checked={isOn(page)}
                onChange={(e) => {
                  const on = e.target.checked;
                  setDraft((d) => ({ ...d, [page.code]: on }));
                }}
              />
              <strong>{page.name}</strong>
              {!page.isActive && <Badge>Not live yet</Badge>}
              {parent && isOn(page) && !isOn(parent) && (
                <small className="muted">Works once {parent.name} is on.</small>
              )}
            </label>
          );
        })}
      </fieldset>
      {changes.length > 0 && (
        <div className="role-save" role="status">
          <span>
            {changes.length} page{changes.length === 1 ? "" : "s"} changed, not saved yet
          </span>
          <Button disabled={save.isPending} onClick={() => setDraft({})}>
            Discard
          </Button>
          <Button primary disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : "Save pages"}
          </Button>
        </div>
      )}
      {guard.dialog}
    </Section>
  );
}
