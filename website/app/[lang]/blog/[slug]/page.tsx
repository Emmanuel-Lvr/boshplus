import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import { en } from '@/content';
import { postImage } from '@/lib/blog';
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
  const { blog, images, subjects, ui, lang } = await dict();
  const post = blog.posts.find((p) => p.slug === slug);
  if (!post) notFound();
  const { default: Body } = lang === 'fr' ? await import(`@/content/blog/fr/${slug}.mdx`) : await import(`@/content/blog/${slug}.mdx`);
  const art = postImage(post, { images, subjects });

  return (
    <SiteFrame>
      <article className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-14 sm:px-8">
        <Link href={localize(lang, '/#blog')} className="inline-flex items-center gap-1 self-start text-sm font-extrabold text-primary no-underline hover:underline">
          <Icon name="arrow_back" size={18} />
          {blog.headline}
        </Link>
        <div style={toneVars(post.tone)} className="tone-tint flex items-center justify-center rounded-card py-10">
          <Img src={art.src} width={160} height={160} alt="" className="float h-40 w-40 object-contain" />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Pill tone={post.tone}>{post.tag}</Pill>
          <span className="label rounded-full border-[1.5px] border-dashed border-line px-3 py-1.5 text-ink-muted">{blog.placeholderLabel}</span>
        </div>
        <h1 className="text-headline-lg font-black tracking-tight text-ink">{post.title}</h1>
        <p className="text-sm font-bold text-ink-muted">
          {post.date} · {post.minutes} {ui.blog.minRead}
        </p>
        <div className="flex flex-col gap-5">
          <Body />
        </div>
      </article>
    </SiteFrame>
  );
}
