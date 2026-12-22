"use client";

import {
  createContext,
  useContext,
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useEffect,
  useRef,
  useState,
} from "react";
import { Captions, Play, Pause, RotateCcw } from "lucide-react";
import StoryTitlePage from "@/components/StoryTitlePage";
import StoryProgress, { type StorySettings } from "@/components/StoryProgress";
import { story, steps, type Clip } from "./story";
import InteractiveLine from "./interactive/line";
import Button from "@/components/ui/button";

function Player({
  clip,
  src,
  pinned = false,
  replayRef,
  show,
  onEnglish,
}: {
  clip: Clip;
  src: string;
  pinned?: boolean;
  replayRef?: Ref<() => void>;
  show: boolean;
  onEnglish: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [cueIndex, setCueIndex] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;

    let frame = 0;
    let lastIndex = -1;
    function syncCaption() {
      if (!v || !pinned) return;
      const index = Math.max(
        0,
        clip.cues.findLastIndex(([time]) => time <= v.currentTime),
      );
      if (index !== lastIndex) {
        lastIndex = index;
        setCueIndex(index);
      }
    }
    function check() {
      if (!v || v.paused) return;
      syncCaption();
      if (v.currentTime >= clip.end) v.pause();
      else frame = requestAnimationFrame(check);
    }
    function start() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(check);
    }
    v.addEventListener("play", start);
    v.addEventListener("seeked", syncCaption);
    v.currentTime = clip.start;
    syncCaption();
    void v.play().catch(() => setPlaying(false));
    return () => {
      v.removeEventListener("play", start);
      v.removeEventListener("seeked", syncCaption);
      cancelAnimationFrame(frame);
      v.pause();
    };
  }, [clip, pinned]);
  useImperativeHandle(replayRef, () => () => toggle(true));
  function toggle(restart = false) {
    const v = ref.current;
    if (!v) return;
    if (!restart && !v.paused) {
      v.pause();
      return;
    }
    if (restart || v.currentTime >= clip.end - 0.04) v.currentTime = clip.start;
    void v.play().catch(() => setPlaying(false));
  }
  return (
    <div className="mx-auto w-fit max-w-full">
      <button
        type="button"
        className="mx-auto block max-w-full cursor-pointer"
        aria-label={playing ? "Pause" : "Play"}
        onClick={() => toggle()}
      >
        <video
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          ref={ref}
          src={src}
          aria-label={clip.speaker}
          playsInline
          muted
          onLoadedMetadata={(e) => {
            e.currentTarget.playbackRate = slow ? 0.65 : 1;
          }}
          className={
            pinned
              ? "aspect-[10/11] w-[min(390px,calc(82svh-302px))] max-w-full rounded-2xl object-cover object-bottom max-[760px]:w-[min(80vw,30svh)]"
              : "aspect-[10/11] w-[min(300px,36svh)] max-w-full rounded-lg object-cover object-bottom"
          }
        />
      </button>
      {pinned && (
        <div className="flex h-12 items-center justify-center text-center text-[20px] leading-tight font-bold max-[760px]:text-[18px]">
          {captions && (
            <span data-subtitle="" lang="en" title="Draft English subtitle">
              {(clip.cues[cueIndex] ?? clip.cues[0])[1]}
            </span>
          )}
        </div>
      )}
      <div className="mt-2 flex items-center gap-3 text-[var(--link-blue)]">
        <button
          type="button"
          aria-label={playing ? "Pause clip" : "Play clip"}
          onClick={() => toggle()}
        >
          {playing ? (
            <Pause size={21} fill="currentColor" />
          ) : (
            <Play size={21} fill="currentColor" />
          )}
        </button>
        <button type="button" aria-label="Replay" onClick={() => toggle(true)}>
          <RotateCcw size={20} />
        </button>
        <button
          type="button"
          className="text-base font-bold"
          aria-label="Slow playback"
          aria-pressed={slow}
          onClick={() => {
            if (ref.current) ref.current.playbackRate = slow ? 1 : 0.65;
            setSlow(!slow);
            toggle(true);
          }}
        >
          {slow ? "0.65×" : "1×"}
        </button>
        {pinned && (
          <button
            type="button"
            aria-label="Subtitles"
            title="Toggle timed subtitles"
            aria-pressed={captions}
            className="rounded-md p-1 aria-pressed:bg-[var(--link-blue)] aria-pressed:text-white"
            onClick={() => setCaptions(!captions)}
          >
            <Captions size={22} />
          </button>
        )}
        <button
          type="button"
          className="ml-auto text-[15px] font-bold"
          onClick={onEnglish}
        >
          {pinned
            ? show
              ? "Hide lines"
              : "Show lines"
            : show
              ? "Hide"
              : "English"}
        </button>
      </div>
    </div>
  );
}

type Playback = {
  selected?: Clip;
  interactive: boolean | "glosses";
  request?: { clip: Clip; index: number; phrase?: number };
  play: (clip: Clip, phrase?: number) => void;
  src: string;
  english: boolean;
  pinned: boolean;
};
const PlaybackContext = createContext<Playback | null>(null);

function SignedLine({ clip, children }: { clip: Clip; children: ReactNode }) {
  const playback = useContext(PlaybackContext);
  const [show, setShow] = useState(false);
  if (!playback) return children;
  const { selected, pinned, play, src, english } = playback;
  if (playback.interactive)
    return (
      <InteractiveLine
        glosses={playback.interactive === "glosses"}
        clip={clip}
        src={src}
        expanded={selected === clip}
        request={selected === clip ? playback.request : undefined}
        onReplay={(phrase) => play(clip, phrase)}
      />
    );
  if (!pinned && selected === clip)
    return (
      <>
        <Player
          clip={clip}
          src={src}
          show={show}
          onEnglish={() => setShow(!show)}
        />
        {show && children}
      </>
    );
  return (
    <button
      type="button"
      aria-pressed={selected === clip}
      className="flex items-center gap-2 text-left"
      onClick={() => play(clip)}
    >
      <Play
        className="shrink-0 text-[var(--link-blue)]"
        size={20}
        fill="currentColor"
      />
      <span className="min-w-0">
        {(pinned ? english : show) ? children : clip.speaker}
      </span>
    </button>
  );
}

const settings: StorySettings = {
  hide_questions: false,
  show_all: false,
  show_names: false,
  rtl: false,
  highlight_name: [],
  hideNonHighlighted: false,
  setHighlightName: () => {},
  setHideNonHighlighted: () => {},
  show_hints: true,
  setShowHints: () => {},
  show_audio: false,
  setShowAudio: () => {},
  id: story.id,
  show_title_page: false,
  renderCharacterContent(element, text) {
    const item = steps[element.trackingProperties.line_index - 1];
    return item && "speaker" in item ? (
      <SignedLine clip={item}>{text}</SignedLine>
    ) : (
      text
    );
  },
};

function VideoLayout({
  children,
  src,
  pinned,
  interactive,
  index,
  right,
}: {
  children: ReactNode;
  src: string;
  pinned: boolean;
  interactive: boolean | "glosses";
  index: number;
  right: boolean;
}) {
  const [english, setEnglish] = useState(true);
  const replayRef = useRef<() => void>(null);
  const [replay, setReplay] = useState<Playback["request"]>();
  const current = steps[index - 1];
  const active = current && "speaker" in current ? current : undefined;
  const selected =
    replay?.index === index
      ? replay.clip
      : (active ??
        (pinned
          ? steps
              .slice(0, index)
              .findLast((item): item is Clip => "speaker" in item)
          : undefined));
  function play(clip: Clip, phrase?: number) {
    if (clip === selected && pinned) replayRef.current?.();
    else setReplay({ clip, index, phrase });
  }
  return (
    <PlaybackContext.Provider
      value={{
        src,
        english,
        pinned,
        selected,
        play,
        interactive,
        request: replay?.index === index ? replay : undefined,
      }}
    >
      {pinned && selected ? (
        <div
          className={`fixed inset-x-0 top-[106px] bottom-[148px] mx-auto grid max-w-[990px] grid-cols-[45%_1fr] gap-10 px-8 max-[800px]:bottom-[100px] max-[760px]:grid-cols-1 max-[760px]:grid-rows-[auto_minmax(0,1fr)] max-[760px]:gap-2 max-[760px]:px-4 max-[500px]:top-[60px] ${right ? "max-[500px]:bottom-[156px]" : ""}`}
        >
          <aside className="self-center">
            <Player
              pinned
              clip={selected}
              src={src}
              show={english}
              onEnglish={() => setEnglish(!english)}
              replayRef={replayRef}
            />
          </aside>
          <div
            data-story-scroll=""
            className="min-h-0 overflow-y-auto max-[760px]:border-t-2 max-[760px]:border-[var(--header-border)] [&_span:has(>button[aria-pressed=true])]:[--color_base_border:var(--link-blue)]"
          >
            {children}
          </div>
        </div>
      ) : (
        children
      )}
    </PlaybackContext.Provider>
  );
}

export default function SignStory({
  pinned = false,
  interactive = false,
}: {
  pinned?: boolean;
  interactive?: boolean | "glosses";
}) {
  const [src, setSrc] = useState("");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function loadVideo() {
      try {
        // Standalone exports include the recording so they can run offline.
        const embedded =
          document.getElementById("sign-story-video")?.textContent;
        const url = embedded || "/dev/sign-story/video";
        const response = await fetch(url, { signal: controller.signal });
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("video/mp4")
        )
          return;
        const video = await response.blob();
        if (controller.signal.aborted) return;
        setSrc(URL.createObjectURL(video));
        setRunning(true);
      } catch {
        // A missing fixture or blocked fetch leaves the manual picker available.
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadVideo();
    return () => controller.abort();
  }, []);
  useEffect(
    () => () => {
      if (src.startsWith("blob:")) URL.revokeObjectURL(src);
    },
    [src],
  );
  function exit() {
    if (!document.getElementById("sign-story-video")) {
      window.location.assign("/dev/sign-story/compare");
      return;
    }
    setRunning(false);
    window.scrollTo(0, 0);
  }
  if (!running && src)
    return <StoryTitlePage story={story} next={() => setRunning(true)} />;
  if (!running)
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-5 overflow-auto p-4 text-center">
        <img src={story.illustrations.active} width={180} alt="" />
        <h1 className="text-[25px] font-bold">Good Morning</h1>
        <Button
          disabled={loading}
          variant="primary"
          onClick={() => file.current?.click()}
        >
          {loading ? "Loading video…" : "Choose video"}
        </Button>
        <input
          type="file"
          hidden
          ref={file}
          accept="video/mp4"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setSrc(URL.createObjectURL(f));
          }}
        />
        <p className="max-w-[340px] text-base text-[var(--text-color-dim)]">
          Prototype · English dialogue and subtitle timings are unverified.
        </p>
      </div>
    );
  return (
    <div className="[&_[data-story-future=true]]:hidden">
      <StoryProgress
        key={attempt}
        story={story}
        settings={settings}
        initialFocusLine={1}
        preview
        onExit={exit}
        onBackToOverview={exit}
        onEnd={() => {
          window.scrollTo(0, 0);
          setAttempt((n) => n + 1);
        }}
        finishedLabel="Read again"
        showFinishedPrimaryAction
        renderContent={(children, index, status) => (
          <VideoLayout
            src={src}
            interactive={interactive}
            index={index}
            pinned={pinned}
            right={status === "right"}
          >
            {children}
          </VideoLayout>
        )}
      />
    </div>
  );
}
