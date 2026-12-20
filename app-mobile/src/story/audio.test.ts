import { expect, test, vi } from "vitest";
import { pauseAudioForOverlay, playAudio } from "./audio";

const pause = vi.fn();
vi.mock("expo-audio", () => ({
  createAudioPlayer: () => ({
    addListener: () => ({ remove() {} }),
    play() {},
    pause,
    release() {},
  }),
}));

test.each([
  { listening: false, expectedRange: 99999 },
  { listening: true, expectedRange: 5 },
])(
  "opening a hint during playback (listening=$listening)",
  ({ listening, expectedRange }) => {
    pause.mockClear();
    const onRange = vi.fn();
    playAudio(
      { url: "line.mp3", keypoints: [{ rangeEnd: 5, audioStart: 0 }] },
      { onRange },
    );
    expect(onRange).toHaveBeenLastCalledWith(5);

    pauseAudioForOverlay(listening);

    expect(pause).toHaveBeenCalledOnce();
    expect(onRange).toHaveBeenLastCalledWith(expectedRange);
  },
);
