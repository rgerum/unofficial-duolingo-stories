"use client";

import { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIcon,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, ChevronDown, Users } from "lucide-react";
import Flag, { flagNumber } from "@/components/ui/flag";
import {
  ALL_SOURCE_LANGUAGES,
  type SourceLanguageOption,
} from "./course_filter";
import type { CourseFilterCopy } from "./course_copy";

const flagWidth = 24;

function SourceIcon({ option }: { option: SourceLanguageOption }) {
  if (option.value === ALL_SOURCE_LANGUAGES) {
    return <Users aria-hidden="true" className="size-5" strokeWidth={2.25} />;
  }

  return (
    <Flag
      iso={option.value}
      flag={flagNumber(option.flag)}
      flag_file={option.flagFile}
      width={flagWidth}
    />
  );
}

export default function CourseSourceSelect({
  options,
  value,
  onValueChange,
  copy,
}: {
  options: SourceLanguageOption[];
  value: string;
  onValueChange: (value: string) => void;
  copy: Pick<CourseFilterCopy, "allSpeakers" | "filterBySpeakerLanguage">;
}) {
  const allSourcesOption = useMemo<SourceLanguageOption>(
    () => ({ value: ALL_SOURCE_LANGUAGES, label: copy.allSpeakers }),
    [copy.allSpeakers],
  );
  // The select keeps its own copy of the labels so the trigger can show the
  // selected name before the list has ever been opened.
  const items = useMemo(
    () => [allSourcesOption, ...options],
    [allSourcesOption, options],
  );
  const selected =
    items.find((option) => option.value === value) ?? allSourcesOption;

  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next);
      }}
    >
      <SelectTrigger aria-label={copy.filterBySpeakerLanguage}>
        <span
          aria-hidden="true"
          className="flex w-[26px] shrink-0 items-center justify-center"
        >
          <SourceIcon option={selected} />
        </span>
        <SelectValue className="min-w-0 flex-1 truncate text-left font-normal" />
        <ChevronDown
          aria-hidden="true"
          strokeWidth={2.5}
          className="size-4 shrink-0 opacity-50"
        />
      </SelectTrigger>
      <SelectContent>
        {items.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            label={option.label}
            className={(state) =>
              state.selected ? "text-[var(--link-hover)]" : undefined
            }
          >
            <SelectItemIcon className="flex w-[26px] shrink-0 items-center justify-center">
              <SourceIcon option={option} />
            </SelectItemIcon>
            <span className="min-w-0 truncate">{option.label}</span>
            <SelectItemIndicator className="ml-auto flex size-4 shrink-0 items-center justify-center">
              <Check aria-hidden="true" strokeWidth={3} className="size-4" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
