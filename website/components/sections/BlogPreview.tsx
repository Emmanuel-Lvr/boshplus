import Link from 'next/link';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import { dict } from '@/lib/dict';
import { postImage } from '@/lib/blog';
import { localize } from '@/lib/i18n';
import { toneVars } from '@/lib/tone';

import { BlogArrows } from './BlogArrows';

/** A swipeable row of post cards (scroll-snap), with arrow buttons on wider screens (the only client part). */
export async function BlogPreview() {
  const { blog, images, subjects, ui, lang } = await dict();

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
          <span className="label rounded-full border-[1.5px] border-dashed border-line px-3 py-1.5 text-ink-muted">{blog.placeholderLabel}</span>
          <BlogArrows row="blog-row" />
        </div>
      </div>
      {/* scroll-px matches px so the first card already sits on its snap point: no snap-scroll on load
          (a load-time scroll makes Chrome stop measuring Largest Contentful Paint on touch devices). */}
      <ul id="blog-row" data-reveal className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-4.5 overflow-x-auto scroll-smooth px-4 pt-1 pb-4 sm:scroll-px-14 sm:px-14">
        {blog.posts.map((p) => {
          const img = postImage(p, { images, subjects });
          return (
            <li key={p.slug} className="shrink-0 basis-[300px] snap-start sm:basis-[320px]">
              <Link
                href={localize(lang, `/blog/${p.slug}`)}
                style={toneVars(p.tone)}
                className="group flex h-full flex-col overflow-hidden rounded-card border-[1.5px] border-line bg-card text-ink no-underline transition-[transform,box-shadow] duration-300 hover:-translate-y-1.5 hover:shadow-[0_18px_40px_rgba(47,58,133,0.14)] motion-reduce:hover:translate-y-0"
              >
                <div className="tone-tint relative flex h-[170px] items-center justify-center">
                  <Img src={img.src} width={120} height={120} alt="" className="h-[120px] w-[120px] object-contain transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3" />
                  <span className="label absolute top-3.5 left-3.5 rounded-full bg-card px-2.5 py-1 text-ink">{p.tag}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2.5 p-5">
                  <span className="text-lg leading-6 font-extrabold">{p.title}</span>
                  <span className="text-sm leading-5 font-medium text-ink-muted">{p.excerpt}</span>
                  <span className="mt-auto flex items-center justify-between pt-2 text-xs font-bold text-ink-muted">
                    {p.date} · {p.minutes} {ui.blog.minRead}
                    <Icon name="north_east" size={22} className="text-primary transition-transform duration-300 group-hover:rotate-45" />
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="px-4 sm:px-14">
        <Button href={localize(lang, `/blog/${blog.posts[0].slug}`)} variant="secondary" iconRight="arrow_forward" size="sm">
          {blog.all}
        </Button>
      </div>
    </section>
  );
}
