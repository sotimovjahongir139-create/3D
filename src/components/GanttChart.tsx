"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addDays, addMonths, differenceInCalendarDays, endOfMonth, format, isSameDay, max as maxDate, min as minDate, parseISO, startOfDay, startOfMonth, subMonths } from "date-fns";
import { AlertTriangle, CalendarDays, History, Inbox, X } from "lucide-react";
import { STAGE_LABELS } from "@/lib/labels";
import { ModelThumb } from "@/components/ModelThumb";
import { ProductTypeDot } from "@/components/ProductTypeBadge";
import { ModelNumberTag } from "@/components/ModelEditors";
import { ModelDetailModal, type ModelDetail } from "@/components/ModelDetailModal";

type GanttItem = {
  id: string;
  currentStage: string;
  stageStart: string | null;
  deadline: string | null;
  model: { name: string; modelNumber?: string | null; category: string | null; imageUrl: string | null; productType?: { id: string; name: string; color: string } | null };
  logs: { stage: string; startDate: string; endDate: string }[];
};

type GanttChartProps = {
  items: GanttItem[];
  /**
   * Admin only: current-stage blocks can be dragged to another week. The body
   * moves the whole block, the right edge changes Muddat, the left edge
   * changes the stage start date.
   */
  canEdit?: boolean;
  /** Called after new dates are saved, so the parent can refetch its data. */
  onDeadlineSaved?: () => void;
};

// itemId is set only on a ProductionItem's *current*-stage segment: that is the
// one segment whose end is the item's deadline (Muddat), so it is the only one
// that can be rescheduled. Finished stages come from StageLog and are history.
type Segment = { stage: string; start: Date; end: Date; itemId?: string; stageStart?: Date | null; deadline?: Date | null };
type WeekCell = { start: Date; end: Date; offsetPx: number; widthPx: number; monthLabel: string; weekNo: number };

// move: the body was dragged, both dates shift by the same number of days.
// end: the right edge, only Muddat changes. start: the left edge, only the
// stage start date changes.
type DragMode = "move" | "start" | "end";
type DragState = { barId: string; segIdx: number; mode: DragMode; dx: number };
type PendingDrop = {
  barId: string;
  segIdx: number;
  itemId: string;
  mode: DragMode;
  // The target week is kept as its first day, not as a weekCells index: the
  // timeline can grow to the left while dragging, which shifts every index.
  cellStart: Date;
  stageStart: Date | null;
  currentDeadline: Date | null;
  x: number;
  y: number;
};

const UZ_MONTHS = [
  "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr",
];

// date-fns getDay(): 0 = Sunday
const UZ_WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];

// Pointer must travel this far before a press becomes a drag; a shorter press
// is still a click that opens the model detail modal.
const DRAG_THRESHOLD_PX = 4;
const AUTO_SCROLL_EDGE_PX = 40;
const AUTO_SCROLL_STEP_PX = 16;
const POPOVER_WIDTH_PX = 248;
const SAVE_ERROR = "Sanani saqlab bo'lmadi. Qaytadan urinib ko'ring.";
const HANDLE_PX = 8;

const STAGE_BAR_COLOR: Record<string, string> = {
  stage_umarxon: "bg-yellow",
  stage_3d: "bg-red",
  stage_mold: "bg-blue",
  stage_tayorlash: "bg-teal",
  stage_sales: "bg-green",
};

// Bar labels use one dark navy ink on every stage color: it reads >= 4.9:1 on
// all five fills (yellow/red/blue/teal/green), unlike white which fails on the
// lighter hues.
const STAGE_BAR_TEXT = "text-[#061033]";

// Final-stage models (post-production, awaiting or completed sale) always
// float to the top of the Gantt list, above everything still upstream.
const TOP_SORT_STAGES = new Set(["stage_tayorlash", "stage_sales"]);

const DAY_PX = 10;
const STICKY_COL_PX = 200;
const THUMB_SIZE = 26;
const BACK_MONTHS = 3;
const FORWARD_MONTHS = 3;
// While dragging at the left edge of an already fully scrolled-left chart,
// the timeline grows by one month at a time, up to this many months back.
const MAX_BACK_MONTHS = 36;

export function GanttChart({ items, canEdit = false, onDeadlineSaved }: GanttChartProps) {
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<ModelDetail | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const today = useMemo(() => startOfDay(new Date()), []);

  // Drag-to-reschedule state. dragStartRef holds the raw press (not yet a drag
  // until it passes DRAG_THRESHOLD_PX); drag drives rendering once it is one.
  const dragStartRef = useRef<{ barId: string; segIdx: number; itemId: string; mode: DragMode; stageStart: Date | null; currentDeadline: Date | null; originX: number } | null>(null);
  const suppressClickRef = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverCell, setHoverCell] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingDrop | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Saved dates are applied locally right away so the block moves without
  // waiting for the parent's refetch; cleared once fresh items arrive.
  const [overrides, setOverrides] = useState<Record<string, { stageStart: string | null; deadline: string | null }>>({});
  // Earliest month added to the left of the timeline while dragging backward.
  const [extendedStart, setExtendedStart] = useState<Date | null>(null);
  const scrollCompensateRef = useRef<number | null>(null);

  useEffect(() => {
    setOverrides({});
  }, [items]);

  useEffect(() => {
    if (!saveError) return;
    const t = setTimeout(() => setSaveError(null), 6000);
    return () => clearTimeout(t);
  }, [saveError]);

  const effectiveItems = useMemo(
    () => items.map((item) => (overrides[item.id] ? { ...item, ...overrides[item.id] } : item)),
    [items, overrides]
  );

  const bars = useMemo(() => {
    // Multiple ProductionItem records can share the same model name (separate
    // batches of the same physical model tracked through the stages at
    // different times). The Gantt merges every item with an identical model
    // name into one row, combining all of their segments - one row per model
    // name, not one row per database record.
    const groups = new Map<string, GanttItem[]>();
    effectiveItems.forEach((item) => {
      const key = item.model.name;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    });

    return Array.from(groups.entries()).map(([name, groupItems]) => {
      const segments: Segment[] = [];

      groupItems.forEach((item) => {
        [...item.logs]
          .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
          .forEach((log) => {
            segments.push({
              stage: log.stage,
              start: startOfDay(parseISO(log.startDate)),
              end: startOfDay(parseISO(log.endDate)),
            });
          });

        const explicitStart = item.stageStart ? startOfDay(parseISO(item.stageStart)) : null;
        const itemDeadline = item.deadline ? startOfDay(parseISO(item.deadline)) : null;
        // Bars are a static planned schedule, computed once from the data, never
        // recalculated against today. With both dates known, the bar spans start
        // -> due exactly. With only ONE date known (no start yet, or a deadline
        // that hasn't been set again after a stage transition), there is no
        // second point to draw a real span between - fabricating one (e.g. a
        // guessed multi-week window) would stretch the bar with a width that
        // doesn't correspond to any real date, which is the bug. Pin it to a
        // single-point marker at whichever one date is actually known instead.
        if (explicitStart && itemDeadline) {
          const end = itemDeadline > explicitStart ? itemDeadline : addDays(explicitStart, 1);
          segments.push({ stage: item.currentStage, start: explicitStart, end, itemId: item.id, stageStart: explicitStart, deadline: itemDeadline });
        } else if (explicitStart || itemDeadline) {
          const onlyDate = (explicitStart ?? itemDeadline)!;
          segments.push({ stage: item.currentStage, start: onlyDate, end: onlyDate, itemId: item.id, stageStart: explicitStart, deadline: itemDeadline });
        }
      });

      // Segments must read left-to-right in the order the model actually
      // moved through them, regardless of which underlying item they came
      // from or the order items were returned in.
      segments.sort((a, b) => a.start.getTime() - b.start.getTime());

      // The item whose own timeline starts latest represents the model's
      // current, most-relevant state - it drives the sticky column's overdue
      // icon, the tooltip, and what the detail modal shows on click.
      const itemSortKey = (item: GanttItem) => {
        const d = item.stageStart ?? item.deadline;
        return d ? parseISO(d).getTime() : 0;
      };
      const primary = groupItems.reduce((latest, item) => (itemSortKey(item) > itemSortKey(latest) ? item : latest));

      const deadline = primary.deadline ? startOfDay(parseISO(primary.deadline)) : null;
      const overdue = deadline ? today > deadline : false;

      return {
        id: name,
        modelName: name,
        modelCategory: primary.model.category,
        modelImageUrl: primary.model.imageUrl,
        modelType: primary.model.productType ?? null,
        modelNumber: primary.model.modelNumber ?? null,
        currentStage: primary.currentStage,
        stageStart: primary.stageStart,
        stageLabel: STAGE_LABELS[primary.currentStage] ?? primary.currentStage,
        deadline: primary.deadline,
        deadlineDate: deadline,
        overdue,
        segments,
        overallStart: segments[0]?.start ?? today,
      };
    });
  }, [effectiveItems, today]);

  // Ishlab chiqarish/Sotuv-stage models always float to the top, above
  // everything still upstream (Modeller/3D/Qolip); sort is stable so relative
  // order otherwise is unaffected. This re-runs on every render, so a model
  // moving into either final stage jumps up on the very next render with no
  // manual re-sort needed.
  const sortedBars = useMemo(() => {
    return [...bars].sort((a, b) => {
      const aTop = TOP_SORT_STAGES.has(a.currentStage) ? 0 : 1;
      const bTop = TOP_SORT_STAGES.has(b.currentStage) ? 0 : 1;
      return aTop - bTop;
    });
  }, [bars]);

  const defaultRangeStart = useMemo(() => startOfMonth(subMonths(today, BACK_MONTHS)), [today]);
  const defaultRangeEnd = useMemo(() => endOfMonth(addMonths(today, FORWARD_MONTHS)), [today]);

  const rangeStart = useMemo(() => {
    const base = rangeStartBase();
    return extendedStart && extendedStart < base ? extendedStart : base;
  }, [showFullHistory, bars, defaultRangeStart, extendedStart]); // eslint-disable-line react-hooks/exhaustive-deps

  function rangeStartBase(): Date {
    if (!showFullHistory) {
      // Current-stage blocks (the editable ones) are always on the grid, even
      // when they lie further back than the default window; otherwise they
      // would be pinned to the first visible week at the wrong date.
      const currentStarts = bars.flatMap((b) => b.segments.filter((s) => s.itemId).map((s) => s.start));
      return currentStarts.length ? startOfMonth(minDate([...currentStarts, defaultRangeStart])) : defaultRangeStart;
    }
    const earliestStart = bars.length ? minDate(bars.map((b) => b.overallStart)) : defaultRangeStart;
    return startOfMonth(minDate([earliestStart, defaultRangeStart]));
  }


  const rangeEnd = useMemo(() => {
    // Must cover every segment's own end date, not just the primary item's
    // deadline - a model with only a start date (no deadline) still has a
    // real date that needs to be on the grid. Missing it here would silently
    // clamp cellIndexForDate to the last visible cell instead of the correct
    // one, which is exactly the kind of "wrong week" bug this guards against.
    const segmentEnds = bars.flatMap((b) => b.segments.map((s) => s.end));
    const furthest = segmentEnds.length ? maxDate(segmentEnds) : defaultRangeEnd;
    return endOfMonth(maxDate([furthest, defaultRangeEnd, today]));
  }, [bars, defaultRangeEnd, today]);

  const months = useMemo(() => {
    const result: { start: Date; label: string; totalDays: number; weeks: number[] }[] = [];
    let cursor = startOfMonth(rangeStart);
    while (cursor <= rangeEnd) {
      const monthEnd = endOfMonth(cursor);
      const totalDays = differenceInCalendarDays(monthEnd, cursor) + 1;
      const week4 = Math.max(totalDays - 21, 1);
      result.push({
        start: cursor,
        label: UZ_MONTHS[cursor.getMonth()],
        totalDays,
        weeks: [7, 7, 7, week4],
      });
      cursor = addMonths(cursor, 1);
    }
    return result;
  }, [rangeStart, rangeEnd]);

  const totalDays = differenceInCalendarDays(rangeEnd, rangeStart) + 1;
  const totalWidth = totalDays * DAY_PX;
  const todayOffsetPx = differenceInCalendarDays(today, rangeStart) * DAY_PX;

  // Same week-cell partitioning as the header grid (months -> [7,7,7,week4] day
  // groups), flattened into one array with each cell's pixel position. Bars snap
  // to these cell boundaries instead of exact day offsets, so a bar's edges
  // always land on a grid line like the header, never a fractional day/pixel.
  const weekCells = useMemo(() => {
    const cells: WeekCell[] = [];
    let offsetPx = 0;
    months.forEach((month) => {
      let cursor = month.start;
      const firstCellOfMonth = cells.length;
      month.weeks.forEach((days) => {
        const end = addDays(cursor, days);
        cells.push({ start: cursor, end, offsetPx, widthPx: days * DAY_PX, monthLabel: month.label, weekNo: cells.length - firstCellOfMonth + 1 });
        offsetPx += days * DAY_PX;
        cursor = end;
      });
    });
    return cells;
  }, [months]);

  const cellIndexForDate = (date: Date): number => {
    for (let i = 0; i < weekCells.length; i++) {
      if (date >= weekCells[i].start && date < weekCells[i].end) return i;
    }
    if (weekCells.length === 0) return 0;
    return date < weekCells[0].start ? 0 : weekCells.length - 1;
  };

  // Vertical gridlines for the body rows, computed once (not per row): a strong
  // line at each month start, thin lines at the week subdivisions within it.
  const gridLines = useMemo(() => {
    const lines: { offsetPx: number; strong: boolean }[] = [];
    months.forEach((month) => {
      const monthOffsetPx = differenceInCalendarDays(month.start, rangeStart) * DAY_PX;
      lines.push({ offsetPx: monthOffsetPx, strong: true });
      let acc = monthOffsetPx;
      month.weeks.slice(0, -1).forEach((days) => {
        acc += days * DAY_PX;
        lines.push({ offsetPx: acc, strong: false });
      });
    });
    return lines;
  }, [months, rangeStart]);

  // Center on today when the chart first appears and when the history toggle
  // changes - but not when the timeline grows to the left during a drag.
  const centeredRef = useRef(false);
  useEffect(() => {
    centeredRef.current = false;
  }, [showFullHistory]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || centeredRef.current) return;
    centeredRef.current = true;
    el.scrollLeft = Math.max(0, todayOffsetPx - el.clientWidth / 2);
  }, [todayOffsetPx, showFullHistory, bars.length]);

  // After months were added on the left, keep the same dates under the
  // pointer by scrolling right by the added width.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const prevWidth = scrollCompensateRef.current;
    if (!el || prevWidth === null) return;
    scrollCompensateRef.current = null;
    el.scrollLeft += totalWidth - prevWidth;
  }, [totalWidth]);

  const extendBackward = () => {
    if (scrollCompensateRef.current !== null) return;
    const next = startOfMonth(subMonths(rangeStart, 1));
    if (next < startOfMonth(subMonths(today, MAX_BACK_MONTHS))) return;
    scrollCompensateRef.current = totalWidth;
    setExtendedStart(next);
  };

  // Week column under a viewport x coordinate, using the same weekCells the
  // header and the bars use; null when the pointer is off the timeline.
  const cellAtClientX = (clientX: number): number | null => {
    const el = scrollRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left + STICKY_COL_PX || clientX > rect.right) return null;
    const x = clientX - rect.left + el.scrollLeft - STICKY_COL_PX;
    const idx = weekCells.findIndex((c) => x >= c.offsetPx && x < c.offsetPx + c.widthPx);
    return idx === -1 ? null : idx;
  };

  const handleSegmentPointerDown = (e: React.PointerEvent, barId: string, segIdx: number, segment: Segment) => {
    if (!canEdit || !segment.itemId || pending || saving || e.button !== 0) return;
    const handle = (e.target as HTMLElement).closest("[data-handle]")?.getAttribute("data-handle");
    const mode: DragMode = handle === "start" ? "start" : handle === "end" ? "end" : "move";
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      barId,
      segIdx,
      itemId: segment.itemId,
      mode,
      stageStart: segment.stageStart ?? null,
      currentDeadline: segment.deadline ?? null,
      originX: e.clientX,
    };
  };

  const handleSegmentPointerMove = (e: React.PointerEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.originX;
    if (!drag && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
    setActiveTooltip(null);
    lastPointerXRef.current = e.clientX;
    setDrag({ barId: start.barId, segIdx: start.segIdx, mode: start.mode, dx });
    setHoverCell(cellAtClientX(e.clientX));
  };

  // While a drag is active and the pointer rests near either edge, keep
  // scrolling (and, at the far left, add earlier months) without needing
  // further pointer movement. Reads the latest closure through a ref.
  const lastPointerXRef = useRef(0);
  const autoScrollTickRef = useRef<() => void>(() => {});
  autoScrollTickRef.current = () => {
    const el = scrollRef.current;
    if (!el) return;
    const x = lastPointerXRef.current;
    const rect = el.getBoundingClientRect();
    if (x > rect.right - AUTO_SCROLL_EDGE_PX) el.scrollLeft += AUTO_SCROLL_STEP_PX;
    else if (x < rect.left + STICKY_COL_PX + AUTO_SCROLL_EDGE_PX) {
      if (el.scrollLeft <= 0) extendBackward();
      else el.scrollLeft -= AUTO_SCROLL_STEP_PX;
    } else return;
    setHoverCell(cellAtClientX(x));
  };
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const t = setInterval(() => autoScrollTickRef.current(), 40);
    return () => clearInterval(t);
  }, [dragging]);

  const endDrag = () => {
    dragStartRef.current = null;
    setDrag(null);
  };

  const handleSegmentPointerUp = (e: React.PointerEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const wasDrag = drag !== null;
    endDrag();
    if (!wasDrag) return; // plain click: onClick opens the detail modal
    suppressClickRef.current = true;

    const cellIdx = cellAtClientX(e.clientX);
    if (cellIdx === null) {
      setHoverCell(null); // dropped off the timeline: snap back
      return;
    }
    setHoverCell(cellIdx);
    setPending({
      barId: start.barId,
      segIdx: start.segIdx,
      itemId: start.itemId,
      mode: start.mode,
      cellStart: weekCells[cellIdx].start,
      stageStart: start.stageStart,
      currentDeadline: start.currentDeadline,
      x: Math.min(Math.max(8, e.clientX - POPOVER_WIDTH_PX / 2), window.innerWidth - POPOVER_WIDTH_PX - 8),
      y: e.clientY,
    });
  };

  const handleSegmentPointerCancel = () => {
    endDrag();
    setHoverCell(null);
  };

  const cancelPending = useCallback(() => {
    if (saving) return;
    setPending(null);
    setHoverCell(null);
  }, [saving]);

  useEffect(() => {
    if (!pending) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancelPending();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, cancelPending]);

  // New dates for a day picked in the popover, per drag mode. undefined means
  // that field is left unchanged.
  const datesForPick = (p: PendingDrop, day: Date): { stageStart?: Date; deadline?: Date } => {
    if (p.mode === "start") return { stageStart: day };
    if (p.mode === "end") return { deadline: day };
    // move: the picked day is the new deadline and the start date shifts by
    // the same number of days, so the block keeps its length. A block with
    // only one date moves that date.
    if (p.currentDeadline) {
      const delta = differenceInCalendarDays(day, p.currentDeadline);
      return { deadline: day, ...(p.stageStart ? { stageStart: addDays(p.stageStart, delta) } : {}) };
    }
    return { stageStart: day };
  };

  // Same endpoint and date format as the Admin "Sanalarni tahrirlash" dialog:
  // ProductionItem.stageStart / deadline stay the single source of truth for
  // every page.
  const saveDates = async (day: Date) => {
    if (!pending) return;
    const { itemId } = pending;
    const next = datesForPick(pending, day);
    const body: Record<string, string> = {};
    if (next.stageStart) body.stageStart = format(next.stageStart, "yyyy-MM-dd");
    if (next.deadline) body.deadline = format(next.deadline, "yyyy-MM-dd");
    setSaving(true);
    try {
      const res = await fetch(`/api/items/${itemId}/dates`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const saved: { stageStart: string | null; deadline: string | null } = await res.json();
      setOverrides((prev) => ({ ...prev, [itemId]: { stageStart: saved.stageStart, deadline: saved.deadline } }));
      onDeadlineSaved?.();
    } catch (err) {
      console.error("[GanttChart] failed to save dates:", err);
      setSaveError(SAVE_ERROR);
    } finally {
      setSaving(false);
      setPending(null);
      setHoverCell(null);
    }
  };

  const pendingCellIdx = pending ? weekCells.findIndex((c) => isSameDay(c.start, pending.cellStart)) : -1;
  const pendingCell = pendingCellIdx >= 0 ? weekCells[pendingCellIdx] : null;
  const pendingDays = pendingCell
    ? Array.from({ length: differenceInCalendarDays(pendingCell.end, pendingCell.start) }, (_, i) => addDays(pendingCell.start, i))
    : [];
  const pendingMarked = pending ? (pending.mode === "start" ? pending.stageStart : pending.currentDeadline ?? pending.stageStart) : null;
  const pendingTitle = pending?.mode === "start" ? "Bosqichga tushgan sanani tanlang" : "Yangi muddatni tanlang";

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-line/20">
        <h3 className="font-display font-bold text-ink text-sm sm:text-base">Gantt chart</h3>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowFullHistory((v) => !v)}
            className="flex items-center gap-1.5 btn-secondary px-3 py-1.5 text-xs"
          >
            <History size={13} />
            {showFullHistory ? "Joriy oynani ko'rsatish" : "To'liq tarixni ko'rsatish"}
          </button>
        </div>
      </div>

      {saveError && (
        <div role="alert" className="flex items-center gap-2 border-b border-red/30 bg-red/10 px-4 sm:px-5 py-2.5 text-sm text-soft-red">
          <AlertTriangle size={15} className="shrink-0" />
          <span className="flex-1">{saveError}</span>
          <button type="button" onClick={() => setSaveError(null)} aria-label="Yopish" className="rounded-full p-1 hover:bg-red/15">
            <X size={14} />
          </button>
        </div>
      )}

      {bars.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-muted">
          <Inbox size={28} className="icon-glow mx-auto mb-2" />
          Bandlar yo&apos;q
        </div>
      ) : (
        <div ref={scrollRef} className="overflow-x-auto">
          <div style={{ width: STICKY_COL_PX + totalWidth }}>
            <div className="flex sticky top-0 z-20 bg-card">
              <div
                className="sticky left-0 z-30 bg-card shrink-0 border-b border-r border-line/30"
                style={{ width: STICKY_COL_PX }}
              />
              {months.map((month, i) => (
                <div key={i} className="border-b border-l border-line/30" style={{ width: month.totalDays * DAY_PX }}>
                  <div className="text-center text-[11px] font-semibold uppercase tracking-wider text-muted py-1 whitespace-nowrap">{month.label}</div>
                  <div className="flex">
                    {month.weeks.map((days, wi) => (
                      <div
                        key={wi}
                        className={`text-center text-[10px] border-l border-line/30 first:border-l-0 py-0.5 ${
                          hoverCell === i * 4 + wi ? "bg-cyan/25 font-bold text-cyan" : "text-muted"
                        }`}
                        style={{ width: days * DAY_PX }}
                      >
                        {wi + 1}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="relative">
              {gridLines.map((line, i) => (
                <div
                  key={i}
                  className={`pointer-events-none absolute top-0 bottom-0 w-px ${line.strong ? "bg-line/30" : "bg-line/15"}`}
                  style={{ left: STICKY_COL_PX + line.offsetPx }}
                />
              ))}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-cyan/80 shadow-[0_0_8px_rgb(var(--color-cyan))] z-10"
                style={{ left: STICKY_COL_PX + todayOffsetPx }}
              />
              {hoverCell !== null && weekCells[hoverCell] && (
                <div
                  data-testid="gantt-drop-column"
                  className="pointer-events-none absolute top-0 bottom-0 z-[5] border-x border-cyan/70 bg-cyan/15 shadow-[0_0_16px_rgb(var(--color-cyan)/0.35)]"
                  style={{ left: STICKY_COL_PX + weekCells[hoverCell].offsetPx, width: weekCells[hoverCell].widthPx }}
                />
              )}
              {sortedBars.map((bar) => {
                const openDetail = () =>
                  setSelectedDetail({
                    name: bar.modelName,
                    modelNumber: bar.modelNumber,
                    category: bar.modelCategory,
                    imageUrl: bar.modelImageUrl,
                    currentStage: bar.currentStage,
                    stageStart: bar.stageStart,
                    deadline: bar.deadline,
                  });

                // Snap each segment to whole week-cells (start's cell -> end's
                // cell, both inclusive). Segments are chronologically sorted,
                // but their cell ranges can still collide - either sharing a
                // boundary date, or (for merged rows combining multiple items)
                // genuinely starting in the same week. Either way, push each
                // segment to start right after the previous one ends, so they
                // always sit in strict left-to-right sequence with no overlap.
                const cellRanges = bar.segments.map((segment) => ({
                  startIdx: cellIndexForDate(segment.start),
                  endIdx: cellIndexForDate(segment.end),
                }));
                for (let i = 1; i < cellRanges.length; i++) {
                  if (cellRanges[i].startIdx <= cellRanges[i - 1].endIdx) {
                    cellRanges[i].startIdx = cellRanges[i - 1].endIdx + 1;
                    if (cellRanges[i].endIdx < cellRanges[i].startIdx) {
                      cellRanges[i].endIdx = cellRanges[i].startIdx;
                    }
                  }
                }
                // While the date popover is open, preview the dropped block in
                // its target week: move shifts the whole block so its end lands
                // there, end/start move only that edge (the other edge follows
                // only if the block would otherwise be inverted).
                if (pending && pending.barId === bar.id && cellRanges[pending.segIdx] && pendingCellIdx >= 0) {
                  const r = cellRanges[pending.segIdx];
                  if (pending.mode === "move") {
                    const shift = pendingCellIdx - (pending.currentDeadline ? r.endIdx : r.startIdx);
                    r.startIdx = Math.max(0, r.startIdx + shift);
                    r.endIdx = Math.max(0, r.endIdx + shift);
                  } else if (pending.mode === "end") {
                    r.endIdx = pendingCellIdx;
                    if (r.startIdx > r.endIdx) r.startIdx = r.endIdx;
                  } else {
                    r.startIdx = pendingCellIdx;
                    if (r.endIdx < r.startIdx) r.endIdx = r.startIdx;
                  }
                }

                return (
                  <div key={bar.id} className="flex items-center border-b border-line/30 h-9 relative">
                    <button
                      type="button"
                      onClick={openDetail}
                      className="sticky left-0 z-10 bg-card shrink-0 border-r border-line/30 px-3 flex items-center gap-2 h-full text-left hover:bg-primary/10"
                      style={{ width: STICKY_COL_PX }}
                      title={bar.modelName}
                    >
                      <ModelThumb src={bar.modelImageUrl} alt={bar.modelName} size={THUMB_SIZE} rounded="lg" />
                      <span className="text-xs font-medium text-ink truncate">{bar.modelName}</span>
                      <ProductTypeDot type={bar.modelType} />
                      <ModelNumberTag number={bar.modelNumber} />
                      {bar.overdue && (
                        <AlertTriangle size={13} className="text-soft-red shrink-0" aria-label="Kechikkan" />
                      )}
                    </button>
                    <div className="relative h-full shrink-0" style={{ width: totalWidth }}>
                      {bar.segments.map((segment, si) => {
                        const { startIdx, endIdx } = cellRanges[si];
                        const startCell = weekCells[startIdx];
                        const endCell = weekCells[endIdx];
                        if (!startCell || !endCell) return null;
                        const segOffsetPx = startCell.offsetPx;
                        const segWidthPx = endCell.offsetPx + endCell.widthPx - startCell.offsetPx;
                        const isLast = si === bar.segments.length - 1;
                        const overdueRing = isLast && bar.overdue ? "ring-inset ring-2 ring-ink/80" : "";
                        const textColor = STAGE_BAR_TEXT;
                        const draggable = canEdit && !!segment.itemId;
                        const isDragging = drag?.barId === bar.id && drag.segIdx === si;
                        // Live feedback while dragging: the body slides, an
                        // edge stretches or shrinks the block (never below 10px).
                        let liveLeft = segOffsetPx;
                        let liveWidth = segWidthPx;
                        let liveShift: number | undefined;
                        if (isDragging) {
                          if (drag.mode === "move") liveShift = drag.dx;
                          else if (drag.mode === "end") liveWidth = Math.max(10, segWidthPx + drag.dx);
                          else {
                            const dx = Math.min(drag.dx, segWidthPx - 10);
                            liveLeft = segOffsetPx + dx;
                            liveWidth = segWidthPx - dx;
                          }
                        }
                        const isPending = pending?.barId === bar.id && pending.segIdx === si;
                        const dragClasses = isDragging
                          ? "z-20 opacity-80 ring-2 ring-cyan shadow-[0_0_14px_rgb(var(--color-cyan)/0.6)] cursor-grabbing"
                          : isPending
                            ? "z-20 ring-2 ring-cyan shadow-[0_0_14px_rgb(var(--color-cyan)/0.6)]"
                            : draggable
                              ? "cursor-grab"
                              : "cursor-pointer";

                        return (
                          <div
                            key={si}
                            data-testid={draggable ? "gantt-draggable" : undefined}
                            data-item-id={segment.itemId}
                            title={draggable ? "Blokni boshqa haftaga sudrang. Chetlarini sudrab sanalardan birini o'zgartiring" : undefined}
                            className={`absolute inset-y-0 overflow-hidden select-none ${STAGE_BAR_COLOR[segment.stage] ?? "bg-ink/30"} ${overdueRing} ${dragClasses} ${
                              draggable ? "touch-none" : ""
                            }`}
                            style={{
                              left: liveLeft,
                              width: liveWidth,
                              transform: liveShift !== undefined ? `translateX(${liveShift}px)` : undefined,
                            }}
                            onMouseEnter={() => !drag && !pending && setActiveTooltip(bar.id)}
                            onMouseLeave={() => setActiveTooltip(null)}
                            onPointerDown={(e) => handleSegmentPointerDown(e, bar.id, si, segment)}
                            onPointerMove={handleSegmentPointerMove}
                            onPointerUp={handleSegmentPointerUp}
                            onPointerCancel={handleSegmentPointerCancel}
                            onClick={() => {
                              if (suppressClickRef.current) {
                                suppressClickRef.current = false;
                                return;
                              }
                              openDetail();
                            }}
                          >
                            <span
                              className={`flex h-full w-full items-center justify-center truncate px-1 text-[9px] font-semibold leading-none ${textColor}`}
                            >
                              {STAGE_LABELS[segment.stage] ?? segment.stage}
                            </span>
                            {draggable && (
                              <>
                                <div
                                  data-handle="start"
                                  data-testid="gantt-handle-start"
                                  title="Bosqichga tushgan sanani o'zgartirish"
                                  className="absolute inset-y-0 left-0 cursor-ew-resize hover:bg-[#061033]/25"
                                  style={{ width: HANDLE_PX }}
                                />
                                <div
                                  data-handle="end"
                                  data-testid="gantt-handle-end"
                                  title="Muddatni o'zgartirish"
                                  className="absolute inset-y-0 right-0 cursor-ew-resize hover:bg-[#061033]/25"
                                  style={{ width: HANDLE_PX }}
                                />
                              </>
                            )}
                          </div>
                        );
                      })}
                      {activeTooltip === bar.id && (
                        <div
                          className="panel absolute -top-2 -translate-y-full z-30 border-cyan/50 px-3 py-2 text-xs text-ink shadow-lg whitespace-nowrap"
                          style={{ left: differenceInCalendarDays(bar.overallStart, rangeStart) * DAY_PX }}
                        >
                          <div className="font-semibold">
                            {bar.modelName}
                            {bar.modelNumber && <span className="ml-1.5 tabular-nums text-cyan/90">№ {bar.modelNumber}</span>}
                          </div>
                          {bar.modelType && <div className="text-muted">Turi: {bar.modelType.name}</div>}
                          <div className="text-muted">{bar.stageLabel}</div>
                          <div className="text-muted">
                            {bar.deadline ? `Muddat: ${bar.deadlineDate!.toLocaleDateString("uz-UZ")}` : "Muddat belgilanmagan"}
                          </div>
                          {bar.overdue && <div className="text-soft-red font-medium">Kechikkan</div>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {pending && pendingCell && (
        <>
          <div className="fixed inset-0 z-40" onClick={cancelPending} aria-hidden="true" />
          <div
            role="dialog"
            aria-label={pendingTitle}
            data-testid="gantt-date-popover"
            className="panel fixed z-50 border-cyan/50 p-3 shadow-[0_12px_40px_rgb(2_6_30/0.6),0_0_18px_rgb(30_144_255/0.3)]"
            style={{
              left: pending.x,
              width: POPOVER_WIDTH_PX,
              ...(pending.y > window.innerHeight / 2
                ? { bottom: window.innerHeight - pending.y + 12 }
                : { top: pending.y + 12 }),
            }}
          >
            <div className="mb-2 flex items-center gap-2">
              <span className="icon-tile h-7 w-7">
                <CalendarDays size={15} className="icon-glow" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink">{pendingTitle}</div>
                <div className="text-xs text-muted">
                  {pendingCell.monthLabel}, {pendingCell.weekNo}-hafta
                </div>
              </div>
            </div>
            {pending.mode === "move" && pending.currentDeadline && pending.stageStart && (
              <p className="mb-2 text-xs text-muted">Blok butunligicha suriladi, uzunligi saqlanadi.</p>
            )}
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {pendingDays.map((day) => {
                // The only rule: start date may not be after the deadline. A
                // whole-block move keeps the order, so it never disables a day.
                const blockedReason =
                  pending.mode === "end" && pending.stageStart && day < pending.stageStart
                    ? "Bosqichga tushgan sanadan oldin bo'lishi mumkin emas"
                    : pending.mode === "start" && pending.currentDeadline && day > pending.currentDeadline
                      ? "Muddatdan keyin bo'lishi mumkin emas"
                      : null;
                const isCurrent = !!pendingMarked && isSameDay(day, pendingMarked);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    disabled={!!blockedReason || saving}
                    onClick={() => saveDates(day)}
                    title={blockedReason ?? undefined}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      isCurrent
                        ? "border-cyan/60 bg-cyan/10 text-cyan"
                        : "border-line/25 text-ink enabled:hover:border-cyan enabled:hover:bg-primary/10"
                    }`}
                  >
                    <span className="font-medium">{format(day, "dd.MM.yyyy")}</span>
                    <span className="text-xs text-muted">{UZ_WEEKDAYS[day.getDay()]}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={cancelPending}
              disabled={saving}
              className="btn-secondary mt-3 w-full py-1.5 text-sm"
            >
              {saving ? "Saqlanmoqda..." : "Bekor qilish"}
            </button>
          </div>
        </>
      )}

      <ModelDetailModal detail={selectedDetail} onClose={() => setSelectedDetail(null)} />
    </div>
  );
}
