import Link from 'next/link';

import { EmailForm } from '@/components/forms/EmailForm';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { WhatsAppLogo } from '@/components/ui/WhatsAppLogo';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

/**
 * The dark footer from the home-page redesign: brand and a "Support BoshPlus" link on the left, the four link columns
 * beside it, then a row with the "Follow us" links and the newsletter box, and the copyright line under a rule. Its
 * colours are fixed, so it looks the same in the light and dark themes.
 */
export async function Footer() {
  const { footer, forms, images, nav, site, ui, lang } = await dict();
  return (
    <footer className="bg-[#14142B] px-4 pt-14 pb-8 text-white sm:px-6">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-9">
        <div className="flex flex-wrap gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-3">
            <Link href={localize(lang, '/')} className="flex min-h-11 items-center gap-2.5 self-start text-white no-underline">
              <Img src={images.logo.src} width={40} height={40} alt="" className="h-10 w-10 object-contain" />
              <span className="text-[22px] font-black">{site.name}</span>
            </Link>
            <p className="text-[#C5C7DB]">{footer.madeWith}</p>
            <Link href={nav.support.href} className="flex min-h-11 items-center gap-1.5 self-start font-extrabold text-[#FFC93C] underline hover:text-white">
              {ui.nav.supportLong}
              <Icon name="favorite" size={20} />
            </Link>
          </div>
          {footer.columns.map((col) => (
            <nav key={col.title} aria-label={col.title} className="flex flex-[1_1_140px] flex-col gap-1">
              <h2 className="mb-1.5 text-xs font-extrabold tracking-[0.08em] text-[#C5C7DB] uppercase">{col.title}</h2>
              {col.links.map((l) => (
                <Link key={l.label} href={l.href} className="py-1.5 text-white no-underline hover:underline max-lg:flex max-lg:min-h-11 max-lg:items-center">
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <div className="flex flex-wrap items-start gap-x-12 gap-y-8 border-t border-[#33344D] pt-9">
          <div className="flex min-w-0 flex-[1_1_240px] flex-col items-start gap-3">
            <h2 className="text-xs font-extrabold tracking-[0.08em] text-[#C5C7DB] uppercase">{footer.follow}</h2>
            <ul className="flex flex-wrap gap-2">
              {site.social.map((s) => (
                <li key={s.label}>
                  {/* Until the account exists its address is a "[…]" placeholder: show it as coming soon, not as a broken link. */}
                  {s.href.startsWith('[') ? (
                    <span className="inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-[#33344D] px-4 text-sm font-extrabold text-[#C5C7DB]">
                      {s.label}
                      <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase">{ui.footer.soon}</span>
                    </span>
                  ) : (
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-[#33344D] bg-white/5 px-4 text-sm font-extrabold text-white no-underline hover:bg-white/15"
                    >
                      {s.href.includes('wa.me') || s.href.includes('whatsapp.com') ? <WhatsAppLogo size={18} className="text-[#25D366]" /> : null}
                      {s.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex min-w-0 flex-[1.4_1_320px] flex-col gap-3 rounded-card border-[1.5px] border-[#33344D] bg-white/5 p-6">
            <h2 className="text-lg font-extrabold text-white">{forms.newsletter.title}</h2>
            <p className="text-sm leading-5 text-[#C5C7DB]">{forms.newsletter.body}</p>
            <EmailForm kind="newsletter" variant="onDark" />
          </div>
        </div>
        <div className="border-t border-[#33344D] pt-5 text-sm text-[#C5C7DB]">
          © {site.copyrightYear} {site.name}. {ui.footer.rights}
        </div>
      </div>
    </footer>
  );
}
