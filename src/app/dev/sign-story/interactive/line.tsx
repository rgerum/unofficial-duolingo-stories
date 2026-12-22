import { Languages, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Clip } from "../story";

export default function InteractiveLine({
  clip,
  glosses,
  src,
  expanded,
  request,
  onReplay,
}: {
  clip: Clip;
  glosses: boolean;
  src: string;
  expanded: boolean;
  request?: { phrase?: number };
  onReplay: (phrase?: number) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [translated, setTranslated] = useState(false);
  const targets = glosses ? clip.glosses : clip.phrases;
  const translationLabel = translated
    ? "Hide English translation"
    : "Show English translation";
  const translation = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (translated && expanded)
      translation.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
  }, [translated, expanded]);
  const phrase = request?.phrase;
  const range = phrase === undefined ? clip : targets[phrase];

  useEffect(() => {
    const video = ref.current;
    if (!video || !expanded) return;
    // A new request may repeat the exact same phrase.
    if (request) video.scrollIntoView({ block: "center", behavior: "smooth" });
    let frame = 0;
    let last = -1;
    const check = () => {
      if (video.currentTime >= range.end) {
        video.pause();
        return;
      }
      const current =
        phrase ?? targets.findLastIndex((p) => p.start <= video.currentTime);
      if (current !== last) {
        last = current;
        setHighlight(current);
      }
      if (!video.paused) frame = requestAnimationFrame(check);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      check();
    };
    video.addEventListener("play", start);
    video.addEventListener("seeked", start);
    video.currentTime = range.start;
    setHighlight(phrase ?? 0);
    void video.play().catch(() => setPlaying(false));
    return () => {
      cancelAnimationFrame(frame);
      video.removeEventListener("play", start);
      video.removeEventListener("seeked", start);
      video.pause();
    };
  }, [targets, expanded, request, phrase, range]);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (!v.paused) {
      v.pause();
      return;
    }
    if (v.currentTime >= range.end - 0.03) v.currentTime = range.start;
    void v.play().catch(() => setPlaying(false));
  }
  return (
    <>
      {expanded && (
        <button
          type="button"
          className="mx-auto mb-2 block max-w-full cursor-pointer"
          onClick={toggle}
          aria-label={playing ? "Pause video" : "Play video"}
        >
          <video
            ref={ref}
            src={src}
            playsInline
            muted
            aria-label={clip.speaker}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = slow ? 0.65 : 1;
            }}
            className="aspect-[10/11] w-[min(300px,36svh)] max-w-full rounded-lg object-cover object-bottom"
          />
        </button>
      )}
      <span className="flex items-start gap-2">
        <button
          type="button"
          aria-label={`Replay full line by ${clip.speaker}`}
          className="flex h-8 w-6 shrink-0 cursor-pointer items-center text-[var(--link-blue)]"
          onClick={() => onReplay()}
        >
          <Play size={20} fill="currentColor" />
        </button>
        <span className="min-w-0 flex-1 leading-8">
          {expanded && (
            <span className="float-right ml-1 inline-flex items-center gap-1">
              <button
                type="button"
                className="min-h-8 min-w-6 cursor-pointer text-sm font-bold text-[var(--link-blue)]"
                aria-label="Slow playback"
                aria-pressed={slow}
                onClick={() => {
                  const v = ref.current;
                  if (v) {
                    v.playbackRate = slow ? 1 : 0.65;
                    if (v.paused) toggle();
                  }
                  setSlow(!slow);
                }}
              >
                {slow ? "0.65×" : "1×"}
              </button>
              {glosses && (
                <button
                  type="button"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl text-[var(--link-blue)] hover:bg-[color-mix(in_srgb,var(--link-blue)_10%,transparent)] aria-expanded:bg-[color-mix(in_srgb,var(--link-blue)_16%,transparent)]"
                  aria-label={translationLabel}
                  title={translationLabel}
                  aria-expanded={translated}
                  onClick={() => setTranslated(!translated)}
                >
                  <Languages size={21} aria-hidden="true" />
                </button>
              )}
            </span>
          )}
          {targets.map(({ start, text }, i) => (
            <span key={start}>
              {i > 0 ? " " : null}
              <button
                type="button"
                aria-current={
                  expanded && playing && highlight === i ? "true" : undefined
                }
                onClick={() => onReplay(i)}
                className="max-w-full cursor-pointer rounded-md text-left underline decoration-dotted decoration-[var(--underline-dashed)] underline-offset-4 hover:decoration-solid aria-current:bg-[color-mix(in_srgb,var(--link-blue)_12%,transparent)] aria-current:text-[var(--link-blue)] aria-current:no-underline"
              >
                {text}
              </button>
            </span>
          ))}
        </span>
      </span>
      {glosses && expanded && translated && (
        <span
          ref={translation}
          className="mt-1 block scroll-mb-44 max-[800px]:scroll-mb-28 border-t border-[var(--header-border)] pt-2 text-base"
        >
          {clip.line}
        </span>
      )}
    </>
  );
}
