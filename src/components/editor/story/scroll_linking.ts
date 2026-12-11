import React from "react";
import { EditorView } from "codemirror";

function update_lines(
  editor: HTMLElement,
  preview: HTMLElement,
  svg_parent: SVGElement | null,
) {
  const line_element = editor.querySelector(".cm-line");
  if (!editor || !svg_parent || !line_element) return;
  const line_height = line_element.getBoundingClientRect().height;

  const editorRect = editor.getBoundingClientRect();
  const svgRect = svg_parent.getBoundingClientRect();
  const width1 = editor.clientWidth;
  if (!Number.isFinite(width1) || width1 <= 0) return;
  const width1b = width1 + 20;
  const width2 = width1 + 40;
  const width3 = svgRect.width;
  const height = svgRect.height;
  const editorScrollTop = editor.scrollTop;
  const editorTop = editorRect.top;
  const svgTop = svgRect.top;

  let svg_element = 0;
  let path = "M0,0 ";
  for (const element of preview.querySelectorAll<
    HTMLElement & { dataset: { lineno: string } }
  >("div[data-lineno]")) {
    const new_lineno = parseInt(element.dataset.lineno, 10);
    const new_top = element.getBoundingClientRect().top - svgTop - 10;
    const new_linetop =
      -10 +
      (4 + new_lineno) * line_height -
      editorScrollTop -
      svgTop -
      editorTop;

    if (svg_element % 2 === 0)
      path += `L0,${new_linetop} L ${width1},${new_linetop} C${width1b},${new_linetop} ${width1b},${new_top} ${width2},${new_top} L${width3},${new_top}`;
    else
      path += `L${width3},${new_top} L ${width2},${new_top} C${width1b},${new_top} ${width1b},${new_linetop} ${width1},${new_linetop} L0,${new_linetop}`;
    svg_element += 1;
  }
  if (svg_element % 2 === 1) path += `L${width3},${height} L ${0},${height}`;

  svg_parent.children[0]?.setAttribute("d", path);
}

function createScrollLookUp(
  editor: HTMLElement,
  preview: HTMLElement | undefined,
) {
  const line_element = editor.querySelector(".cm-line");
  const line_map: [number, number, number][] = [[0, 0, 0]];
  if (!preview || !line_element) return line_map;

  const line_height = line_element.getBoundingClientRect().height;
  const previewTop = preview.getBoundingClientRect().top;
  const previewScrollTop = preview.scrollTop;
  for (const element of preview.querySelectorAll<
    HTMLElement & { dataset: { lineno: string } }
  >("div[data-lineno]")) {
    const new_lineno = parseInt(element.dataset.lineno, 10);
    const new_line_top = new_lineno * line_height + 2 - line_height;
    const new_top =
      element.getBoundingClientRect().top + previewScrollTop - previewTop - 10;
    line_map.push([new_lineno, new_line_top, new_top]);
  }

  return line_map;
}

function map_side(
  scroll_pos: number,
  pairss: [number, number, number][],
  from_i: number,
  to_i: number,
  o: number,
) {
  scroll_pos = scroll_pos + o;
  if (pairss === undefined) return;
  function round(x: number) {
    return x;
  }
  for (let i = 0; i < pairss.length - 1; i += 1) {
    const x1 = pairss[i][from_i];
    const x2 = pairss[i + 1][from_i];
    const y1 = pairss[i][to_i];
    const y2 = pairss[i + 1][to_i];
    if (x1 <= scroll_pos && scroll_pos < x2) {
      //if (i === 5) {
      const scroll_diff = scroll_pos - x1;
      const difference = x2 - x1 - (y2 - y1);
      if (difference > 0) {
        if (scroll_diff < difference) return round(y1 - o);
        else return round(y1 + scroll_diff - difference - o);
      } else {
        if (scroll_diff < (x2 - x1) / 2) return round(y1 + scroll_diff - o);
        else return round(y1 + scroll_diff - difference - o);
      }
    }
  }
}

function useAutoResetRef<T>() {
  const last_scrolled_element = React.useRef<T | null>(null);
  const last_scrolled_element_timeout = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const setLastScrolledElement = React.useCallback((element: T) => {
    last_scrolled_element.current = element;
    if (last_scrolled_element_timeout.current !== null) {
      clearTimeout(last_scrolled_element_timeout.current);
    }
    last_scrolled_element_timeout.current = setTimeout(() => {
      last_scrolled_element.current = null;
      last_scrolled_element_timeout.current = null;
    }, 500);
  }, []);
  return [last_scrolled_element, setLastScrolledElement] as const;
}

export default function useScrollLinking(
  view: EditorView | undefined,
  previewRef: React.RefObject<HTMLElement | null>,
  svgParentRef: React.RefObject<SVGElement | null>,
  continuous = true,
) {
  const editor = view?.scrollDOM;
  const [last_scrolled_element, setLastScrolledElement] = useAutoResetRef<
    "editor" | "preview"
  >();
  const syncEditorScroll = React.useEffectEvent(() => {
    const preview = previewRef.current;
    const svg_parent = svgParentRef.current;
    if (!editor || !preview) return;
    if (last_scrolled_element.current === "preview") return;
    setLastScrolledElement("editor");

    const new_pos = map_side(
      editor.scrollTop,
      createScrollLookUp(editor, preview),
      1,
      2,
      editor.getBoundingClientRect().height / 3,
    );
    if (new_pos === undefined) return;
    preview.scrollTo({
      top: new_pos,
      behavior: "auto",
    });
    update_lines(editor, preview, svg_parent);
  });
  const syncPreviewScroll = React.useEffectEvent((force = false) => {
    const preview = previewRef.current;
    const svg_parent = svgParentRef.current;
    if (!editor || !preview) return;
    if (!force && last_scrolled_element.current === "editor") return;
    setLastScrolledElement("preview");

    const new_pos = map_side(
      preview.scrollTop,
      createScrollLookUp(editor, preview),
      2,
      1,
      editor.getBoundingClientRect().height / 3,
    );
    if (new_pos === undefined) return;
    editor.scrollTo({
      top: new_pos,
      behavior: "auto",
    });
    update_lines(editor, preview, svg_parent);
  });
  const syncResize = React.useEffectEvent(() => {
    const preview = previewRef.current;
    const svg_parent = svgParentRef.current;
    if (!editor || !preview) return;
    const new_pos = map_side(
      editor.scrollTop,
      createScrollLookUp(editor, preview),
      1,
      2,
      editor.getBoundingClientRect().height / 3,
    );
    if (new_pos === undefined) return;
    setLastScrolledElement("editor");
    preview.scrollTo({
      top: new_pos,
      behavior: "auto",
    });
    update_lines(editor, preview, svg_parent);
  });

  React.useEffect(() => {
    if (!editor) return;
    const preview = previewRef.current;
    let editorScrollFrame: number | null = null;
    let syncPreviewFrame: number | null = null;
    let syncEditorFrame: number | null = null;

    function editor_scroll() {
      if (editorScrollFrame !== null) return;
      editorScrollFrame = requestAnimationFrame(() => {
        editorScrollFrame = null;
        syncEditorScroll();
      });
    }
    function syncPreview() {
      if (syncPreviewFrame !== null) return;
      syncPreviewFrame = requestAnimationFrame(() => {
        syncPreviewFrame = null;
        syncResize();
      });
    }
    function syncEditor() {
      if (syncEditorFrame !== null) return;
      syncEditorFrame = requestAnimationFrame(() => {
        syncEditorFrame = null;
        syncPreviewScroll(true);
      });
    }
    editor.addEventListener("story-editor-sync-preview", syncPreview);
    preview?.addEventListener("story-editor-sync-editor", syncEditor);
    if (continuous) editor.addEventListener("scroll", editor_scroll);
    return () => {
      if (editorScrollFrame !== null) cancelAnimationFrame(editorScrollFrame);
      if (syncPreviewFrame !== null) cancelAnimationFrame(syncPreviewFrame);
      if (syncEditorFrame !== null) cancelAnimationFrame(syncEditorFrame);
      editor.removeEventListener("scroll", editor_scroll);
      editor.removeEventListener("story-editor-sync-preview", syncPreview);
      preview?.removeEventListener("story-editor-sync-editor", syncEditor);
    };
  }, [continuous, editor, previewRef]);

  React.useEffect(() => {
    const preview = previewRef.current;
    const svg_parent = svgParentRef.current;
    if (!preview || !editor) return;
    let initialFrame: number | null = null;
    let previewScrollFrame: number | null = null;
    if (continuous) {
      update_lines(editor, preview, svg_parent);
      initialFrame = requestAnimationFrame(() => {
        initialFrame = null;
        syncResize();
      });
    }

    function preview_scroll() {
      if (previewScrollFrame !== null) return;
      previewScrollFrame = requestAnimationFrame(() => {
        previewScrollFrame = null;
        syncPreviewScroll();
      });
    }

    if (continuous) preview.addEventListener("scroll", preview_scroll);
    return () => {
      if (initialFrame !== null) cancelAnimationFrame(initialFrame);
      if (previewScrollFrame !== null) cancelAnimationFrame(previewScrollFrame);
      preview.removeEventListener("scroll", preview_scroll);
    };
  }, [continuous, editor, previewRef, svgParentRef]);

  React.useEffect(() => {
    if (!continuous) return;
    // `syncResize` is a useEffectEvent, so it reads the latest editor refs.
    function windowResize() {
      syncResize();
    }
    window.addEventListener("resize", windowResize);
    return () => window.removeEventListener("resize", windowResize);
  }, [continuous]);
}
