import type { Metadata } from "next";

import { PostCard } from "@/components/blog/PostCard";
import { SiteFrame } from "@/components/layout/SiteFrame";
import { Img } from "@/components/ui/Img";
import { Pill } from "@/components/ui/Pill";
import { currentLang, dict } from "@/lib/dict";
import { alternatesFor } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { blog } = await dict();
  return {
    title: blog.meta.title,
    description: blog.meta.description,
    alternates: alternatesFor(await currentLang(), "/blog"),
  };
}

/** /blog: every post as a card. */
export default async function BlogPage() {
  const d = await dict();
  const { blog } = d;
  return (
    <SiteFrame>
      <header className="flex flex-wrap items-center justify-between gap-6 border-b-[1.5px] border-line bg-surface px-4 py-12 sm:px-14">
        <div className="flex max-w-3xl flex-col gap-4">
          <div className="intro flex flex-wrap items-center gap-2.5">
            <Pill icon="article">{blog.pill}</Pill>
            {blog.placeholderLabel ? (
              <span className="label rounded-full border-[1.5px] border-dashed border-line px-3 py-1.5 text-ink-muted">
                {blog.placeholderLabel}
              </span>
            ) : null}
          </div>
          <h1
            style={{ ["--d" as string]: "0.06s" }}
            className="intro-text text-[clamp(2.1rem,1.5rem+2.4vw,3.4rem)] leading-[1.06] font-black tracking-[-0.03em] text-ink"
          >
            {blog.headline}
          </h1>
          <p
            style={{ ["--d" as string]: "0.12s" }}
            className="intro-text max-w-[36em] text-[17px] leading-[26px] font-semibold text-ink-muted"
          >
            {blog.intro}
          </p>
        </div>
        <Img
          src={d.images.mascot.blog.src}
          width={d.images.mascot.blog.width}
          height={d.images.mascot.blog.height}
          sizes="190px"
          alt=""
          priority
          className="float h-auto w-[130px] sm:w-[190px]"
        />
      </header>
      <ul
        data-reveal-group
        className="grid gap-5 px-4 py-12 sm:grid-cols-2 sm:px-14 lg:grid-cols-3"
      >
        {blog.posts.map((p) => (
          <li key={p.slug}>
            <PostCard post={p} d={d} />
          </li>
        ))}
      </ul>
    </SiteFrame>
  );
}
