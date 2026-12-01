import React from "react";
import Image from "next/image";

const squareCustomFlagFiles = new Set(["flag_gsw.svg"]);

/** A flag index from data that stores it as a number or a numeric string. */
export function flagNumber(flag: number | string | null | undefined) {
  const value = typeof flag === "number" ? flag : Number(flag);
  return Number.isFinite(value) ? value : undefined;
}

export default function Flag(props: {
  width?: number | undefined;
  height?: number | undefined;
  iso?: string;
  flag_file?: string | null;
  flag?: number | null;
  priority?: boolean;
  loading?: "lazy" | "eager";
  className?: string;
}) {
  let flag = 0;
  const order = [
    "en",
    "es",
    "fr",
    "de",
    "ja",
    "it",
    "ko",
    "zh",
    "ru",
    "pt",
    "tr",
    "nl",
    "sv",
    "ga",
    "el",
    "he",
    "pl",
    "no",
    "vi",
    "da",
    "hv",
    "ro",
    "sw",
    "eo",
    "hu",
    "cy",
    "uk",
    "tlh",
    "cs",
    "hi",
    "id",
    "hw",
    "nv",
    "ar",
    "ca",
    "th",
    "gn",
    "world",
    "duo",
    "tools",
    "reader",
    "la",
    "gd",
    "fi",
    "yi_old",
    "ht",
    "tl",
    "zu",
  ];
  if (props.iso) {
    for (const [index, value] of order.entries()) {
      if (value === (props.iso || "world")) {
        flag = index;
      }
    }
  }
  if (flag === 0 && !props.flag_file && props.iso !== "en") {
    flag = props.flag && props.flag > 0 && props.flag < 48 ? props.flag : 37;
  }

  const isCustomFlag = Boolean(props.flag_file);
  const isSquareCustomFlag =
    props.flag_file !== null &&
    props.flag_file !== undefined &&
    squareCustomFlagFiles.has(props.flag_file);
  const aspectRatio = isCustomFlag ? 62 / 78 : 66 / 82;
  const width = Math.round(props.width ?? 88);
  const scale = width / 82;
  const height = Math.round(props.height ?? width * aspectRatio);
  const renderedWidth = isSquareCustomFlag ? height : width;
  const customScale = width / 88;
  const outlineWidth = isCustomFlag ? 7 * customScale : 5 * scale;
  const outlineOffset = isCustomFlag ? -6 * customScale : -6 * scale;
  const flagImageStyle: React.CSSProperties = {
    width: renderedWidth,
    height,
    minWidth: renderedWidth,
    objectFit: "cover",
    objectPosition: `0 ${-66 * scale * flag}px`,
    outline: `${outlineWidth}px solid var(--body-background)`,
    outlineOffset: `${outlineOffset}px`,
    borderRadius: `${16 * scale}px`,
    display: "block",
    flexShrink: 0,
  };

  return (
    <Image
      style={flagImageStyle}
      width={renderedWidth}
      height={height}
      priority={props.priority === true}
      loading={props.loading}
      className={props.className || ""}
      src={
        props.flag_file
          ? `/flags/${props.flag_file}`
          : "https://d35aaqx5ub95lt.cloudfront.net/vendor/87938207afff1598611ba626a8c4827c.svg"
      }
      alt={props.iso ? `${props.iso} flag` : "Language flag"}
    />
  );
}
