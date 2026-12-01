"use client";

import * as React from "react";
import {
  Select,
  SelectContent as SelectContentPart,
  SelectItem as SelectItemPart,
  SelectItemIcon,
  SelectItemIndicator,
  SelectTrigger as SelectTriggerPart,
  SelectValue,
} from "@ui-sdk/react/select";

import { mergeClassName, popupTextReset } from "./ui-sdk";

function SelectTrigger({
  className,
  ...props
}: React.ComponentProps<typeof SelectTriggerPart>) {
  return (
    <SelectTriggerPart
      className={mergeClassName(
        "flex min-h-[48px] w-full cursor-pointer items-center gap-2 rounded-[16px] border-2 border-[var(--input-border)] bg-[var(--input-background)] px-[15px] py-[10px] text-[calc(16/16*1rem)] text-[var(--text-color)] outline-none transition hover:brightness-95 focus-visible:border-[color:color-mix(in_srgb,var(--link-blue)_45%,var(--input-border))] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--link-blue)_12%,transparent)]",
        className,
      )}
      {...props}
    />
  );
}

function SelectContent({
  className,
  ...props
}: React.ComponentProps<typeof SelectContentPart>) {
  return (
    <SelectContentPart
      className={mergeClassName(
        `${popupTextReset} z-[1200] max-h-[min(var(--available-height),420px)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[15px] border border-[var(--header-border)] bg-[var(--body-background)] p-1 text-[var(--text-color)] shadow-[0_18px_38px_-22px_rgba(0,0,0,0.45)] outline-none`,
        className,
      )}
      {...props}
    />
  );
}

function SelectItem({
  className,
  ...props
}: React.ComponentProps<typeof SelectItemPart>) {
  return (
    <SelectItemPart
      className={mergeClassName(
        "flex cursor-default select-none items-center gap-2 rounded-[11px] px-2.5 py-2 text-[17px] font-bold outline-none data-highlighted:bg-[var(--language-selector-hover-background)] data-highlighted:text-[var(--link-hover)]",
        className,
      )}
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIcon,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
};
