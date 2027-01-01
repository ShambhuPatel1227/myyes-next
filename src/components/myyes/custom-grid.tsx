"use client";

import { Responsive, WidthProvider, type Layout } from "react-grid-layout/legacy";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { widgetDef, type LayoutItem } from "@/domain/dashboard-layout";
import { Empty, Section } from "./primitives";

const Grid = WidthProvider(Responsive);
const ROW_HEIGHT = 80;

/** The dashboard in edit mode: drag by the heading, resize from the corner, remove with ×. */
export default function CustomGrid({
  layout,
  views,
  onChange,
  onRemove,
}: {
  layout: LayoutItem[];
  views: Record<string, ReactNode>;
  onChange: (layout: LayoutItem[]) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <Grid
      className="custom-grid"
      // One 12-column layout: a second one would take the changes, and only "lg" is saved.
      breakpoints={{ lg: 750, sm: 500, xs: 0 }}
      cols={{ lg: 12, sm: 1, xs: 1 }}
      rowHeight={ROW_HEIGHT}
      margin={[18, 18]}
      containerPadding={[0, 0]}
      draggableCancel=".remove-btn"
      layouts={{
        lg: layout.map((l) => {
          const d = widgetDef(l.id);
          return {
            i: l.id,
            x: l.x,
            y: l.y,
            w: l.w,
            h: l.h,
            minW: d?.minW ?? 1,
            minH: d?.minH ?? 1,
          };
        }),
      }}
      onLayoutChange={(current: Layout, all: Partial<Record<string, Layout>>) => {
        const lg = all["lg"] ?? current;
        onChange(
          layout.map((l) => {
            const g = lg.find((x) => x.i === l.id);
            return g ? { id: l.id, x: g.x, y: g.y, w: g.w, h: g.h } : l;
          }),
        );
      }}
    >
      {layout.map((l) => {
        const title = widgetDef(l.id)?.title ?? l.id;
        return (
          <div key={l.id} className="grid-widget">
            <button
              type="button"
              className="remove-btn"
              data-id={l.id}
              aria-label={`Remove ${title}`}
              onClick={() => onRemove(l.id)}
            >
              <X size={14} />
            </button>
            {views[l.id] ?? (
              <Section title={title}>
                <Empty text="This widget is unavailable for your account." hint="" />
              </Section>
            )}
          </div>
        );
      })}
    </Grid>
  );
}
