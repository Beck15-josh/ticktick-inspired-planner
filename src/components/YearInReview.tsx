import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../state/AppContext";
import { buildYearReview } from "../lib/done";
import { Icon } from "./Icon";
import { MoodFace } from "./MoodFace";
import { cx } from "../lib/utils";

export function YearInReview({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = useApp();
  const year = String(new Date().getFullYear());
  const data = useMemo(() => buildYearReview(state, year), [state, year]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setIndex((value) => Math.min(6, value + 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1));
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const slides: { tone: string; eyebrow: string; content: ReactNode }[] = [
    {
      tone: "forest",
      eyebrow: "Year in Review",
      content: (
        <>
          <span className="review-big-emoji" aria-hidden="true">
            <Icon name="sparkle" size={38} />
          </span>
          <p className="review-kicker">Your {year} in Tempo</p>
          <h2 className="review-title">Small steps added up.</h2>
          <p className="review-copy">Take a quiet look back at what you finished, built and noticed.</p>
          <div className="review-hero-number">
            <strong>{data.completed}</strong>
            <span>tasks completed</span>
          </div>
        </>
      ),
    },
    {
      tone: "blue",
      eyebrow: "Getting things done",
      content: (
        <>
          <span className="review-big-emoji" aria-hidden="true">
            <Icon name="checkCircle" size={38} />
          </span>
          <p className="review-kicker">Tasks & subtasks</p>
          <h2 className="review-title">{data.completed} done this year.</h2>
          <p className="review-copy">
            You also finished {data.subtasks} subtask{data.subtasks === 1 ? "" : "s"} and showed up on{" "}
            {data.activeDays} day{data.activeDays === 1 ? "" : "s"}.
          </p>
          <div className="review-stat-pair">
            <div>
              <strong>{data.activeDays}</strong>
              <span>active days</span>
            </div>
            <div>
              <strong>{data.bestMonth ? data.bestMonth.label : "—"}</strong>
              <span>strongest month{data.bestMonth ? ` · ${data.bestMonth.count}` : ""}</span>
            </div>
          </div>
        </>
      ),
    },
    {
      tone: "teal",
      eyebrow: "Goals",
      content: (
        <>
          <span className="review-big-emoji" aria-hidden="true">
            <Icon name="target" size={38} />
          </span>
          <p className="review-kicker">Where your energy went</p>
          <h2 className="review-title">
            {data.topGoal ? data.topGoal.name : "A fresh slate."}
          </h2>
          <p className="review-copy">
            {data.topGoal
              ? `This goal carried the most finished work in ${year}: ${data.topGoal.count} task${data.topGoal.count === 1 ? "" : "s"}.`
              : "Complete a task in a goal to see your top focus here."}
          </p>
          {data.topGoal ? (
            <div className="review-focus-pill" style={{ background: `${data.topGoal.color}26`, color: data.topGoal.color }}>
              <span className="list-dot" style={{ background: data.topGoal.color }} />
              {data.topGoal.name} · {data.topGoal.count}
            </div>
          ) : null}
        </>
      ),
    },
    {
      tone: "amber",
      eyebrow: "Best days",
      content: (
        <>
          <span className="review-big-emoji" aria-hidden="true">
            <Icon name="star" size={38} />
          </span>
          <p className="review-kicker">Your brightest day</p>
          <h2 className="review-title">{data.busiestDay ? data.busiestDay.label : "Every day counts."}</h2>
          <p className="review-copy">
            {data.busiestDay
              ? `You finished ${data.busiestDay.count} task${data.busiestDay.count === 1 ? "" : "s"} on this day. That is your busiest day of ${year}.`
              : "Your first finished task will light up this page."}
          </p>
        </>
      ),
    },
    {
      tone: "green",
      eyebrow: "Habits & focus",
      content: (
        <>
          <span className="review-big-emoji" aria-hidden="true">
            <Icon name={data.bestHabit ? data.bestHabit.icon : "sprout"} size={38} />
          </span>
          <p className="review-kicker">Consistency</p>
          <h2 className="review-title">
            {data.bestHabit ? `${data.bestHabit.name} led the way.` : "Build one small ritual."}
          </h2>
          <p className="review-copy">
            {data.habitsCheckins} habit check-in{data.habitsCheckins === 1 ? "" : "s"} and {data.focusMinutes} focus
            minute{data.focusMinutes === 1 ? "" : "s"} across {data.focusSessions} session
            {data.focusSessions === 1 ? "" : "s"}.
          </p>
          <div className="review-stat-pair">
            <div>
              <strong>{data.habitsCheckins}</strong>
              <span>habit check-ins</span>
            </div>
            <div>
              <strong>{data.focusMinutes}m</strong>
              <span>focused time</span>
            </div>
          </div>
        </>
      ),
    },
    {
      tone: "pink",
      eyebrow: "Mood & energy",
      content: (
        <>
          <span className="review-big-emoji" aria-hidden="true">
            {data.topMood ? <MoodFace level={data.topMood.mood} size={38} /> : <Icon name="heart" size={38} />}
          </span>
          <p className="review-kicker">How you felt</p>
          <h2 className="review-title">
            {data.averageMood !== null
              ? `Your year leaned ${data.topMood?.label.toLowerCase()}.`
              : "A moment for you."}
          </h2>
          <p className="review-copy">
            {data.averageMood !== null
              ? `Your average mood was ${data.averageMood.toFixed(1)} out of 5 across your check-ins.`
              : "Mood check-ins live in Habits. Add one when you are ready."}
          </p>
        </>
      ),
    },
    {
      tone: "indigo",
      eyebrow: "Keep going",
      content: (
        <>
          <span className="review-big-emoji" aria-hidden="true">
            <Icon name="arrowUpRight" size={38} />
          </span>
          <p className="review-kicker">See you in {Number(year) + 1}</p>
          <h2 className="review-title">You did more than you think.</h2>
          <p className="review-copy">
            Everything here stays on this device. Start the next chapter with one small task today.
          </p>
          <button type="button" className="btn btn-primary review-close-main" onClick={onClose}>
            Back to Tempo
          </button>
        </>
      ),
    },
  ];

  const slide = slides[index];
  const last = index === slides.length - 1;

  return createPortal(
    <div className="year-review-layer" role="presentation">
      <div className="year-review-backdrop" onClick={onClose} aria-hidden="true" />
      <section className={cx("year-review-card", `tone-${slide.tone}`)} role="dialog" aria-modal="true" aria-label={`Year in Review ${year}`}>
        <header className="year-review-head">
          <span className="year-review-brand">
            <Icon name="sparkle" size={15} /> {slide.eyebrow}
          </span>
          <button type="button" className="year-review-close" onClick={onClose} aria-label="Close Year in Review">
            <Icon name="close" size={19} />
          </button>
        </header>
        <div className="year-review-body" key={index}>
          {slide.content}
        </div>
        <footer className="year-review-foot">
          <button
            type="button"
            className="year-review-arrow"
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
            disabled={index === 0}
            aria-label="Previous slide"
          >
            <Icon name="chevronLeft" size={20} />
          </button>
          <div className="year-review-dots" aria-hidden="true">
            {slides.map((_, dot) => (
              <span key={dot} className={cx(dot === index && "is-active")} />
            ))}
          </div>
          {last ? (
            <button type="button" className="year-review-arrow" onClick={onClose} aria-label="Finish Year in Review">
              <Icon name="check" size={19} />
            </button>
          ) : (
            <button
              type="button"
              className="year-review-arrow is-next"
              onClick={() => setIndex((value) => Math.min(slides.length - 1, value + 1))}
              aria-label="Next slide"
            >
              <Icon name="chevronRight" size={20} />
            </button>
          )}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
