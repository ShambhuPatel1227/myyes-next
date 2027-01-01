"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MessageSquare, Smile, TriangleAlert, Users } from "lucide-react";
import { npsCommentsOptions, npsResponsesOptions, npsSummaryOptions } from "@/api/nps";
import {
  aboutText,
  ANSWER_TYPES,
  feedNotice,
  GROUPS,
  npsFilters,
  npsText,
  npsTone,
  type NpsListQuery,
  type NpsSummary,
} from "@/domain/client-nps";
import { dateLabel, sessionUser, type User } from "@/domain/myyes";
import { useNavigate, useSearch } from "@/lib/navigation";
import { useDemo } from "./context";
import { DateRange, PageControls } from "./controls";
import { NpsSplit, NpsTrend } from "./nps-parts";
import { Badge, Button, Empty, Metric, PageHeading, Section } from "./primitives";
import { Loaded, useOrderSites } from "./use-orders";

const TITLE = "Associate Satisfaction Surveys";
const SUBTITLE = "NPS scores and feedback from current and past assignments with your company.";
const UNCONFIRMED = "Location not yet confirmed";
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** `/portal/nps`: survey scores and anonymous feedback for the signed-in client. */
export function NpsSurvey() {
  const demo = useDemo();
  if (!demo.preview && !demo.operational) return <Surveys user={sessionUser(demo.client)} />;
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      <Empty
        text="Survey results are only shown to the client's own users, not in a staff preview."
        hint=""
      />
    </>
  );
}

function Surveys({ user }: { user: User }) {
  const { query: siteQuery, sites, selected } = useOrderSites();
  const search = useSearch();
  const navigate = useNavigate();
  const filters = npsFilters(search);
  const show = (change: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, ...change }) });
  const scope = {
    siteId: selected?.id,
    campaign: filters.campaign,
    from: filters.from,
    to: filters.to,
  };
  // A location outside the person's access asks for nothing.
  const denied = !!search.location && siteQuery.isSuccess && !selected;
  const ready = !search.location || selected !== null;
  const page = useQuery({ ...npsSummaryOptions(user, scope), enabled: ready });
  const filtered = filters.campaign || filters.from || filters.to;
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      {siteQuery.error && <Loaded query={siteQuery}>{() => null}</Loaded>}
      {sites.length > 1 && (
        <div className="location-toggle" role="group" aria-label="Location">
          <span>Location:</span>
          <button
            className={!search.location ? "active" : ""}
            aria-pressed={!search.location}
            onClick={() => show({ location: undefined })}
          >
            All {sites.length}
          </button>
          {sites.map((s) => (
            <button
              key={s.id}
              className={selected?.id === s.id ? "active" : ""}
              aria-pressed={selected?.id === s.id}
              onClick={() => show({ location: s.name })}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      {denied ? (
        <Empty text="You don't have access to this location." hint="Choose another location." />
      ) : (
        <>
          <div className="nps-filters">
            <label className="filter-field">
              <span>Campaign</span>
              <select
                value={filters.campaign ?? ""}
                onChange={(e) => show({ campaign: e.target.value || undefined })}
              >
                <option value="">All campaigns</option>
                {[
                  ...new Set([
                    ...(filters.campaign ? [filters.campaign] : []),
                    ...(page.data?.campaigns.map((c) => c.name) ?? []),
                  ]),
                ].map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <DateRange
              from={filters.from}
              to={filters.to}
              labels={["Sent from", "Sent to"]}
              onFrom={(from) => show({ from: from || undefined })}
              onTo={(to) => show({ to: to || undefined })}
            />
            {filtered && (
              <Button onClick={() => show({ campaign: undefined, from: undefined, to: undefined })}>
                Clear filters
              </Button>
            )}
          </div>
          <Loaded query={page}>
            {(data) => <Results data={data} filtered={!!filtered} onCampaign={show} />}
          </Loaded>
          {ready && page.data && page.data.campaigns.length > 0 && (
            <Answers user={user} query={scope} filters={filters} show={show} />
          )}
        </>
      )}
    </>
  );
}

function Results({
  data,
  filtered,
  onCampaign,
}: {
  data: NpsSummary;
  filtered: boolean;
  onCampaign: (change: { campaign: string }) => void;
}) {
  const { score, aboutYes, aboutClient, answers, unconfirmedAnswers } = data;
  const notice = feedNotice(data.feed);
  return (
    <>
      {notice && (
        <p className="tracker-notice roster-warning" role="status">
          <TriangleAlert size={16} aria-hidden="true" />
          {notice}
        </p>
      )}
      {answers.total === 0 ? (
        <Empty
          text="No survey answers in this view."
          hint={filtered ? "Try another campaign or other dates." : ""}
        />
      ) : (
        <>
          <div className="metrics-grid four">
            <Metric
              title="Combined NPS"
              value={npsText(score.nps)}
              trend="All scores, about YES and your company"
              icon={<Smile size={17} />}
              accent
            />
            <Metric
              title="NPS about YES"
              value={npsText(aboutYes.nps)}
              trend={count(aboutYes.answers, "score")}
              icon={<Smile size={17} />}
            />
            <Metric
              title="NPS about your company"
              value={npsText(aboutClient.nps)}
              trend={count(aboutClient.answers, "score")}
              icon={<Smile size={17} />}
            />
            <Metric
              title="Last scored survey"
              value={data.lastSurveyOn ? dateLabel(data.lastSurveyOn) : "N/A"}
              trend="Date sent, Mountain Time"
              icon={<CalendarDays size={17} />}
            />
            <Metric
              title="NPS scores"
              value={score.answers}
              trend="Numeric answers from 0 to 10"
              icon={<Users size={17} />}
            />
            <Metric
              title="All answers"
              value={answers.total}
              trend="Scores, ratings, choices and text"
              icon={<MessageSquare size={17} />}
            />
            <Metric
              title="Completed surveys"
              value={answers.surveys}
              trend="One survey can hold two scores"
              icon={<MessageSquare size={17} />}
            />
            <Metric
              title="Associates who answered"
              value={answers.people}
              trend={
                answers.unidentified
                  ? `Without ${count(answers.unidentified, "survey")} we cannot tell apart`
                  : "Each person counted once"
              }
              icon={<Users size={17} />}
            />
          </div>
          <div className="two-columns">
            <Section
              title="NPS by month"
              subtitle="By the month the survey was sent · −100 to +100"
            >
              <NpsTrend months={data.trend} />
            </Section>
            <Section title="Score distribution" subtitle="Promoters minus detractors, in percent">
              {score.answers ? (
                <>
                  <div className={`nps-score nps-tone-${npsTone(score.nps)}`}>
                    {npsText(score.nps)}
                    <small>Combined NPS from {count(score.answers, "score")}</small>
                  </div>
                  <NpsSplit score={score} />
                </>
              ) : (
                <Empty text="These surveys hold no scores." hint="" />
              )}
            </Section>
          </div>
        </>
      )}
      {data.campaigns.length > 0 && (
        <Section title="Survey campaigns" subtitle="Every campaign in this location and date range">
          <div className="nps-campaigns">
            {data.campaigns.map((c) => (
              <article key={c.name}>
                <header>
                  <h3>{c.name}</h3>
                  <Badge tone={npsTone(c.score.nps)}>NPS {npsText(c.score.nps)}</Badge>
                </header>
                <NpsSplit score={c.score} legend={false} />
                <p>
                  {c.score.answers
                    ? `${c.score.promoters} promoters · ${c.score.passives} passives · ${c.score.detractors} detractors`
                    : "No scores yet"}
                </p>
                <dl>
                  <div>
                    <dt>About YES</dt>
                    <dd>{npsText(c.aboutYes.nps)}</dd>
                  </div>
                  <div>
                    <dt>About your company</dt>
                    <dd>{npsText(c.aboutClient.nps)}</dd>
                  </div>
                  <div>
                    <dt>Average score</dt>
                    <dd>{c.score.average ?? "N/A"}</dd>
                  </div>
                  <div>
                    <dt>Average rating</dt>
                    <dd>{c.averageRating ?? "N/A"}</dd>
                  </div>
                </dl>
                <footer>
                  <small>
                    {count(c.surveys, "survey")} · {count(c.answers, "answer")}
                    {c.lastSentOn && ` · last sent ${dateLabel(c.lastSentOn)}`}
                  </small>
                  <button
                    type="button"
                    className="table-text-button"
                    aria-label={`Show only ${c.name}`}
                    onClick={() => onCampaign({ campaign: c.name })}
                  >
                    Show only this
                  </button>
                </footer>
              </article>
            ))}
          </div>
          <p className="panel-note">
            Ratings keep each survey&apos;s own scale, so compare them within one campaign.
          </p>
        </Section>
      )}
      {data.locations.length > 0 && (
        <Section title="NPS by location" subtitle="Where the associate worked when they answered">
          <div className="table-scroll">
            <table className="data-table nps-places" aria-label="NPS by location">
              <thead>
                <tr>
                  <th>Location</th>
                  <th>NPS</th>
                  <th>Scores</th>
                  <th>Promoters</th>
                  <th>Passives</th>
                  <th>Detractors</th>
                </tr>
              </thead>
              <tbody>
                {data.locations.map((l) => (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    <td>
                      <Badge tone={npsTone(l.nps)}>{npsText(l.nps)}</Badge>
                    </td>
                    <td>{l.answers}</td>
                    <td>{share(l.promoters, l.promoterPercent, l.answers)}</td>
                    <td>{share(l.passives, l.passivePercent, l.answers)}</td>
                    <td>{share(l.detractors, l.detractorPercent, l.answers)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>{unconfirmedAnswers === null ? "All your locations" : "Company total"}</td>
                  <td>{npsText(score.nps)}</td>
                  <td>{score.answers}</td>
                  <td>{share(score.promoters, score.promoterPercent, score.answers)}</td>
                  <td>{share(score.passives, score.passivePercent, score.answers)}</td>
                  <td>{share(score.detractors, score.detractorPercent, score.answers)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {!!unconfirmedAnswers && (
            <p className="panel-note">
              The company total includes feedback whose location is not yet confirmed (
              {count(unconfirmedAnswers, "answer")}). The locations show confirmed feedback only.
            </p>
          )}
        </Section>
      )}
    </>
  );
}
const share = (n: number, percent: number, of: number) => (of ? `${n} (${percent}%)` : "—");

type Filters = ReturnType<typeof npsFilters>;
type Show = (change: {
  view?: string | undefined;
  sort?: string | undefined;
  type?: string | undefined;
  status?: string | undefined;
  page?: number | undefined;
}) => void;

/** Comments and single answers, 50 a page. Nothing here names an associate. */
function Answers({
  user,
  query,
  filters,
  show,
}: {
  user: User;
  query: NpsListQuery;
  filters: Filters;
  show: Show;
}) {
  const { view, type, group } = filters;
  const list = { ...query, sort: filters.sort, page: filters.page };
  const comments = useQuery({ ...npsCommentsOptions(user, list), enabled: view === "comments" });
  const responses = useQuery({
    ...npsResponsesOptions(user, { ...list, type, group }),
    enabled: view === "responses",
  });
  const active = view === "comments" ? comments : responses;
  const last = Math.max(1, Math.ceil((active.data?.total ?? 0) / (active.data?.pageSize ?? 50)));
  return (
    <Section title="Associate feedback" subtitle="No associate names are shown.">
      <div className="nps-filters">
        <div className="segmented" role="group" aria-label="Show">
          {(["comments", "responses"] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={view === v ? "active" : ""}
              aria-pressed={view === v}
              onClick={() => show({ view: v === "comments" ? undefined : v })}
            >
              {v === "comments" ? "Comments" : "All answers"}
            </button>
          ))}
        </div>
        {view === "responses" && (
          <>
            <label className="filter-field">
              <span>Answer type</span>
              <select
                value={type ?? ""}
                onChange={(e) => show({ type: e.target.value || undefined, status: undefined })}
              >
                <option value="">All types</option>
                {Object.entries(ANSWER_TYPES).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span>Score group</span>
              <select
                value={group ?? ""}
                onChange={(e) => show({ status: e.target.value || undefined, type: undefined })}
              >
                <option value="">All groups</option>
                {Object.entries(GROUPS).map(([id, [label]]) => (
                  <option key={id} value={id}>
                    {label}s
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="filter-field">
          <span>Sort</span>
          <select
            value={filters.sort}
            onChange={(e) => show({ sort: e.target.value === "oldest" ? "oldest" : undefined })}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>
      {view === "comments" ? (
        <Loaded query={comments}>
          {({ items }) =>
            items.length ? (
              <ul className="feedback-grid nps-comments">
                {items.map((c) => (
                  <li key={c.id}>
                    <Badge tone="blue">{c.campaign}</Badge>
                    <p>{c.answer}</p>
                    <small>
                      {c.question && <span>{c.question}</span>}
                      {[
                        c.sentOn ? dateLabel(c.sentOn) : "No date",
                        c.site ?? UNCONFIRMED,
                        aboutText(c.about),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text="No comments in this view." />
            )
          }
        </Loaded>
      ) : (
        <Loaded query={responses}>
          {({ items }) =>
            items.length ? (
              <div className="table-scroll">
                <table className="data-table nps-answers" aria-label="Survey answers">
                  <thead>
                    <tr>
                      <th>Sent</th>
                      <th>Completed</th>
                      <th>Campaign</th>
                      <th>Question</th>
                      <th>Answer</th>
                      <th>Group</th>
                      <th>Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r.id}>
                        <td>{r.sentOn ? dateLabel(r.sentOn) : "—"}</td>
                        <td>{r.completedOn ? dateLabel(r.completedOn) : "—"}</td>
                        <td>{r.campaign}</td>
                        <td className="long-text">
                          {r.question || "—"}
                          <small>
                            {[ANSWER_TYPES[r.type], aboutText(r.about)].filter(Boolean).join(" · ")}
                          </small>
                        </td>
                        <td className="long-text">{r.answer || "—"}</td>
                        <td>
                          {r.group ? (
                            <Badge tone={GROUPS[r.group][1]}>{GROUPS[r.group][0]}</Badge>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>{r.site ?? "Not yet confirmed"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="No answers match these filters." />
            )
          }
        </Loaded>
      )}
      {active.data && active.data.total > 0 && (
        <div className="pagination">
          <span>{count(active.data.total, view === "comments" ? "comment" : "answer")}</span>
          <PageControls
            page={filters.page}
            last={last}
            busy={active.isFetching}
            onPage={(page) => show({ page: page > 1 ? page : undefined })}
          />
        </div>
      )}
    </Section>
  );
}
