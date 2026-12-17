import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { usePremium } from "../components/Premium";
import { useApp } from "../state/AppContext";
import { openYearReview } from "../lib/uiEvents";
import {
  DONE_PERIODS,
  averagePerDay,
  buildAdvancedInsights,
  buildBuckets,
  completionItems,
  countInPrevious,
  goalTotals,
  mostProductive,
  percentChange,
  periodRange,
  shiftAnchor,
  type CompletionItem,
  type DonePeriod,
} from "../lib/done";
import { formatDate, todayKey } from "../lib/date";
import { cx, plural } from "../lib/utils";

type DetailKind = "completed" | "important" | "liked";

const PRODUCTIVE_LABEL: Record<DonePeriod, string> = {
  day: "MOST PRODUCTIVE TIME",
  week: "MOST PRODUCTIVE DAY",
  month: "MOST PRODUCTIVE WEEK",
  year: "MOST PRODUCTIVE MONTH",
};

function formatShare(value: number, count: number): string {
  if (count === 0) return "";
  return `${value} Task${value === 1 ? "" : "s"}`;
}

export function DonePage() {
  const { state } = useApp();
  const { premium, openPaywall } = usePremium();
  const today = todayKey();
  const [period, setPeriod] = useState<DonePeriod>("week");
  const [anchor, setAnchor] = useState(today);
  const [detail, setDetail] = useState<DetailKind | null>(null);

  const range = useMemo(
    () => periodRange(period, anchor, state.settings.weekStartsOn),
    [period, anchor, state.settings.weekStartsOn],
  );
  const items = useMemo(() => completionItems(state, range), [state, range]);
  const previousCount = useMemo(() => countInPrevious(state, range), [state, range]);
  const buckets = useMemo(() => buildBuckets(range, items), [range, items]);
  const goals = useMemo(() => goalTotals(state, items), [state, items]);
  const productive = useMemo(() => mostProductive(range, items, buckets), [range, items, buckets]);
  const advanced = useMemo(
    () => buildAdvancedInsights(state, range, items, previousCount, goals, today),
    [state, range, items, previousCount, goals, today],
  );
  const importantItems = useMemo(() => items.filter((item) => item.important), [items]);
  const likedItems = useMemo(() => items.filter((item) => item.liked), [items]);
  const change = percentChange(items.length, previousCount);
  const perDay = averagePerDay(range, items, today);

  const maxTotal = Math.max(1, ...buckets.map((bucket) => bucket.total));
  const yMax = maxTotal <= 5 ? 5 : Math.ceil(maxTotal / 4) * 4;
  const ticks: number[] = [];
  if (maxTotal <= 5) {
    for (let value = 5; value >= 1; value -= 1) ticks.push(value);
  } else {
    const step = yMax / 4;
    for (let value = yMax; value > 0; value -= step) ticks.push(value);
  }

  const listName = (listId: string) =>
    state.lists.find((list) => list.id === listId)?.name ?? "No goal";

  const year = String(new Date().getFullYear());
  const detailConfig: Record<DetailKind, { title: string; eyebrow: string; list: CompletionItem[] }> = {
    completed: { title: "Completed", eyebrow: range.label, list: items },
    important: { title: "Important", eyebrow: range.label, list: importantItems },
    liked: { title: "Liked", eyebrow: range.label, list: likedItems },
  };

  return (
    <div className="done-page">
      <header className="done-page-head">
        <h1 className="done-wordmark">
          Done!<sup>™</sup>
        </h1>
        <Link to="/settings" className="done-head-icon" aria-label="Settings">
          <Icon name="settings" size={25} />
        </Link>
      </header>

      <button type="button" className="done-year-banner" onClick={openYearReview}>
        <span className="done-year-sparkle" aria-hidden="true">
          <Icon name="sparkle" size={30} />
        </span>
        <span className="done-year-copy">
          <span className="done-year-eyebrow">YEAR IN REVIEW</span>
          <strong>Your {year} in Done! is ready. Take a look back.</strong>
        </span>
        <Icon name="chevronRight" size={24} />
      </button>

      <div className="done-period-tabs" role="tablist" aria-label="Statistics period">
        {DONE_PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={period === item.id}
            className={cx(period === item.id && "is-active")}
            onClick={() => setPeriod(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="done-range-row">
        <button
          type="button"
          className="done-range-arrow"
          aria-label={`Previous ${period}`}
          onClick={() => setAnchor((value) => shiftAnchor(value, period, -1))}
        >
          <Icon name="chevronLeft" size={20} />
        </button>
        <h2>{range.label}</h2>
        <button
          type="button"
          className="done-range-arrow"
          aria-label={`Next ${period}`}
          onClick={() => setAnchor((value) => shiftAnchor(value, period, 1))}
        >
          <Icon name="chevronRight" size={20} />
        </button>
      </div>

      <div className="done-summary-grid">
        <button type="button" className="done-summary-card" onClick={() => setDetail("completed")}>
          <span className="done-summary-top">
            <span className="done-summary-icon is-completed"><Icon name="check" size={15} /></span>
            <strong>{items.length}</strong>
          </span>
          <span className="done-summary-label">Completed <Icon name="chevronRight" size={16} /></span>
        </button>
        <button type="button" className="done-summary-card" onClick={() => setDetail("important")}>
          <span className="done-summary-top">
            <span className="done-summary-icon is-important"><Icon name="star" size={16} /></span>
            <strong>{importantItems.length}</strong>
          </span>
          <span className="done-summary-label">Important <Icon name="chevronRight" size={16} /></span>
        </button>
        <button type="button" className="done-summary-card" onClick={() => setDetail("liked")}>
          <span className="done-summary-top">
            <span className="done-summary-icon is-liked"><Icon name="heart" size={16} /></span>
            <strong>{likedItems.length}</strong>
          </span>
          <span className="done-summary-label">Liked <Icon name="chevronRight" size={16} /></span>
        </button>
      </div>

      <section className="done-card done-chart-card">
        <header className="done-card-head">
          <h2>TASKS + SUBTASKS COMPLETED</h2>
          <Icon name="chevronDown" size={18} />
        </header>
        <div className="done-chart">
          <div className="done-chart-y" aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick} style={{ bottom: `${(tick / yMax) * 100}%` }}>
                {Number.isInteger(tick) ? tick : tick.toFixed(1)}
              </span>
            ))}
          </div>
          <div className="done-chart-main">
            <div className="done-chart-plot">
              {ticks.map((tick) => (
                <span
                  key={tick}
                  className="done-gridline"
                  style={{ bottom: `${(tick / yMax) * 100}%` }}
                  aria-hidden="true"
                />
              ))}
              <div className="done-chart-bars" role="list" aria-label="Completed tasks chart">
                {buckets.map((bucket) => (
                  <div className="done-bar-col" role="listitem" key={bucket.key} title={`${bucket.label}: ${bucket.total} completed`}>
                    <div className="done-bar-track">
                      <div
                        className="done-bar-stack"
                        style={{ height: `${(bucket.total / yMax) * 100}%` }}
                      >
                        {bucket.subtasks > 0 ? (
                          <span className="done-bar-seg is-sub" style={{ flexGrow: bucket.subtasks }} />
                        ) : null}
                        {bucket.tasks > 0 ? (
                          <span className="done-bar-seg is-task" style={{ flexGrow: bucket.tasks }} />
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="done-chart-labels" aria-hidden="true">
              {buckets.map((bucket) => (
                <span key={bucket.key}>{bucket.label}</span>
              ))}
            </div>
          </div>
        </div>
        <div className="done-chart-stats">
          <div>
            <p className="done-stat-line">
              <span className={cx("done-trend", change < 0 ? "is-down" : "is-up")} aria-hidden="true">
                {change < 0 ? "▼" : "▲"}
              </span>
              <strong>{Math.abs(change)}%</strong>
            </p>
            <span>Since previous {period}</span>
          </div>
          <div>
            <p className="done-stat-line">
              <span className="done-wave" aria-hidden="true">~</span>
              <strong>{perDay.toFixed(1)}</strong>
            </p>
            <span>Tasks per day</span>
          </div>
        </div>
      </section>

      <section className="done-card done-goal-card">
        <header className="done-card-head">
          <h2>BY GOAL</h2>
          <span>{range.label}</span>
        </header>
        {goals.length > 0 ? (
          <div className="done-goal-list">
            {goals.slice(0, 6).map((goal) => (
              <div className="done-goal-row" key={goal.listId}>
                <span className="done-goal-dot" style={{ background: goal.color }} />
                <span className="done-goal-name">{goal.name}</span>
                <strong>{goal.count}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="done-card-empty">No completed tasks in this period yet. Finish one and it will appear under its goal.</p>
        )}
      </section>

      <section className="done-card done-productive-card">
        <header className="done-card-head">
          <h2>{PRODUCTIVE_LABEL[period]}</h2>
          <span>{range.label}</span>
        </header>
        <div className="done-productive-row">
          <strong>{productive.label}</strong>
          <span>{productive.empty ? "No tasks yet" : formatShare(productive.count, productive.count)}</span>
        </div>
      </section>

      {premium ? (
        <section className="done-card done-advanced" aria-label="Advanced insights and analytics">
          <header className="done-advanced-head">
            <div>
              <p className="done-eyebrow">PREMIUM UNLOCKED</p>
              <h2>Advanced insights</h2>
            </div>
            <span className="done-premium-pill"><Icon name="sparkle" size={13} /> Premium</span>
          </header>

          <div className="done-advanced-insight">
            <span className="done-insight-icon"><Icon name="bulb" size={18} /></span>
            <p>{advanced.insights[0]}</p>
          </div>
          {advanced.insights.length > 1 ? (
            <ul className="done-insight-list">
              {advanced.insights.slice(1).map((insight) => (
                <li key={insight}>
                  <span className="done-insight-dot" />
                  {insight}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="done-advanced-grid">
            <div className="done-mini-card">
              <p>Best time of day</p>
              <strong>{advanced.bestTime ? advanced.bestTime.label : "—"}</strong>
              <div className="done-time-bars">
                {advanced.timeBuckets.map((bucket) => (
                  <div key={bucket.id} className={cx(bucket.id === advanced.bestTime?.id && "is-best")}>
                    <span>{bucket.label}</span>
                    <div><i style={{ width: `${bucket.percent}%` }} /></div>
                    <small>{bucket.percent}%</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="done-mini-card done-focus-card">
              <p>Focus time</p>
              <strong>{advanced.focusMinutes}<small> min</small></strong>
              <span>
                {advanced.focusSessions} session{advanced.focusSessions === 1 ? "" : "s"} in this {period}
              </span>
              <Link to="/focus" className="done-mini-link">
                Open Flow Timer <Icon name="arrowRight" size={13} />
              </Link>
            </div>

            <div className="done-mini-card done-mood-card">
              <p>Mood &amp; energy</p>
              {advanced.averageMood !== null ? (
                <>
                  <strong>{advanced.averageMood.toFixed(1)}<small> / 5</small></strong>
                  <span>
                    Energy {advanced.averageEnergy?.toFixed(1)} · {plural(advanced.moodEntries, "check-in")}
                  </span>
                </>
              ) : (
                <span>No mood check-ins in this period yet.</span>
              )}
              <Link to="/habits" className="done-mini-link">
                Mood tracker <Icon name="arrowRight" size={13} />
              </Link>
            </div>

            <div className="done-mini-card done-heat-card">
              <div className="done-heat-head">
                <div>
                  <p>Consistency</p>
                  <strong>{advanced.heatmapTotal}<small> done</small></strong>
                </div>
                <span>Last 12 weeks</span>
              </div>
              <div className="done-heatmap" role="img" aria-label={`${advanced.heatmapTotal} completions in the last 12 weeks`}>
                {advanced.heatmap.map((cell) => (
                  <span
                    key={cell.date}
                    className={cx("done-heat-cell", `level-${cell.level}`)}
                    title={`${formatDate(cell.date)}: ${plural(cell.count, "completion")}`}
                  />
                ))}
              </div>
              <div className="done-heat-legend" aria-hidden="true">
                <span>Less</span>
                {[0, 1, 2, 3, 4].map((level) => (
                  <i key={level} className={cx("done-heat-cell", `level-${level}`)} />
                ))}
                <span>More</span>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="done-upsell">
          <div className="done-upsell-copy">
            <h2>Unlock Advanced Insights &amp; Analytics</h2>
            <button type="button" className="btn done-upgrade-btn" onClick={openPaywall}>
              Upgrade to Done! Premium
            </button>
          </div>
          <div className="done-upsell-chart" aria-hidden="true">
            {[46, 72, 34, 92, 66, 50, 80].map((height, index) => (
              <span key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        </section>
      )}

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? detailConfig[detail].title : ""}
        eyebrow={detail ? detailConfig[detail].eyebrow : undefined}
        size="md"
      >
        {detail && detailConfig[detail].list.length > 0 ? (
          <ul className="done-detail-list">
            {detailConfig[detail].list.map((item) => (
              <li key={item.id}>
                <span className={cx("done-detail-check", `is-${detail}`)}>
                  <Icon name={detail === "liked" ? "heart" : detail === "important" ? "star" : "check"} size={14} />
                </span>
                <span className="done-detail-copy">
                  <strong>{item.title}</strong>
                  <small>
                    {listName(item.listId)} · {formatDate(item.dateKey)}
                    {item.subtasks > 0 ? ` · ${plural(item.subtasks, "subtask")}` : ""}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="done-detail-empty">
            <span className="done-detail-empty-mark">
              <Icon name={detail === "liked" ? "heart" : detail === "important" ? "star" : "checkCircle"} size={22} />
            </span>
            <h3>
              {detail === "important"
                ? "No important tasks completed yet."
                : detail === "liked"
                  ? "No liked tasks completed yet."
                  : "Nothing completed in this period yet."}
            </h3>
            <p>
              {detail === "important"
                ? "Open a task menu or task details and mark it Important to collect your key wins here."
                : detail === "liked"
                  ? "Open a task menu or task details and tap Like to remember what made you happy."
                  : "Finish a task and it will appear here with its goal and date."}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
