import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import StoryLineHints from "./StoryLineHints";

test("inline hint segments keep multi-word phrases together", () => {
  const html = renderToStaticMarkup(
    React.createElement(StoryLineHints, {
      content: {
        text: "Ancha k acham",
        hintMap: [{ hintIndex: 0, rangeFrom: 0, rangeTo: 12 }],
        hints: ["bonita es"],
      },
      showTranslationsInline: true,
    }),
  );

  assert.match(
    html,
    /my-0\.5 inline-flex grow flex-col whitespace-nowrap/,
    "the complete hint segment should not wrap internally",
  );
  assert.match(
    html,
    /<span class="whitespace-nowrap"><span class="select-text">Ancha<\/span><span class="select-text"> <\/span><span class="select-text">k<\/span><span class="select-text"> <\/span><span class="select-text">acham<\/span><\/span>/,
    "the source phrase should be one flex row",
  );
});

test("hides the challenge gap from screen readers until it's revealed", () => {
  const text = "Ik heb een examen op de universiteit.";
  const gap = { start: 7, end: 17 }; // "een examen"
  const render = (unhide?: number) =>
    renderToStaticMarkup(
      React.createElement(StoryLineHints, {
        content: {
          text,
          hintMap: [{ hintIndex: 0, rangeFrom: 11, rangeTo: 16 }],
          hints: ["exam"],
        },
        hideRangesForChallenge: [gap],
        unhide,
      }),
    );
  // What a screen reader gets: drop aria-hidden subtrees, keep the rest.
  const spoken = (html: string) =>
    html
      .replace(/<span[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, "")
      .replace(/<[^>]+>/g, "");

  const hidden = render();
  assert.equal((hidden.match(/class="sr-only">…</g) ?? []).length, 1);
  assert.doesNotMatch(spoken(hidden), /een|examen/);
  assert.match(spoken(hidden), /Ik heb …/);

  const revealed = render(-1);
  assert.doesNotMatch(revealed, /sr-only/);
  assert.match(spoken(revealed), /een/);
  assert.match(spoken(revealed), /examen/);
});
