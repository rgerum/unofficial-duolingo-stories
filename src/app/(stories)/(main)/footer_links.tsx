import Image from "next/image";
import Link from "next/link";
import React from "react";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/store_links";

const link_groups = [
  {
    title: "Social",
    links: [
      { label: "Discord", href: "https://discord.gg/4NGVScARR3" },
      { label: "Twitter", href: "https://twitter.com/DuostoriesNews" },
      {
        label: "Instagram",
        href: "https://www.instagram.com/duostoriesproject/",
      },
    ],
  },
  {
    title: "Explore",
    links: [{ label: "Recently Published", href: "/recent" }],
  },
  {
    title: "Contribute",
    links: [
      {
        label: "Contribute",
        href: "https://opencollective.com/duostories/contribute",
      },
      { label: "Docs", href: "/docs" },
    ],
  },
  {
    title: "Legal",
    links: [{ label: "Privacy Policy", href: "/privacy_policy" }],
  },
  {
    title: "Open Source",
    links: [
      {
        label: "GitHub Code",
        href: "https://github.com/rgerum/unofficial-duolingo-stories",
      },
      {
        label: "GitHub Content",
        href: "https://github.com/rgerum/unofficial-duolingo-stories-content",
      },
    ],
  },
  {
    title: "Apps",
    links: [
      { label: "Google Play", href: PLAY_STORE_URL },
      { label: "App Store", href: APP_STORE_URL },
    ],
  },
];

export default async function FooterLinks({}) {
  return (
    <footer className="mt-auto">
      <div className="mx-auto mt-12 w-full max-w-[1000px] px-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Image
            src="/Duostories.svg"
            alt="Duostories"
            height={20}
            width={120}
            className="opacity-80"
          />
          <Link
            href="https://opencollective.com/duostories/contribute"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block max-[500px]:w-full rounded-[999px] border-[var(--button-blue-border)] border-b-4 border-l-2 border-r-2 border-t-2 bg-[var(--button-blue-background)] px-6 py-2 text-center text-[calc(14/16*1rem)] font-bold uppercase tracking-[0.12em] text-[var(--button-blue-color)] no-underline transition-[filter] duration-100 hover:brightness-110"
          >
            Contribute to our collective
          </Link>
        </div>
        <nav
          aria-label="Footer"
          className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 text-[calc(15/16*1rem)] sm:grid-cols-3 lg:grid-cols-6 [&_ul]:opacity-70"
        >
          {link_groups.map((group) => (
            <div key={group.title}>
              <div className="mb-2.5 text-[calc(11/16*1rem)] font-bold uppercase tracking-[0.14em]">
                {group.title}
              </div>
              <ul aria-label={group.title}>
                {group.links.map((link) => {
                  const external = link.href.startsWith("http");
                  return (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        target={external ? "_blank" : undefined}
                        rel={external ? "noopener noreferrer" : undefined}
                      >
                        {link.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mt-10 border-t-2 border-[var(--overview-hr)]" />
      </div>
    </footer>
  );
}
