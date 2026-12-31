"use client";

import { useState } from "react";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import {
  Star,
  Heart,
  Users,
  Download,
  Plus,
  ArrowRight,
  ArrowUpRight,
  Check,
  MapPin,
  Smile,
  ShieldCheck,
  FileText,
  Send,
  Settings,
  Lock,
  Search,
  Building2,
  TrendingUp,
  Activity,
} from "lucide-react";
import { can, sessionUser, composite } from "@/domain/myyes";
import { exportReport, exportWorkbook } from "@/domain/exports";
import { useWorkspace } from "./use-data";
import { useDemo } from "./context";
import { ApprovalRules } from "./approvals";
import { PlatformUsers } from "./platform-users";
import { LinkedRequest } from "./core-pages";
import { ActivityLog, CompanyProfile, NotificationSettings } from "./settings-tabs";
import { Subscriptions } from "./extras";
import { PageHeading, Button, Badge, Section, Metric, Modal, Empty } from "./primitives";
import { SimpleBar, WorkforceChart } from "./charts";
import { toast } from "sonner";
export function MarketAnalysis() {
  return (
    <>
      <PageHeading
        title="Market Analysis"
        subtitle="Local labor market insights for informed staffing decisions."
      >
        <Badge>Lightcast · Q3 2026</Badge>
      </PageHeading>
      <div className="scope-toolbar">
        <div>
          <MapPin size={16} />
          Salt Lake County, UT · Scope: Client-wide view
        </div>
        <Badge tone="green">Market data available</Badge>
      </div>
      <div className="metrics-grid four">
        <Metric
          title="Median household income"
          value="$92,840"
          trend="Salt Lake County"
          icon={<Building2 size={16} />}
        />
        <Metric
          title="Unemployment rate"
          value="3.2%"
          trend="Latest available market data"
          icon={<Activity size={16} />}
        />
        <Metric
          title="Cost of living index"
          value="104.8"
          trend="US average = 100"
          icon={<TrendingUp size={16} />}
        />
        <Metric
          title="Population"
          value="1.19M"
          trend="Regional market"
          icon={<Users size={16} />}
        />
      </div>
      <div className="market-insight">
        <span className="insight-icon">
          <TrendingUp size={24} />
        </span>
        <div>
          <h2>Market insights</h2>
          <p>
            Production and warehouse roles remain the foundation of this region’s industrial
            workforce. Compare local median wages before planning your next requisition.
          </p>
        </div>
      </div>
      <div className="two-columns">
        <Section title="Median hourly wages" subtitle="Production and warehouse occupations">
          <SimpleBar
            data={[
              { name: "Operator", value: 21.8 },
              { name: "Packer", value: 18.2 },
              { name: "Forklift", value: 22.4 },
              { name: "Handler", value: 20.5 },
              { name: "Quality", value: 24.1 },
            ]}
          />
        </Section>
        <Section title="Top occupations by employment">
          <SimpleBar
            data={[
              { name: "Production", value: 28400 },
              { name: "Warehouse", value: 21300 },
              { name: "Logistics", value: 18200 },
              { name: "Quality", value: 8600 },
            ]}
            color="var(--chart-sage)"
          />
        </Section>
      </div>
      <Section title="Occupation wage data">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Occupation</th>
                <th>Jobs</th>
                <th>Median hourly</th>
                <th>Change</th>
                <th>Concentration</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {[
                "Machine Operator",
                "Packer",
                "Forklift Operator",
                "Material Handler",
                "Line Lead",
                "Quality Inspector",
              ].map((n, i) => (
                <tr key={n}>
                  <td>
                    <strong>{n}</strong>
                  </td>
                  <td>{(28400 - i * 3100).toLocaleString()}</td>
                  <td>${(21.8 - i * 0.4).toFixed(2)}</td>
                  <td>
                    <Badge tone="green">+{(2.1 + i * 0.3).toFixed(1)}%</Badge>
                  </td>
                  <td>{(1.2 + i * 0.1).toFixed(2)}</td>
                  <td>Lightcast · Q3 2026</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <div className="info-banner">
        Payroll comparison: Unavailable until a location-aware comparison method is approved.
      </div>
    </>
  );
}
export function TalentRatings() {
  const data = useWorkspace();
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const [selected, setSelected] = useState("");
  const [scores, setScores] = useState([0, 0, 0, 0, 0]);
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState("");
  const tab = search.tab ?? "team";
  const associates = data.associates.filter(
    (a) =>
      a.status === "Active" &&
      (tab !== "favorites" || demo.favorites.includes(a.id)) &&
      (!search.q || a.name.toLowerCase().includes(search.q.toLowerCase())),
  );
  const person = data.associates.find((a) => a.id === selected);
  return (
    <>
      <PageHeading
        title="Talent Ratings"
        subtitle="Recognize great associates and help your team grow."
      />
      <div className="metrics-grid three">
        <Metric
          title="Associates rated"
          value={Object.keys(saved).length}
          trend="Your ratings in this session"
          icon={<Star size={16} />}
        />
        <Metric
          title="Average composite score"
          value={
            Object.keys(saved).length
              ? (
                  Object.values(saved).reduce((a, b) => a + b, 0) / Object.keys(saved).length
                ).toFixed(1)
              : "N/A"
          }
          trend="Overall performance has 2x weight"
          icon={<Activity size={16} />}
        />
        <Metric
          title="My favorites"
          value={demo.favorites.length}
          trend="Your personal talent list"
          icon={<Heart size={16} />}
        />
      </div>
      <Section title="Your talent pool">
        <div className="tabs padded-tabs">
          {[
            ["team", "Rate My Team"],
            ["favorites", "My Favorites"],
            ["past", "Past Talent Pool"],
          ].map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              onClick={() => navigate({ to: ".", search: (prev) => ({ ...prev, tab: id }) })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="table-toolbar">
          <label className="search-field">
            <Search size={16} />
            <input
              placeholder="Search your team"
              value={search.q ?? ""}
              onChange={(e) =>
                navigate({ to: ".", search: (prev) => ({ ...prev, q: e.target.value }) })
              }
            />
          </label>
          <span className="muted">{Object.keys(saved).length} of 164 rated</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Associate</th>
                <th>Position</th>
                <th>Shift</th>
                <th>Start date</th>
                <th>Your rating</th>
                <th>Favorite</th>
              </tr>
            </thead>
            <tbody>
              {associates.slice(0, 25).map((a) => (
                <tr key={a.id}>
                  <td>
                    <button
                      className="table-text-button"
                      onClick={() => {
                        setSelected(a.id);
                        setScores([0, 0, 0, 0, 0]);
                      }}
                    >
                      {a.name}
                      <small>{a.id}</small>
                    </button>
                  </td>
                  <td>{a.position}</td>
                  <td>
                    <Badge>{a.shift}</Badge>
                  </td>
                  <td>{a.start}</td>
                  <td>
                    <button
                      disabled={demo.preview || !demo.client || !can(demo.client, "rate")}
                      className="rating-action"
                      onClick={() => setSelected(a.id)}
                    >
                      <Star size={15} />
                      {saved[a.id]?.toFixed(1) ?? "Rate associate"}
                    </button>
                  </td>
                  <td>
                    <button
                      className={`icon-button ${demo.favorites.includes(a.id) ? "favorite-active" : ""}`}
                      aria-label={`Favorite ${a.name}`}
                      disabled={demo.preview || !demo.client || !can(demo.client, "favorite")}
                      onClick={() =>
                        demo.setFavorites(
                          demo.favorites.includes(a.id)
                            ? demo.favorites.filter((f) => f !== a.id)
                            : [...demo.favorites, a.id],
                        )
                      }
                    >
                      <Heart
                        size={18}
                        fill={demo.favorites.includes(a.id) ? "currentColor" : "none"}
                      />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {associates.length === 0 && (
          <Empty text="No favorites yet. Add an associate with the heart icon." />
        )}
      </Section>
      <Modal
        title={`Rate ${person?.name ?? "associate"}`}
        open={Boolean(person)}
        onClose={() => setSelected("")}
      >
        <div className="rating-form">
          {["Overall Performance", "Reliability", "Skill Level", "Attitude", "Safety"].map(
            (category, i) => (
              <div className="rating-category" key={category}>
                <strong>
                  {category} {i === 0 && <Badge>2x weight</Badge>}
                </strong>
                <div>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      aria-label={`${category} ${s} stars`}
                      key={s}
                      className={(scores[i] ?? 0) >= s ? "star-filled" : ""}
                      onClick={() => setScores(scores.map((v, j) => (i === j ? s : v)))}
                    >
                      <Star size={24} fill={(scores[i] ?? 0) >= s ? "currentColor" : "none"} />
                    </button>
                  ))}
                </div>
              </div>
            ),
          )}
          <label>
            Written feedback
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Share what this associate does well or can improve."
            />
          </label>
          <Button
            primary
            disabled={scores.some((s) => s === 0) || demo.preview}
            onClick={() => {
              const value = composite(scores);
              if (value !== null) setSaved({ ...saved, [selected]: value });
              toast.success("Rating saved successfully (demo session)");
              setSelected("");
            }}
          >
            Save Rating
          </Button>
        </div>
      </Modal>
      <LinkedRequest kind="Named workers" title="Request named workers" />
    </>
  );
}
export function NpsSurvey() {
  return (
    <>
      <PageHeading
        title="Associate Satisfaction Surveys"
        subtitle="Listen to your associates at every stage of their assignment."
      />
      <div className="metrics-grid three">
        <Metric
          title="Combined NPS"
          value={52}
          trend="Promoters minus detractors"
          icon={<Smile size={17} />}
          accent
        />
        <Metric
          title="Numeric NPS answers"
          value={402}
          trend="Across 5 survey campaigns"
          icon={<Users size={17} />}
        />
        <Metric
          title="Last survey date"
          value="Dec 9"
          trend="2026 · America/Denver"
          icon={<Check size={17} />}
        />
      </div>
      <div className="two-columns">
        <Section title="NPS trend (monthly)" subtitle="Combined score · −100 to 100">
          <SimpleBar
            data={[
              { name: "Jul", value: 38 },
              { name: "Aug", value: 45 },
              { name: "Sep", value: 41 },
              { name: "Oct", value: 49 },
              { name: "Nov", value: 54 },
              { name: "Dec", value: 52 },
            ]}
          />
        </Section>
        <Section title="Score distribution">
          <div className="nps-score">
            52<small>Combined NPS</small>
          </div>
          <div className="nps-track">
            <i />
            <i />
            <i />
          </div>
          <div className="nps-distribution">
            <span>
              <b>68%</b>Promoters · 9–10
            </span>
            <span>
              <b>16%</b>Passives · 7–8
            </span>
            <span>
              <b>16%</b>Detractors · 0–6
            </span>
          </div>
        </Section>
      </div>
      <Section title="Survey campaigns">
        <div className="campaign-list">
          {[
            "1st Day NPS",
            "1st Week Survey",
            "14 Day Survey",
            "30 Day Survey",
            "End of Assignment Exit Survey",
          ].map((c, i) => (
            <div key={c}>
              <span className="summary-icon">
                <Smile size={20} />
              </span>
              <div>
                <strong>{c}</strong>
                <small>About YES · About your company · Job experience</small>
              </div>
              <span>{94 - i * 7} answers</span>
              <Badge tone="green">Active</Badge>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Associate feedback">
        <div className="feedback-grid">
          {[
            "The team made my first week feel welcoming.",
            "I appreciate the clear schedule and support from my supervisor.",
            "More training on the line would help new associates.",
          ].map((s, i) => (
            <div key={s}>
              <Badge tone={i === 2 ? "amber" : "green"}>
                {i === 2 ? "Job Experience" : "About Client"}
              </Badge>
              <p>“{s}”</p>
              <small>Anonymous · Dec {9 - i}, 2026 · Salt Lake City DC</small>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
export function Reports() {
  const demo = useDemo();
  const [open, setOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [created, setCreated] = useState(false);
  const user = sessionUser(demo.client);
  return (
    <>
      <PageHeading
        title="Business Reports"
        subtitle="A shared view of your staffing program, ready for review."
      >
        {can(user, "create-report", { preview: demo.preview }) && (
          <Button primary onClick={() => setOpen(true)}>
            <Plus size={16} />
            Create a report
          </Button>
        )}
      </PageHeading>
      <div className="scope-toolbar">
        <div>
          <Building2 size={15} />
          Scope: Client-wide view
        </div>
      </div>
      <div className="info-banner">
        <FileText size={16} />
        Reports retain their saved location scope. Generating a report sends no email.
      </div>
      <div className="report-grid">
        {(created
          ? [
              "December 2026",
              "November 2026",
              "October 2026",
              "September 2026",
              "Q3 2026",
              "August 2026",
              "July 2026",
            ]
          : [
              "November 2026",
              "October 2026",
              "September 2026",
              "Q3 2026",
              "August 2026",
              "July 2026",
            ]
        ).map((period, i) => (
          <div className="report-card" key={period}>
            <div className="report-cover">
              <span>myYES</span>
              <FileText size={40} />
              <h3>{period.startsWith("Q") ? "Quarterly" : "Monthly"} Business Review</h3>
              <strong>{period}</strong>
            </div>
            <div className="report-info">
              <h3>{period}</h3>
              <Badge>Company-wide</Badge>
              <p>Demo artifact · PowerPoint presentation</p>
              <details>
                <summary>Report provenance</summary>
                <p>
                  Fictional sample data, America/Denver reporting time. Finance, NPS, and market
                  data omitted.
                </p>
              </details>
              <Button
                disabled={!can(user, "reports-export", { preview: demo.preview })}
                onClick={() => exportReport(demo.company, period)}
              >
                <Download size={15} />
                Download report
              </Button>
            </div>
          </div>
        ))}
      </div>
      <Subscriptions />
      <Modal title="Create a business report" open={open} onClose={() => setOpen(false)}>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            setGenerating(true);
            await new Promise((r) => setTimeout(r, 500));
            setCreated(true);
            setGenerating(false);
            setOpen(false);
            toast.success("Report created. No email was sent.");
          }}
        >
          <label>
            Report type
            <select>
              <option>Monthly Business Review</option>
              <option>Quarterly Business Review</option>
            </select>
          </label>
          <label>
            Period
            <select>
              <option>December 2026</option>
              <option>November 2026</option>
            </select>
          </label>
          <label>
            Scope
            <select>
              <option>Company-wide</option>
              <option>Selected locations</option>
            </select>
          </label>
          <Button primary type="submit" disabled={generating}>
            {generating ? "Generating your report…" : "Generate report"}
          </Button>
        </form>
      </Modal>
    </>
  );
}
export function SafetyResources() {
  return <ResourcePage safety />;
}
export function Resources() {
  return <ResourcePage />;
}
function ResourcePage({ safety = false }: { safety?: boolean }) {
  const [open, setOpen] = useState("");
  return (
    <>
      <PageHeading
        title={safety ? "Safety Resources" : "Help & Resources"}
        subtitle={
          safety
            ? "Practical guidance for a safer workplace."
            : "Guides and answers for managing your staffing program."
        }
      />
      <div className="scope-toolbar">
        <div>
          <ShieldCheck size={16} />
          Scope: Organization reference
        </div>
      </div>
      <div className="resource-grid">
        {(safety
          ? [
              "Workplace safety orientation",
              "Personal protective equipment",
              "Forklift and equipment safety",
              "Injury reporting guide",
              "Heat illness prevention",
              "Safe lifting practices",
            ]
          : [
              "Getting started with myYES",
              "Understanding your invoices",
              "Submitting a staffing request",
              "Associate ratings guide",
              "Reporting periods explained",
              "Your YES account team",
            ]
        ).map((title, i) => (
          <button className="resource-card" key={title} onClick={() => setOpen(title)}>
            <span className="resource-icon">
              {safety ? <ShieldCheck size={24} /> : <FileText size={24} />}
            </span>
            <h3>{title}</h3>
            <p>
              {safety
                ? "Safety guidance and procedures for your associates."
                : "A quick reference for your portal and staffing program."}
            </p>
            <span>
              View guide <ArrowUpRight size={15} />
            </span>
          </button>
        ))}
      </div>
      {!safety && (
        <Section title="Frequently asked questions">
          {[
            "How often is staffing data refreshed?",
            "Who can submit new orders?",
            "How are reporting periods calculated?",
            "How do I contact my YES team?",
          ].map((q, i) => (
            <details className="faq" key={q}>
              <summary>{q}</summary>
              <p>
                {
                  [
                    "Source refresh may lag. Each view shows its data availability and reporting period.",
                    "Client admins can submit new orders. Viewers can submit questions and associate requests when those pages are selected for them.",
                    "Reporting weeks start Sunday. All dates and times use America/Denver.",
                    "Open Requests & Questions to continue a conversation, or submit a new question.",
                  ][i]
                }
              </p>
            </details>
          ))}
        </Section>
      )}
      <Modal title={open} open={Boolean(open)} onClose={() => setOpen("")}>
        <p>This guide is a sample content slot. The official YES document has not been supplied.</p>
        <p className="muted">Downloads will be available when the approved document is added.</p>
      </Modal>
    </>
  );
}
export function InjuryReport() {
  const demo = useDemo();
  const [sent, setSent] = useState(false);
  return (
    <>
      <PageHeading
        title="Report an Injury"
        subtitle="Share incident details with your YES safety team."
      />
      {sent ? (
        <Section title="Injury report submitted">
          <div className="success-state">
            <ShieldCheck size={42} />
            <h2>INJ-2026-0042</h2>
            <p>Your report was recorded in this demo session. No notification was sent.</p>
            <Button onClick={() => setSent(false)}>Report another injury</Button>
          </div>
        </Section>
      ) : (
        <Section title="Incident information">
          <form
            className="injury-form form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
          >
            <div className="two-columns">
              <label>
                Associate name*
                <input required />
              </label>
              <label>
                Position*
                <input required />
              </label>
              <label>
                Supervisor*
                <input required />
              </label>
              <label>
                Date*
                <input type="date" defaultValue="2026-12-10" required />
              </label>
              <label>
                Time* · America/Denver
                <input type="time" required />
              </label>
              <label>
                Location / area*
                <input required />
              </label>
              <label>
                Missed work?*
                <select>
                  <option>No</option>
                  <option>Yes</option>
                </select>
              </label>
              <label>
                Part of body injured*
                <select>
                  <option>Head / Face</option>
                  <option>Back (Upper)</option>
                  <option>Back (Lower)</option>
                  <option>Arm / Shoulder</option>
                  <option>Hand / Wrist / Finger</option>
                  <option>Leg / Knee</option>
                  <option>Ankle / Foot / Toe</option>
                  <option>Multiple / Other</option>
                </select>
              </label>
              <label>
                Side
                <select>
                  <option>N/A</option>
                  <option>Left</option>
                  <option>Right</option>
                  <option>Both</option>
                </select>
              </label>
              <label>
                Nature of injury*
                <select>
                  <option>Sprain / Strain</option>
                  <option>Laceration / Cut</option>
                  <option>Fracture</option>
                  <option>Contusion / Bruise</option>
                  <option>Burn</option>
                  <option>Other</option>
                </select>
              </label>
            </div>
            <label>
              Brief description*
              <textarea required maxLength={500} />
            </label>
            <label>
              Witness names
              <input />
            </label>
            <label>
              Medical attention
              <select>
                <option>Not specified</option>
                <option>Not yet</option>
                <option>First aid on-site</option>
                <option>Sent to clinic</option>
                <option>Went to hospital</option>
                <option>Unknown</option>
              </select>
            </label>
            <label>
              Additional notes
              <textarea />
            </label>
            <div className="form-actions">
              <Button primary type="submit" disabled={demo.preview}>
                <Send size={15} />
                Submit injury report
              </Button>
            </div>
          </form>
        </Section>
      )}
    </>
  );
}
export function Claims() {
  return (
    <>
      <PageHeading
        title="Workers’ Compensation Claims"
        subtitle="Track work status and return-to-work progress."
      />
      <div className="info-banner">
        <Lock size={16} />
        For privacy, full names, claim numbers, personal identifiers, and dollar amounts are not
        displayed.
      </div>
      <div className="metrics-grid four">
        <Metric
          title="Total claims"
          value={18}
          trend="Fictional demo records"
          icon={<ShieldCheck size={16} />}
        />
        <Metric
          title="Open"
          value={8}
          trend="Active case management"
          icon={<Activity size={16} />}
        />
        <Metric
          title="Medical only"
          value={6}
          trend="No lost-time compensation"
          icon={<Check size={16} />}
        />
        <Metric
          title="Comp claims"
          value={4}
          trend="Compensation cases"
          icon={<FileText size={16} />}
        />
      </div>
      <Section title="Return-to-work pipeline">
        <div className="rtw-pipeline">
          {[
            "Injuries",
            "Restricted",
            "Offered modified duty",
            "Accepted modified duty",
            "Full duty",
          ].map((s, i) => (
            <div key={s}>
              <strong>{[18, 8, 6, 4, 10][i]}</strong>
              <span>{s}</span>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Open claims">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Associate initials</th>
                <th>Date</th>
                <th>Status</th>
                <th>Body part</th>
                <th>Work status</th>
              </tr>
            </thead>
            <tbody>
              {["SM", "JW", "OG", "MT", "AT", "LC", "CW", "EH"].map((s, i) => (
                <tr key={s}>
                  <td>
                    <span className="initials">{s}</span>
                  </td>
                  <td>Nov {12 + i}, 2026</td>
                  <td>
                    <Badge tone="amber">Open</Badge>
                  </td>
                  <td>{i % 2 ? "Hand / Wrist" : "Back (Lower)"}</td>
                  <td>{i < 4 ? "Modified duty" : "Restricted"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
export function PortalSettings() {
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const showUsers = !!demo.client && can(demo.client, "view-users");
  const showApprovals = !!demo.client && can(demo.client, "edit-settings");
  const tab = search.tab ?? (showUsers ? "users" : "company");
  return (
    <>
      <PageHeading
        title="Settings"
        subtitle="Manage your people, company, and portal preferences."
      />
      <div className="scope-toolbar">
        <div>
          <Building2 size={15} />
          Scope: Client-wide view
        </div>
      </div>
      <div className="tabs settings-tabs">
        {[
          ["users", "Users & access"],
          ["approvals", "Approval rules"],
          ["company", "Company Profile"],
          ["notifications", "Notifications"],
          ["activity", "Activity Log"],
          ["security", "Security"],
        ]
          .filter(([id]) => (id !== "users" || showUsers) && (id !== "approvals" || showApprovals))
          .map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              onClick={() => navigate({ to: ".", search: (prev) => ({ ...prev, tab: id }) })}
            >
              {label}
            </button>
          ))}
      </div>
      {tab === "users" && showUsers && <PlatformUsers portal />}
      {tab === "approvals" && showApprovals && <ApprovalRules />}
      {tab === "company" && <CompanyProfile />}
      {tab === "notifications" && <NotificationSettings />}
      {tab === "activity" && <ActivityLog />}
      {tab === "security" && (
        <Section title="Account security">
          <p>Passwords require at least 12 characters and at most 72 bytes.</p>
          <Link to="/portal/forgot-password">Request a password reset</Link>
        </Section>
      )}
    </>
  );
}
