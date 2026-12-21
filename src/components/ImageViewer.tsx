import { useI18n } from '../i18n';
import React, { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import NgaImage from "./NgaImage";

interface ImageViewerProps {
  src: string;
  alt?: string;
  onClose: () => void;
}

interface ViewTransform {
  scale: number;
  x: number;
  y: number;
}

interface PointerPosition {
  x: number;
  y: number;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const ZOOM_STEP = 0.75;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const distanceBetween = (first: PointerPosition, second: PointerPosition) =>
  Math.hypot(second.x - first.x, second.y - first.y);

const centerBetween = (first: PointerPosition, second: PointerPosition) => ({
  x: (first.x + second.x) / 2,
  y: (first.y + second.y) / 2,
});

export default function ImageViewer({ src, alt = "Image preview", onClose }: ImageViewerProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const pointersRef = useRef(new Map<number, PointerPosition>());
  const pointerStartsRef = useRef(new Map<number, PointerPosition>());
  const lastGestureCenterRef = useRef<PointerPosition | null>(null);
  const lastPinchDistanceRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; position: PointerPosition } | null>(null);
  const lastTouchDoubleTapAtRef = useRef(0);
  const closeRef = useRef(onClose);
  const historyMarkerRef = useRef(`nreader-image-${Date.now()}-${Math.random()}`);
  const historyEntryActiveRef = useRef(false);
  const [transform, setTransform] = useState<ViewTransform>({ scale: 1, x: 0, y: 0 });
  const [isAnimating, setIsAnimating] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  closeRef.current = onClose;

  const constrainTransform = (next: ViewTransform): ViewTransform => {
    const scale = clamp(next.scale, MIN_SCALE, MAX_SCALE);
    const container = containerRef.current;
    const image = imageRef.current;

    if (!container || !image) {
      return { scale, x: next.x, y: next.y };
    }

    const maxX = Math.max(0, (image.clientWidth * scale - container.clientWidth) / 2);
    const maxY = Math.max(0, (image.clientHeight * scale - container.clientHeight) / 2);

    return {
      scale,
      x: scale === MIN_SCALE ? 0 : clamp(next.x, -maxX, maxX),
      y: scale === MIN_SCALE ? 0 : clamp(next.y, -maxY, maxY),
    };
  };

  const zoomAt = (clientX: number, clientY: number, requestedScale: number) => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const pointX = clientX - (rect.left + rect.width / 2);
    const pointY = clientY - (rect.top + rect.height / 2);

    setTransform((current) => {
      const nextScale = clamp(requestedScale, MIN_SCALE, MAX_SCALE);
      const ratio = nextScale / current.scale;
      return constrainTransform({
        scale: nextScale,
        x: pointX - (pointX - current.x) * ratio,
        y: pointY - (pointY - current.y) * ratio,
      });
    });
  };

  const resetView = () => {
    setIsAnimating(true);
    setTransform({ scale: 1, x: 0, y: 0 });
  };

  const requestClose = () => {
    const marker = historyMarkerRef.current;
    if (historyEntryActiveRef.current && window.history.state?.nreaderImageViewer === marker) {
      window.history.back();
      return;
    }
    closeRef.current();
  };

  useEffect(() => {
    setTransform({ scale: 1, x: 0, y: 0 });
    setIsLoaded(false);
    setLoadFailed(false);
  }, [src]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    const handlePopState = () => {
      if (!historyEntryActiveRef.current) return;
      historyEntryActiveRef.current = false;
      closeRef.current();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("popstate", handlePopState);

    // Deferring avoids duplicate history entries from React StrictMode's development check.
    const historyTimer = window.setTimeout(() => {
      const marker = historyMarkerRef.current;
      window.history.pushState(
        { ...window.history.state, nreaderImageViewer: marker },
        "",
        window.location.href,
      );
      historyEntryActiveRef.current = true;
    }, 0);

    return () => {
      window.clearTimeout(historyTimer);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("popstate", handlePopState);
      document.body.style.overflow = previousOverflow;

      const marker = historyMarkerRef.current;
      if (historyEntryActiveRef.current && window.history.state?.nreaderImageViewer === marker) {
        historyEntryActiveRef.current = false;
        window.history.back();
      }
    };
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const position = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, position);
    pointerStartsRef.current.set(event.pointerId, position);
    setIsAnimating(false);

    const pointers = Array.from(pointersRef.current.values()) as PointerPosition[];
    if (pointers.length === 1) {
      lastGestureCenterRef.current = pointers[0];
      lastPinchDistanceRef.current = null;
    } else if (pointers.length === 2) {
      lastGestureCenterRef.current = centerBetween(pointers[0], pointers[1]);
      lastPinchDistanceRef.current = distanceBetween(pointers[0], pointers[1]);
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const pointers = Array.from(pointersRef.current.values()) as PointerPosition[];
    if (pointers.length === 2) {
      const center = centerBetween(pointers[0], pointers[1]);
      const distance = distanceBetween(pointers[0], pointers[1]);
      const previousCenter = lastGestureCenterRef.current || center;
      const previousDistance = lastPinchDistanceRef.current || distance;

      setTransform((current) => {
        const nextScale = clamp(current.scale * (distance / previousDistance), MIN_SCALE, MAX_SCALE);
        const ratio = nextScale / current.scale;
        const containerRect = containerRef.current?.getBoundingClientRect();
        const centerX = containerRect ? center.x - (containerRect.left + containerRect.width / 2) : 0;
        const centerY = containerRect ? center.y - (containerRect.top + containerRect.height / 2) : 0;

        return constrainTransform({
          scale: nextScale,
          x: current.x + (center.x - previousCenter.x) + (centerX - current.x) * (1 - ratio),
          y: current.y + (center.y - previousCenter.y) + (centerY - current.y) * (1 - ratio),
        });
      });

      lastGestureCenterRef.current = center;
      lastPinchDistanceRef.current = distance;
      return;
    }

    if (pointers.length === 1 && lastGestureCenterRef.current) {
      const currentPointer = pointers[0];
      const previousPointer = lastGestureCenterRef.current;
      setTransform((current) => constrainTransform({
        ...current,
        x: current.x + currentPointer.x - previousPointer.x,
        y: current.y + currentPointer.y - previousPointer.y,
      }));
      lastGestureCenterRef.current = currentPointer;
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const pointerStart = pointerStartsRef.current.get(event.pointerId);
    const wasSinglePointer = pointersRef.current.size === 1;
    pointersRef.current.delete(event.pointerId);
    pointerStartsRef.current.delete(event.pointerId);

    const remainingPointers = Array.from(pointersRef.current.values()) as PointerPosition[];
    lastGestureCenterRef.current = remainingPointers[0] || null;
    lastPinchDistanceRef.current = null;

    if (event.type === "pointerup" && event.pointerType === "touch" && wasSinglePointer && pointerStart) {
      const movement = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
      const now = Date.now();
      const previousTap = lastTapRef.current;
      if (
        movement < 12 &&
        previousTap &&
        now - previousTap.time < 300 &&
        Math.hypot(event.clientX - previousTap.position.x, event.clientY - previousTap.position.y) < 32
      ) {
        setIsAnimating(true);
        zoomAt(event.clientX, event.clientY, transform.scale > 1 ? 1 : 2.5);
        lastTouchDoubleTapAtRef.current = now;
        lastTapRef.current = null;
      } else if (movement < 12) {
        lastTapRef.current = { time: now, position: { x: event.clientX, y: event.clientY } };
      }
    }

    setTransform((current) => constrainTransform(current));
  };

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsAnimating(false);
    zoomAt(event.clientX, event.clientY, transform.scale - event.deltaY * 0.002);
  };

  const handleDoubleClick = (event: React.MouseEvent<HTMLImageElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (Date.now() - lastTouchDoubleTapAtRef.current < 500) return;
    setIsAnimating(true);
    zoomAt(event.clientX, event.clientY, transform.scale > 1 ? 1 : 2.5);
  };

  const changeZoom = (amount: number) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    setIsAnimating(true);
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, transform.scale + amount);
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black/95 select-none"
      style={{ touchAction: "none" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onWheel={handleWheel}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      {!isLoaded && !loadFailed && (
        <Loader2 className="absolute h-8 w-8 animate-spin text-white/70" aria-label="Loading image" />
      )}

      {loadFailed ? (
        <div className="px-6 text-center text-sm text-white/70">{t('图片加载失败')}</div>
      ) : (
        <NgaImage
          ref={imageRef}
          src={src}
          alt={alt}
          draggable={false}
          className={`max-h-full max-w-full object-contain ${isLoaded ? "opacity-100" : "opacity-0"} ${isAnimating ? "transition-transform duration-200 ease-out" : ""}`}
          style={{ transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})` }}
          referrerPolicy="no-referrer"
          onLoad={() => setIsLoaded(true)}
          onError={() => setLoadFailed(true)}
          onDoubleClick={handleDoubleClick}
        />
      )}

      <button
        type="button"
        aria-label="Close image preview"
        title={t('关闭')}
        className="absolute right-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white shadow-lg backdrop-blur-sm transition-colors hover:bg-black/80"
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          requestClose();
        }}
      >
        <X className="h-6 w-6" />
      </button>

      <div
        className="absolute left-1/2 flex h-12 -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-1.5 text-white shadow-lg backdrop-blur-sm"
        style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 1.25rem)" }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Zoom out"
          title={t('缩小')}
          disabled={transform.scale <= MIN_SCALE}
          className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/10 disabled:opacity-35"
          onClick={() => changeZoom(-ZOOM_STEP)}
        >
          <ZoomOut className="h-5 w-5" />
        </button>
        <span className="w-12 text-center text-xs tabular-nums" aria-live="polite">
          {Math.round(transform.scale * 100)}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          title={t('放大')}
          disabled={transform.scale >= MAX_SCALE}
          className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/10 disabled:opacity-35"
          onClick={() => changeZoom(ZOOM_STEP)}
        >
          <ZoomIn className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Reset zoom"
          title={t('还原')}
          disabled={transform.scale === MIN_SCALE && transform.x === 0 && transform.y === 0}
          className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/10 disabled:opacity-35"
          onClick={resetView}
        >
          <RotateCcw className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
