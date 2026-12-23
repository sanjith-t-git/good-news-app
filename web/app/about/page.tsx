import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Part, Prose } from "@/components/prose";
import { RUN_BY } from "@/lib/site";

export const metadata: Metadata = { title: "About Goody" };

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
    {children}
    <span className="sr-only"> (opens in a new tab)</span>
  </a>
);

export default function About() {
  return (
    <>
      <PageHeader title="About Goody" line="Who runs it, and how it works." />
      <Prose changed="December 22, 2026">
        <Part title="Who runs Goody">
          <p>
            Goody is a free personal project by {RUN_BY}. It isn&apos;t a company. It has no ads and sells nothing.
          </p>
        </Part>
        <Part title="Where the news comes from">
          <p>
            Goody finds articles with the <Out href="https://www.gdeltproject.org/">GDELT Project</Out>, which lists news
            from around the world. It shows each article&apos;s headline, sometimes with a sentence from its
            description, names the outlet, and links to the full article.
          </p>
          <p>
            Software chooses the stories and groups them. &ldquo;The story so far&rdquo; and &ldquo;Watching for&rdquo; are
            written with AI. Software and AI make mistakes, so please read the article itself before you rely on something.
          </p>
        </Part>
        <Part title="Something wrong?">
          <p>
            If a story is wrong, hurtful, or shouldn&apos;t be here, write to us and we will look at it. If it is your
            own work, see{" "}
            <Link href="/terms#copyright" className="font-semibold underline underline-offset-2">
              how to have it taken out
            </Link>
            .
          </p>
        </Part>
        <Part title="The pictures">
          <p>They are drawings made for Goody. They show what a story is about, and are never photos of what happened.</p>
        </Part>
        <Part title="Using Goody with a keyboard or a screen reader">
          <p>
            We want everyone to be able to use Goody, and aim for level AA of the{" "}
            <Out href="https://www.w3.org/TR/WCAG22/">Web Content Accessibility Guidelines 2.2</Out>. We check the pages with
            automatic tests, which can&apos;t find everything. If something doesn&apos;t work for you, write to us and say
            which page it was on.
          </p>
        </Part>
        <Part title="Thanks to">
          <ul>
            <li>
              The <Out href="https://www.gdeltproject.org/">GDELT Project</Out>, for the lists of news.
            </li>
            <li>
              <Out href="https://www.geonames.org/">GeoNames</Out>, for country data, used under{" "}
              <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out> and turned into a table of country
              codes.
            </li>
            <li>
              The makers of the <Out href="https://fonts.google.com/specimen/Lexend">Lexend</Out> and{" "}
              <Out href="https://fonts.google.com/specimen/Caveat">Caveat</Out> letters, used under the SIL Open Font License.
            </li>
          </ul>
        </Part>
      </Prose>
    </>
  );
}
