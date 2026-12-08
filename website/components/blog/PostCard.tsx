import Link from 'next/link';

import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import type { Dict } from '@/content';
import { postCover, postImage } from '@/lib/blog';
import { localize } from '@/lib/i18n';
import { toneVars } from '@/lib/tone';

type Post = Dict['blog']['posts'][number];

/** One blog post as a card (picture, tag, title, excerpt, reading time): the home row, the blog page and "Keep reading". */
export function PostCard({ post, d }: { post: Post; d: Pick<Dict, 'images' | 'subjects' | 'ui' | 'lang'> }) {
  const img = postImage(post, { images: d.images, subjects: d.subjects });
  const cover = postCover(post);
  return (
    <Link
      href={localize(d.lang, `/blog/${post.slug}`)}
      style={toneVars(post.tone)}
      className="group flex h-full flex-col overflow-hidden rounded-card border-[1.5px] border-line bg-card text-ink no-underline transition-[transform,box-shadow] duration-300 hover:-translate-y-1.5 hover:shadow-[0_18px_40px_rgba(47,58,133,0.14)] motion-reduce:hover:translate-y-0"
    >
      {cover ? (
        // The post's cover, edge to edge (16:9), with the tag on its calm top-left corner.
        <div className="relative aspect-[16/9] overflow-hidden">
          <Img
            src={cover.src}
            width={cover.width}
            height={cover.height}
            alt=""
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span className="label absolute top-3.5 left-3.5 rounded-full bg-card px-2.5 py-1 text-ink">{post.tag}</span>
        </div>
      ) : (
        <div className="tone-tint relative flex h-[170px] items-center justify-center">
          <Img src={img.src} width={120} height={120} alt="" className="h-[120px] w-[120px] object-contain transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3" />
          <span className="label absolute top-3.5 left-3.5 rounded-full bg-card px-2.5 py-1 text-ink">{post.tag}</span>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        <span className="text-lg leading-6 font-extrabold">{post.title}</span>
        <span className="text-sm leading-5 font-medium text-ink-muted">{post.excerpt}</span>
        <span className="mt-auto flex items-center justify-between pt-2 text-xs font-bold text-ink-muted">
          {post.date} · {post.minutes} {d.ui.blog.minRead}
          <Icon name="north_east" size={22} className="text-primary transition-transform duration-300 group-hover:rotate-45" />
        </span>
      </div>
    </Link>
  );
}
