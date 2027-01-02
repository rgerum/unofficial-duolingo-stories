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

test("Thai blanks stop at the exact answer boundaries without spaces", () => {
  const prefix = "บางทีอาจจะอยู่";
  const answer = "ในกระเป๋าเสื้อโค้ต";
  const suffix = "ตัวเก่าของผม";
  const html = renderToStaticMarkup(
    React.createElement(StoryLineHints, {
      content: { text: prefix + answer + suffix, hintMap: [] },
      hideRangesForChallenge: [
        { start: prefix.length, end: prefix.length + answer.length },
      ],
    }),
  );
  assert.match(html, /aria-hidden="true">ในกระเป๋าเสื้อโค้ต<\/span>/);
  assert.match(html, />บางทีอาจจะอยู่<\/span>/);
  assert.match(html, />ตัวเก่าของผม<\/span>/);
});

test("Japanese hints and progressive reveals share dots, with only the remaining answer masked", () => {
  const render = (unhide: number) =>
    renderToStaticMarkup(
      React.createElement(StoryLineHints, {
        content: {
          text: "古いコートの中",
          hintMap: [
            { rangeFrom: 0, rangeTo: 1, hintIndex: 0 },
            { rangeFrom: 2, rangeTo: 6, hintIndex: 1 },
          ],
          hints: ["old", "inside the coat"],
        },
        hideRangesForChallenge: [{ start: 2, end: 7 }],
        unhide,
      }),
    );
  const partial = render(5);
  assert.equal(partial.match(/story-hint-tooltip/g)?.length, 1);
  assert.match(partial, /data-revealed="true">コート<\/span>/);
  assert.match(partial, /aria-hidden="true">の中<\/span>/);
  const full = render(-1);
  for (const text of ["古い", "コートの中"])
    assert.match(
      full,
      new RegExp('class="story-hint-inset"><span[^>]*>' + text + "<"),
    );
  assert.doesNotMatch(full, /aria-hidden="true">の中/);
});

test("each translation gets one inset underline, including multiword hints", () => {
  const html = renderToStaticMarkup(
    React.createElement(StoryLineHints, {
      content: {
        text: "New York City",
        hintMap: [
          { rangeFrom: 0, rangeTo: 7, hintIndex: 0 },
          { rangeFrom: 9, rangeTo: 12, hintIndex: 1 },
        ],
        hints: ["Nueva York", "ciudad"],
      },
      hideRangesForChallenge: [{ start: 0, end: 8 }],
      unhide: -1,
    }),
  );
  assert.equal(html.match(/story-hint-underline/g)?.length, 2);
  // The outer and inner margins must cancel out around the dot layer.
  assert.equal(
    html.match(
      /class="story-hint-inset-area"><span class="story-hint-underline"><span class="story-hint-inset">/g,
    )?.length,
    2,
  );
  assert.match(
    html,
    /class="story-hint-inset"><span[^>]*>New<\/span><span[^>]*> <\/span><span[^>]*>York<\/span><\/span>/,
  );
});

test("a revealed space and punctuation between separate hints receive no dots", () => {
  const html = renderToStaticMarkup(
    React.createElement(StoryLineHints, {
      content: {
        text: "een examen.",
        hintMap: [
          { rangeFrom: 0, rangeTo: 2, hintIndex: 0 },
          { rangeFrom: 4, rangeTo: 9, hintIndex: 1 },
        ],
        hints: ["an", "exam"],
      },
      hideRangesForChallenge: [{ start: 0, end: 11 }],
      unhide: -1,
    }),
  );
  assert.equal(html.match(/story-hint-underline/g)?.length, 2);
  assert.doesNotMatch(html, /story-challenge-blank/);
});

test("the editor preview never layers hint dots over a solid answer blank", () => {
  const html = renderToStaticMarkup(
    React.createElement(StoryLineHints, {
      content: {
        text: "古い",
        hintMap: [{ rangeFrom: 0, rangeTo: 1, hintIndex: 0 }],
        hints: ["old"],
      },
      hideRangesForChallenge: [{ start: 0, end: 2 }],
      unhide: 0,
      editorState: {} as React.ComponentProps<
        typeof StoryLineHints
      >["editorState"],
    }),
  );
  assert.match(html, /story-challenge-blank/);
  assert.doesNotMatch(html, /story-hint-underline/);
});

test("single-letter hints keep their dot area with or without combining marks", () => {
  for (const text of ["ا", "اَ", "اِ", "اُ", "𠀀"]) {
    const html = renderToStaticMarkup(
      React.createElement(StoryLineHints, {
        content: {
          text,
          hintMap: [{ rangeFrom: 0, rangeTo: text.length - 1, hintIndex: 0 }],
          hints: ["letter"],
        },
      }),
    );
    assert.match(html, /story-hint-underline/);
    assert.doesNotMatch(html, /story-hint-inset/);
  }
});
