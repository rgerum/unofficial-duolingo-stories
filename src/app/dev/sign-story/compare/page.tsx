import Link from "next/link";
import {
  ArrowRight,
  Languages,
  MousePointerClick,
  MessageCircle,
  PanelTop,
} from "lucide-react";
import { story } from "../story";

export const metadata = {
  title: "Good Morning · Sign language previews",
  robots: { index: false, follow: false },
};

const versions = [
  {
    href: "/dev/sign-story/glosses",
    icon: Languages,
    name: "Sample glosses",
    description:
      "Tap a gloss to replay it or reveal the English sentence. The labels and timings are illustrative.",
  },
  {
    href: "/dev/sign-story/interactive",
    icon: MousePointerClick,
    name: "Tap to replay",
    description:
      "Follow the highlighted words. Tap a word or phrase to watch just that part again.",
  },
  {
    href: "/dev/sign-story/pinned",
    icon: PanelTop,
    name: "Pinned video",
    description:
      "Watch the signer in one place as you scroll. Turn subtitles on or off.",
  },
  {
    href: "/dev/sign-story",
    icon: MessageCircle,
    name: "Video in the dialogue",
    description:
      "Watch each signed line inside its speech bubble. Tap an earlier line to replay it.",
  },
];

export default function Compare() {
  return (
    <main className="mx-auto flex min-h-svh max-w-[580px] flex-col justify-center px-5 py-10">
      <img
        src={story.illustrations.active}
        className="mx-auto size-32"
        alt=""
      />
      <h1 className="mt-3 text-[28px] font-bold">Good Morning</h1>
      <p className="mt-1 mb-6 text-center">
        Which layout makes it easier to follow the signer?
      </p>
      <div className="grid gap-4">
        {versions.map(({ href, name, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            prefetch={false}
            className="flex items-center gap-4 rounded-2xl border-2 border-b-4 border-[var(--header-border)] p-4 hover:border-[var(--link-blue)] active:translate-y-0.5"
          >
            <Icon
              aria-hidden
              className="size-8 shrink-0 text-[var(--link-blue)]"
            />
            <div>
              <h2 className="font-bold">{name}</h2>
              <p className="text-base leading-snug text-[var(--text-color-dim)]">
                {description}
              </p>
            </div>
            <ArrowRight
              aria-hidden
              className="ml-auto shrink-0 text-[var(--link-blue)]"
            />
          </Link>
        ))}
      </div>
      <p className="mt-6 text-center text-base text-[var(--text-color-dim)]">
        Use × to switch layouts. The English dialogue and timings are drafts.
      </p>
    </main>
  );
}
