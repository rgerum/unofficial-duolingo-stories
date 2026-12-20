import { afterEach, describe, expect, test, vi } from "vitest";
type Status = { currentTime: number; didJustFinish: boolean };
const players: any[] = [];
vi.mock("expo-audio", () => ({
  setAudioModeAsync: vi.fn(),
  createAudioPlayer: vi.fn(() => {
    const player: any = {
      listener: null,
      currentTime: 0,
      play: vi.fn(),
      pause: vi.fn(),
      release: vi.fn(),
      setPlaybackRate: vi.fn(),
      addListener: (_e: string, l: (s: Status) => void) => {
        player.listener = l;
        return { remove: vi.fn() };
      },
    };
    players.push(player);
    return player;
  }),
}));
import {
  overlayPauseCount,
  pauseAudioForOverlay,
  playAudio,
  stopAudio,
} from "./audio";
const audio = {
  url: "https://example.test/line.mp3",
  keypoints: [
    { rangeEnd: 5, audioStart: 0 },
    { rangeEnd: 11, audioStart: 500 },
  ],
};
function startMidLine() {
  const onRange = vi.fn();
  playAudio(audio, { onRange });
  const player = players.at(-1);
  player.currentTime = 0.6;
  player.listener({ currentTime: 0.6, didJustFinish: false });
  expect(onRange).toHaveBeenLastCalledWith(11);
  return { onRange, player };
}
afterEach(() => {
  stopAudio(false);
  players.length = 0;
});
describe("pauseAudioForOverlay", () => {
  test("clears the word dimming outside listening mode", () => {
    const { onRange, player } = startMidLine();
    pauseAudioForOverlay(false);
    expect(player.pause).toHaveBeenCalled();
    expect(onRange).toHaveBeenLastCalledWith(99999);
  });
  test("counts each overlay pause so a pending autoplay can see it", () => {
    const before = overlayPauseCount();
    pauseAudioForOverlay(true);
    expect(overlayPauseCount()).toBe(before + 1);
  });
  test("keeps the paused position visible in listening mode", () => {
    const { onRange, player } = startMidLine();
    pauseAudioForOverlay(true);
    expect(player.pause).toHaveBeenCalled();
    expect(onRange).toHaveBeenLastCalledWith(11);
  });
});
