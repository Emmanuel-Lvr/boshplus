'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useDict } from '@/components/providers/LangProvider';
import { LANGS, localize, splitPath, type Lang } from '@/lib/i18n';

/** Each language named in itself, so a reader finds theirs whichever language the page is in. */
const NAMES: Record<Lang, string> = { en: 'English', fr: 'Français' };

/**
 * The footer's language switch: the current language highlighted, the other one a link to this same page in it
 * (/support ↔ /fr/support).
 */
export function FooterLanguage() {
  const { ui, lang } = useDict();
  const { path } = splitPath(usePathname());
  return (
    <div role="group" aria-label={ui.language.label} className="flex gap-1 rounded-full border-[1.5px] border-[#33344D] bg-[#25253B] p-1">
      {LANGS.map((l) =>
        l === lang ? (
          <span key={l} aria-current="true" className="flex h-9 items-center rounded-full bg-[#3D5AFE] px-3.5 text-sm font-black text-white">
            {NAMES[l]}
          </span>
        ) : (
          <Link key={l} href={localize(l, path)} hrefLang={l} lang={l} className="flex h-9 items-center rounded-full px-3.5 text-sm font-extrabold text-[#C5C7DB] no-underline hover:bg-white/10 hover:text-white">
            {NAMES[l]}
          </Link>
        ),
      )}
    </div>
  );
}
