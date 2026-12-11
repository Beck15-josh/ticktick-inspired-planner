import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cx } from "../../lib/utils";
import { Icon } from "../Icon";

interface SwipeRowProps {
  /** Runs on release: complete, or undo when the row is already complete. */
  onComplete: () => void;
  completed?: boolean;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  label?: string;
  /** Board cards use native drag on desktop, so ignore mouse swipes there. */
  mouse?: boolean;
}

const THRESHOLD = 70;
const MAX = 108;
const COMPLETE_DELAY = 190;

/**
 * Swipe from the right edge toward the left. A vertical move is left to the
 * page, so normal scrolling never changes a task. The checkbox stays available.
 * Finished rows show "Undo" and swipe back to open.
 */
export function SwipeRow({
  onComplete,
  completed,
  children,
  className,
  contentClassName,
  label = "Complete",
  mouse = true,
}: SwipeRowProps) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const offsetRef = useRef(0);
  const timer = useRef<number | null>(null);
  const gesture = useRef({
    startX: 0,
    startY: 0,
    axis: "" as "" | "x" | "y",
    moved: false,
    active: false,
  });

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const set = (value: number) => {
    offsetRef.current = value;
    setOffset(value);
  };

  const reset = () => {
    setDragging(false);
    set(0);
  };

  const complete = () => {
    setDragging(false);
    setFinishing(true);
    set(-(MAX + 20));
    timer.current = window.setTimeout(() => {
      timer.current = null;
      onComplete();
      setFinishing(false);
      setResetting(true);
      set(0);
      requestAnimationFrame(() => setResetting(false));
    }, COMPLETE_DELAY);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (finishing) return;
    if (event.pointerType === "mouse" && (!mouse || event.button !== 0)) return;
    gesture.current = {
      startX: event.clientX,
      startY: event.clientY,
      axis: "",
      moved: false,
      active: true,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = gesture.current;
    if (!current.active) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (!current.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      current.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? "x" : "y";
      if (current.axis === "x") {
        setDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // The pointer can end before capture; the up handler still resets.
        }
      }
    }
    if (current.axis !== "x") return;
    // Only a leftward move arms the action.
    if (dx >= 0) {
      set(0);
      return;
    }
    current.moved = true;
    const distance = -dx;
    const eased = distance > MAX ? MAX + (distance - MAX) * 0.12 : distance;
    set(-Math.min(eased, MAX + 30));
  };

  const finish = () => {
    const current = gesture.current;
    current.active = false;
    if (current.axis !== "x" || !current.moved) {
      reset();
      return;
    }
    if (-offsetRef.current >= THRESHOLD) complete();
    else reset();
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!gesture.current.moved) return;
    gesture.current.moved = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const progress = Math.min(-offset / THRESHOLD, 1);
  const undo = completed === true;

  return (
    <div
      className={cx(
        "swipe-row",
        dragging && "is-dragging",
        finishing && "is-completing",
        undo && "is-undo",
        completed && "is-complete",
        className,
      )}
      style={{ "--swipe": progress.toFixed(3) } as CSSProperties}
    >
      <div className="swipe-row-reveal" aria-hidden="true">
        <span className="swipe-row-label">{undo ? "Undo" : label}</span>
        <span className="swipe-row-badge">
          <Icon name={undo ? "refresh" : "check"} size={16} />
        </span>
      </div>
      <div
        className={cx("swipe-row-content", contentClassName)}
        style={{
          transform: offset !== 0 ? `translate3d(${offset}px, 0, 0)` : undefined,
          transition: resetting ? "none" : undefined,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onClickCapture={onClickCapture}
      >
        {children}
      </div>
    </div>
  );
}
