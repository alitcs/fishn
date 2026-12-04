import { useLayoutEffect, useRef, useState } from "react";
import { JournalBrowser, JournalGrid } from "./CatchGallery";

export function JournalSection() {
  const [selected, setSelected] = useState<number | null>(null);
  const section = useRef<HTMLElement>(null);
  const viewedIndex = useRef(0);
  const returnPosition = useRef<{ windowY: number; pageY: number; gridX: number } | null>(null);

  function openPhoto(index: number) {
    returnPosition.current = {
      windowY: window.scrollY,
      pageY: section.current?.closest(".booking-home")?.scrollTop ?? 0,
      gridX: section.current?.querySelector(".journal-grid-view")?.scrollLeft ?? 0,
    };
    viewedIndex.current = index;
    setSelected(index);
  }

  useLayoutEffect(() => {
    const element = section.current;
    if (!element) return;
    if (selected !== null) {
      element.scrollIntoView({ block: "start", behavior: "instant" });
      element.querySelector<HTMLElement>(".journal-rail")?.focus({ preventScroll: true });
    } else if (returnPosition.current) {
      window.scrollTo({ top: returnPosition.current.windowY, behavior: "instant" });
      element.closest(".booking-home")?.scrollTo({ top: returnPosition.current.pageY, behavior: "instant" });
      const grid = element.querySelector<HTMLElement>(".journal-grid-view");
      grid?.scrollTo({ left: returnPosition.current.gridX, behavior: "instant" });
      const tile = element.querySelector<HTMLElement>(`[data-photo-index="${viewedIndex.current}"]`);
      tile?.focus({ preventScroll: true });
      const bounds = tile?.getBoundingClientRect();
      const gridBounds = grid?.getBoundingClientRect();
      if (tile && grid && bounds && gridBounds && (bounds.left < gridBounds.left || bounds.right > gridBounds.right)) {
        grid.scrollTo({ left: tile.offsetLeft - (grid.clientWidth - tile.offsetWidth) / 2, behavior: "instant" });
      }
      if (bounds && (bounds.top < 88 || bounds.bottom > window.innerHeight)) {
        tile?.scrollIntoView({ block: "center", behavior: "instant" });
      }
    }
  }, [selected]);
  return (
    <section id="journal" ref={section} className="journal-chapter" aria-labelledby="journal-title" onKeyDown={(event) => {
      if (event.key === "Escape" && selected !== null) { event.preventDefault(); setSelected(null); }
    }}>
      <h2 id="journal-title" className="sr-only">Journal</h2>
      <JournalGrid hidden={selected !== null} onSelect={openPhoto} />
      {selected !== null && <div className="journal-detail">
        <JournalBrowser initialIndex={selected} onZoomOut={() => setSelected(null)} onActiveChange={(index) => { viewedIndex.current = index; }} />
      </div>}
    </section>
  );
}
