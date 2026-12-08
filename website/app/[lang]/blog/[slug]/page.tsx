import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { PostCard } from '@/components/blog/PostCard';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import { en } from '@/content';
import { postCover, postImage } from '@/lib/blog';
import { currentLang, dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { toneVars } from '@/lib/tone';

type Params = { params: Promise<{ slug: string }> };

// Posts are prerendered (the same slugs in every language); any other slug falls through to notFound() below.
export function generateStaticParams() {
  return en.blog.posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const { blog } = await dict();
  const post = blog.posts.find((p) => p.slug === slug);
  return post ? { title: post.title, description: post.excerpt, alternates: alternatesFor(await currentLang(), `/blog/${slug}`) } : {};
}

/** A blog post. Title, tag and art come from content/<lang>.ts; the body is content/blog/<slug>.mdx (French: content/blog/fr/<slug>.mdx). */
export default async function PostPage({ params }: Params) {
  const { slug } = await params;
  const d = await dict();
  const { blog, images, subjects, ui, lang, tools } = d;
  const post = blog.posts.find((p) => p.slug === slug);
  if (!post) notFound();
  const { default: Body } = lang === 'fr' ? await import(`@/content/blog/fr/${slug}.mdx`) : await import(`@/content/blog/${slug}.mdx`);
  const art = postImage(post, { images, subjects });
  const cover = postCover(post);

  return (
    <SiteFrame>
      <article className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-14 sm:px-8">
        <Link href={localize(lang, '/blog')} className="inline-flex items-center gap-1 self-start text-sm font-extrabold text-primary no-underline hover:underline">
          <Icon name="arrow_back" size={18} />
          {blog.all}
        </Link>
        {cover ? (
          <Img src={cover.src} width={cover.width} height={cover.height} alt="" priority sizes="(max-width: 768px) 100vw, 768px" className="aspect-[16/9] h-auto w-full rounded-card object-cover" />
        ) : (
          <div style={toneVars(post.tone)} className="tone-tint flex items-center justify-center rounded-card py-10">
            <span data-ollie className="block">
              <Img src={art.src} width={160} height={160} alt="" className="float h-40 w-40 object-contain" />
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <Pill tone={post.tone}>{post.tag}</Pill>
          {blog.placeholderLabel ? <span className="label rounded-full border-[1.5px] border-dashed border-line px-3 py-1.5 text-ink-muted">{blog.placeholderLabel}</span> : null}
        </div>
        <h1 className="text-headline-lg font-black tracking-tight text-ink">{post.title}</h1>
        <p className="text-sm font-bold text-ink-muted">
          {post.date} · {post.minutes} {ui.blog.minRead}
        </p>
        <div className="flex flex-col gap-5">
          <Body />
        </div>
      </article>

      {/* After the post: a next step (the readiness check), then other posts. */}
      <aside className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pb-16 sm:px-8">
        <div data-reveal className="flex flex-wrap items-center gap-5 rounded-card border-2 border-xp bg-[color-mix(in_srgb,var(--bp-xp)_14%,var(--bp-card))] p-6 sm:p-8">
          <span data-ollie className="shrink-0">
            <Img src={images.mascot.readiness.src} width={images.mascot.readiness.width} height={images.mascot.readiness.height} alt="" sizes="96px" className="h-auto w-20 sm:w-24" />
          </span>
          <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1.5">
            <h2 className="text-2xl font-black text-ink">{tools.readiness.teaser.title}</h2>
            <p className="text-[15px] leading-[22px] font-semibold text-ink-muted">{tools.readiness.teaser.body}</p>
          </div>
          <Button href={localize(lang, '/tools/readiness')} variant="premium" icon="play_arrow" iconFill className="max-sm:w-full">
            {tools.readiness.teaser.cta}
          </Button>
        </div>
        <section aria-labelledby="keep-reading" className="flex flex-col gap-5">
          <h2 id="keep-reading" className="text-2xl font-black text-ink">
            {blog.keepReading}
          </h2>
          <ul data-reveal-group className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {blog.posts
              .filter((p) => p.slug !== slug)
              .slice(0, 3)
              .map((p) => (
                <li key={p.slug}>
                  <PostCard post={p} d={d} />
                </li>
              ))}
          </ul>
        </section>
      </aside>
    </SiteFrame>
  );
}
