import React from "react";
import Link from "next/link";

export default function Legal({ language_name }: { language_name?: string }) {
  return (
    <small className="mx-auto mt-4 block w-full max-w-[1000px] px-4 pb-10 text-left text-[calc(13/16*1rem)] leading-relaxed opacity-60 [direction:ltr]">
      These stories are owned by Duolingo, Inc. and are used under license from
      Duolingo.
      <br />
      Duolingo is not responsible for the translation of these stories{" "}
      <span id="license_language">
        {language_name ? "into " + language_name : ""}
      </span>{" "}
      and this is not an official product of Duolingo.
      <br />
      Any further use of these stories requires a license from Duolingo.
      <br />
      Visit{" "}
      <Link
        href="https://www.duolingo.com"
        target="_blank"
        rel="noopener noreferrer"
      >
        www.duolingo.com
      </Link>{" "}
      for more information.
    </small>
  );
}
