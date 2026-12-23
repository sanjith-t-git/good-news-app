import { HomeLogo } from "@/components/home-logo";
import Link from "next/link";
import { Art } from "@/components/art";

export default function NotFound() {
  return (
    <main className="flex flex-col items-start gap-4 px-4 py-8 tablet:max-w-[640px] tablet:px-9">
      <div className="tablet:hidden">
        <HomeLogo />
      </div>
      <Art alt="" name="forest" className="art-thumb h-[200px] w-full" />
      <h1 className="text-[30px] leading-[1.14]">We can&apos;t find that story</h1>
      <p className="text-base leading-[1.45] text-muted">It may have been joined with another one or taken down.</p>
      <Link href="/" className="btn btn-sun">
        Back to Discover
      </Link>
    </main>
  );
}
