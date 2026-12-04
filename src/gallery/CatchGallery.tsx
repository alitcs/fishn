import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { Photo } from "../components";
import photography from "../data/photography.json";
import { catches } from "./catches";

function CatchCrop({ index, eager, grid = false }: {
  index: number;
  eager: boolean;
  grid?: boolean;
}) {
  const item = catches[index];
  const original = photography[item.image];
  const [x, y, width, height] = item.crop;
  const aspect = (original.width * width) / (original.height * height);
  return (
    <div className="catch-crop" style={{ "--crop-aspect": aspect } as CSSProperties}>
      <Photo
        name={item.image}
        alt={item.note}
        eager={eager}
        sizes={grid ? `(max-width: 700px) ${Math.round(45 / width)}vw, ${Math.round(30 / width)}vw` : `(max-width: 700px) ${Math.round(90 / width)}vw, ${Math.round(80 / width)}vw`}
        style={{
          width: 100 / width + "%",
          height: 100 / height + "%",
          left: (-x * 100) / width + "%",
          top: (-y * 100) / height + "%",
        }}
      />
    </div>
  );
}

export function JournalBrowser({ initialIndex = 0, onZoomOut, onActiveChange }: {
  initialIndex?: number;
  onZoomOut: () => void;
  onActiveChange: (index: number) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(initialIndex);
  const activeRef = useRef(initialIndex);
  const item = catches[active];

  function position(index: number, instant = false) {
    const element = rail.current;
    const frame = element?.querySelector<HTMLElement>(`[data-frame="${index}"]`);
    if (!element || !frame) return;
    element.scrollTo({
      // offsetLeft and clientWidth use the same coordinates, including desktop zoom.
      left: frame.offsetLeft - (element.clientWidth - frame.offsetWidth) / 2,
      behavior: instant || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  function goTo(index: number) {
    const next = (index + catches.length) % catches.length;
    position(next);
    activeRef.current = next;
    setActive(next);
  }

  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const observer = new ResizeObserver(() => position(activeRef.current, true));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    onActiveChange(active);
  }, [active, onActiveChange]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: catches.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    goTo(next);
  }

  return (
    <div className="journal-browser" onKeyDown={onKeyDown} role="region" aria-label="Journal photographs" aria-roledescription="carousel">
      <div
        className="journal-rail"
        ref={rail}
        tabIndex={0}
        aria-label="Browse photographs with left and right arrow keys"
        onScroll={() => {
          const element = rail.current;
          if (!element) return;
          const center = element.scrollLeft + element.clientWidth / 2;
          let closest = 0, distance = Infinity;
          element.querySelectorAll<HTMLElement>("[data-frame]").forEach((frame, index) => {
            const delta = Math.abs(frame.offsetLeft + frame.offsetWidth / 2 - center);
            if (delta < distance) { closest = index; distance = delta; }
          });
          activeRef.current = closest;
          setActive(closest);
        }}
      >
        {catches.map((photo, index) => (
          <button
            type="button"
            className="journal-frame"
            data-frame={index}
            key={photo.image}
            aria-label={active === index ? `Back to gallery from ${photo.title}` : `View ${photo.title}`}
            aria-pressed={active === index}
            tabIndex={active === index ? 0 : -1}
            onClick={() => active !== index ? goTo(index) : onZoomOut()}
          >
            <CatchCrop index={index} eager={Math.abs(index - active) <= 1} />
          </button>
        ))}
      </div>
      <p className="sr-only journal-photo-status" aria-live="polite" aria-atomic="true">{item.title}. Photograph {active + 1} of {catches.length}.</p>
      <div className="gallery-controls">
        <button type="button" onClick={() => goTo(active - 1)} aria-label="Previous photograph">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
        </button>
        <button type="button" onClick={onZoomOut} aria-label="Back to gallery">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></svg>
        </button>
        <button type="button" onClick={() => goTo(active + 1)} aria-label="Next photograph">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg>
        </button>
      </div>
    </div>
  );
}

export function JournalGrid({ onSelect, hidden = false }: {
  onSelect: (index: number) => void;
  hidden?: boolean;
}) {
  return (
    <div className="journal-grid-view" hidden={hidden} tabIndex={0} role="region" aria-label="Scroll photographs horizontally">
      <ul className="journal-grid" aria-label="All journal photographs">
        {catches.map((photo, index) => (
          <li key={photo.image}>
            <button type="button" className="journal-grid-tile" data-photo-index={index} aria-label={`View ${photo.title}`} onClick={() => onSelect(index)}>
              <span className="journal-grid-image"><CatchCrop index={index} eager={false} grid /></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
