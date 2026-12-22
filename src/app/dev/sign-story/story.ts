import type { StoryData } from "@/app/(stories)/story/[story_id]/getStory";
import type { StoryElement } from "@/components/editor/story/syntax_parser_types";
const cover =
  "https://stories-cdn.duolingo.com/image/783305780a6dad8e0e4eb34109d948e6a5fc2c35.svg";
// Optional word offsets subdivide a subtitle into smaller replay targets.
// Times are draft estimates, not a verified sign-by-sign transcription.
type Cue = [
  start: number,
  text: string,
  splits?: [wordOffset: number, time: number][],
];
type Target = { start: number; end: number; text: string };
export type Clip = {
  speaker: string;
  start: number;
  end: number;
  line: string;
  cues: Cue[];
  phrases: Target[];
  glosses: Target[];
};

// Cue times are absolute seconds in the recording. Keep the transcript and
// the subtitle text together so the two views always use the same wording.
// Illustrative labels only. The sign order and intervals are independent
// of the English subtitle splits and need review by the signer.
function clip(
  speaker: string,
  end: number,
  signs: [start: number, label: string][],
  first: Cue,
  ...rest: Cue[]
): Clip {
  const cues = [first, ...rest];
  return {
    speaker,
    start: first[0],
    end,
    cues,
    glosses: signs.map(([start, text], i) => ({
      start,
      text,
      end: signs[i + 1]?.[0] ?? end,
    })),
    phrases: cues.flatMap(([start, text, splits = []], i) => {
      const words = text.split(" ");
      const boundaries: [number, number][] = [
        [0, start],
        ...splits,
        [words.length, cues[i + 1]?.[0] ?? end],
      ];
      return boundaries.slice(1).map(([to, stop], j) => ({
        start: boundaries[j][1],
        end: stop,
        text: words.slice(boundaries[j][0], to).join(" "),
      }));
    }),
    line: cues.map(([, text]) => text).join(" "),
  };
}

type Question = { prompt: string; answers: string[]; correct: number };
// Sample script from database/stories/es-en-o/1_1_es-en-buenos-dias.txt.
// These are draft scene boundaries and roles, pending review by the signer.
export const steps: (Clip | Question)[] = [
  clip(
    "Vikram",
    4.7,
    [
      [0, "GOOD-MORNING"],
      [2.3, "PRITI"],
    ],
    [0, "Good morning,"],
    [2.3, "Priti!"],
  ),
  clip(
    "Priti",
    13,
    [
      [4.7, "GOOD-MORNING"],
      [7.1, "DARLING"],
      [8.9, "MY"],
      [10.1, "KEY"],
      [11.7, "WHERE"],
    ],
    [4.7, "Good morning, darling.", [[2, 7.1]]],
    [
      8.9,
      "Where are my keys?",
      [
        [2, 10.1],
        [3, 10.8],
      ],
    ],
  ),
  {
    prompt: "Priti can’t find her keys.",
    answers: ["Yes, that’s right.", "No, that’s wrong."],
    correct: 0,
  },
  clip(
    "Vikram",
    19.6,
    [
      [13, "YOUR"],
      [15.1, "KEY"],
    ],
    [13, "Your keys?", [[1, 15.1]]],
  ),
  clip(
    "Priti",
    29,
    [
      [19.6, "I"],
      [20.5, "WORK"],
      [22, "GO"],
      [23.7, "CAR"],
      [25, "KEY"],
      [26.5, "NEED"],
    ],
    [
      19.6,
      "I need my car keys",
      [
        [2, 21.2],
        [4, 22.4],
      ],
    ],
    [24.1, "to get to work."],
  ),
  clip(
    "Vikram",
    38.7,
    [
      [29, "PRITI"],
      [31, "YOUR"],
      [32, "KEY"],
      [33.6, "TABLE"],
      [36, "HERE"],
    ],
    [29, "Priti!"],
    [
      31,
      "Your keys are here",
      [
        [1, 32],
        [2, 33.6],
      ],
    ],
    [35, "on the table."],
  ),
  clip(
    "Priti",
    44,
    [
      [38.7, "SORRY"],
      [40, "DARLING"],
      [41, "I"],
      [42, "TIRED"],
    ],
    [38.7, "Sorry, darling.", [[1, 40]]],
    [41, "I’m so tired!"],
  ),
  clip(
    "Vikram",
    47.6,
    [
      [44, "COFFEE"],
      [45.6, "YOU"],
      [46.2, "WANT"],
    ],
    [44, "Do you want"],
    [45.6, "some coffee?", [[1, 46.2]]],
  ),
  clip(
    "Priti",
    54,
    [
      [47.6, "YES"],
      [48.6, "THANK-YOU"],
      [50, "SUGAR"],
      [51.9, "WHERE"],
    ],
    [47.6, "Yes, thanks."],
    [50, "Where’s the sugar?", [[2, 51.9]]],
  ),
  clip(
    "Priti",
    65.5,
    [
      [54, "OH"],
      [55.5, "HERE"],
      [57.7, "YUCK"],
      [59.5, "SUGAR"],
      [61, "NOT"],
      [62.7, "SALT"],
    ],
    [54, "Oh, here it is."],
    [57.7, "Yuck!"],
    [59.5, "This isn’t sugar.", [[2, 61]]],
    [62.7, "It’s salt!", [[1, 63.7]]],
  ),
  clip(
    "Vikram",
    71.3,
    [
      [65.5, "PRITI"],
      [67.2, "YOU"],
      [68.3, "REALLY"],
      [69.2, "TIRED"],
    ],
    [65.5, "Priti,"],
    [67.2, "you really are tired!", [[3, 69.2]]],
  ),
  {
    prompt: "Priti was so tired that…",
    answers: [
      "…she fell asleep in the kitchen.",
      "…she put salt in her coffee.",
      "…she put her keys in her coffee.",
    ],
    correct: 1,
  },
];

const content = (text: string) => ({ text, hints: [], hintMap: [] });
const elements: StoryElement[] = [
  {
    type: "HEADER",
    illustrationUrl: cover,
    title: "Good Morning",
    learningLanguageTitleContent: content("Good Morning"),
    trackingProperties: { line_index: 0 },
    lang: "en",
    editor: {},
  },
  ...steps.map((step, i): StoryElement => {
    const line_index = i + 1;
    const shared = { editor: { block_start_no: line_index }, lang: "en" };
    if ("prompt" in step)
      return {
        ...shared,
        type: "MULTIPLE_CHOICE",
        question: content(step.prompt),
        answers: step.answers,
        correctAnswerIndex: step.correct,
        trackingProperties: { line_index, challenge_type: "multiple-choice" },
      };
    const priti = step.speaker === "Priti";
    return {
      ...shared,
      type: "LINE",
      trackingProperties: { line_index },
      line: {
        type: "CHARACTER",
        characterName: step.speaker,
        characterId: priti ? 560 : 593,
        avatarUrl: priti
          ? "https://stories-cdn.duolingo.com/image/2b2b64afe0c2af19eed8ac69c36cb8803d0a090e.svg"
          : "https://stories-cdn.duolingo.com/image/7074d00522c0be6307e3e405f503699a99d2121e.svg",
        content: content(step.line),
      },
    };
  }),
];
export const story = {
  elements,
  id: 0,
  set_id: 1,
  course_id: 0,
  from_language: "en",
  from_language_id: 1,
  from_language_long: "English",
  from_language_rtl: false,
  from_language_name: "Good Morning",
  learning_language: "sign",
  learning_language_long: "Sign Language",
  learning_language_rtl: false,
  course_short: "sign-en",
  public: false,
  course_tags: [],
  image: "783305780a6dad8e0e4eb34109d948e6a5fc2c35",
  illustrations: {
    active: cover,
    gilded:
      "https://stories-cdn.duolingo.com/image/344e43fc1b8fe4c6370f1095bd773e4478334436.svg",
    locked:
      "https://stories-cdn.duolingo.com/image/1b8b6e50c91ec2cec781fae14746e9f6014342f0.svg",
  },
} satisfies StoryData;
