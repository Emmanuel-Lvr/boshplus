import { PostCard } from '@/components/blog/PostCard';
import { Button } from '@/components/ui/Button';
import { Pill } from '@/components/ui/Pill';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

import { BlogArrows } from './BlogArrows';

/** A swipeable row of post cards (scroll-snap), with arrow buttons on wider screens (the only client part). */
export async function BlogPreview() {
  const d = await dict();
  const { blog, lang } = d;

  return (
    <section id="blog" aria-labelledby="blog-title" className="flex flex-col gap-8 py-20">
      <div data-reveal className="flex flex-wrap items-end justify-between gap-4 px-4 sm:px-14">
        <div className="flex flex-col gap-3.5">
          <Pill icon="article" className="self-start">
            {blog.pill}
          </Pill>
          <h2 id="blog-title" className="text-headline-lg font-black tracking-tight text-ink">
            {blog.headline}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {blog.placeholderLabel ? <span className="label rounded-full border-[1.5px] border-dashed border-line px-3 py-1.5 text-ink-muted">{blog.placeholderLabel}</span> : null}
          <BlogArrows row="blog-row" />
        </div>
      </div>
      {/* scroll-px matches px so the first card already sits on its snap point: no snap-scroll on load
          (a load-time scroll makes Chrome stop measuring Largest Contentful Paint on touch devices). */}
      <ul id="blog-row" data-reveal className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-4.5 overflow-x-auto scroll-smooth px-4 pt-1 pb-4 sm:scroll-px-14 sm:px-14">
        {blog.posts.map((p) => (
          <li key={p.slug} className="shrink-0 basis-[300px] snap-start sm:basis-[320px]">
            <PostCard post={p} d={d} />
          </li>
        ))}
      </ul>
      <div className="px-4 sm:px-14">
        <Button href={localize(lang, '/blog')} variant="secondary" iconRight="arrow_forward" size="sm">
          {blog.all}
        </Button>
      </div>
    </section>
  );
}
