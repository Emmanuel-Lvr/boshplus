import Link from 'next/link';

import { EmailForm } from '@/components/forms/EmailForm';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { WhatsAppLogo } from '@/components/ui/WhatsAppLogo';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

import { FooterLanguage } from './FooterLanguage';

/** Fixed footer colours: it looks the same in the light and dark themes. */
const CARD = 'border-[1.5px] border-[#33344D] bg-[#25253B]';
const MUTED = 'text-[#C5C7DB]';
const HEADING = 'text-xs font-black tracking-[0.08em] uppercase';

/**
 * The dark footer ("Ollie's sign-off", footer redesign canvas option A):
 * - a newsletter card with Ollie waving;
 * - the brand, with Support and WhatsApp;
 * - the link columns (folding rows on a phone);
 * - a bottom row: copyright, Privacy and Terms, the language switch and Back to top.
 * A social account shows only once it exists: a "[…]" placeholder address is left out, not shown as coming soon.
 */
export async function Footer() {
  const { footer, forms, images, nav, site, ui, lang } = await dict();
  const whatsapp = site.social.find((s) => s.href.includes('wa.me') || s.href.includes('whatsapp.com'));
  const otherSocial = site.social.filter((s) => s !== whatsapp && !s.href.startsWith('['));

  const whatsappButton = (label: string, className: string) =>
    whatsapp ? (
      <a
        href={whatsapp.href}
        target="_blank"
        rel="noopener noreferrer"
        className={`h-11 items-center gap-2 self-start rounded-full whitespace-nowrap bg-[#25D366] px-4 text-[15px] font-black text-[#0B2A16] no-underline shadow-[0_3px_0_0_#1A9E4C] hover:bg-[#3BE07A] active:translate-y-[3px] active:shadow-none ${className}`}
      >
        <WhatsAppLogo size={18} />
        {label}
      </a>
    ) : null;

  return (
    <footer className="bg-[#14142B] px-4 pt-10 pb-6 text-white sm:px-6 md:pt-14 md:pb-7">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-7 md:gap-11">
        {/* Newsletter, with Ollie peeking over the card on a phone and standing beside the text on wider screens. */}
        <section
          aria-labelledby="footer-news"
          className={`relative mt-9 flex flex-col gap-3 rounded-[24px] px-[18px] pt-[22px] pb-5 shadow-[0_5px_0_0_#0B0B1A] md:mt-0 md:flex-row md:items-center md:gap-9 md:rounded-[28px] md:py-7 md:pr-10 md:pl-[196px] ${CARD}`}
        >
          <Img
            src={images.mascot.wave.src}
            width={140}
            height={175}
            alt=""
            className="pointer-events-none absolute -top-[58px] right-3 h-[115px] w-[92px] object-contain object-bottom md:top-auto md:right-auto md:bottom-0 md:left-8 md:h-[175px] md:w-[140px]"
          />
          <div className="flex min-w-0 flex-col gap-1.5 md:flex-1">
            <p className="text-[11px] font-black tracking-[0.08em] text-[#FFC93C] uppercase md:text-xs">{footer.newsKicker}</p>
            <h2 id="footer-news" className="pr-[84px] text-[22px] leading-7 font-black md:pr-0 md:text-[28px] md:leading-[34px]">
              {forms.newsletter.title}
            </h2>
            <p className={`text-[15px] leading-[22px] md:text-base md:leading-6 ${MUTED}`}>{forms.newsletter.body}</p>
          </div>
          <div className="min-w-0 md:w-[470px] md:flex-none">
            <EmailForm kind="newsletter" variant="onDark" />
          </div>
        </section>

        <div className="grid gap-x-10 gap-y-7 md:grid-cols-4 md:gap-y-9 lg:grid-cols-[1.5fr_repeat(4,minmax(0,1fr))]">
          {/* Brand */}
          <div className="flex flex-col gap-3 md:col-span-4 lg:col-span-1">
            <Link href={localize(lang, '/')} className="flex min-h-11 items-center gap-2.5 self-start text-white no-underline">
              <Img src={images.logo.src} width={44} height={44} alt="" className="h-10 w-10 object-contain md:h-11 md:w-11" />
              <span className="text-[22px] font-black md:text-2xl">{site.name}</span>
            </Link>
            <p className={`text-[15px] leading-[22px] lg:max-w-[300px] ${MUTED}`}>{footer.tagline}</p>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href={nav.support.href}
                className="inline-flex h-11 items-center gap-2 self-start rounded-full border-[1.5px] border-[#FFC93C]/45 bg-[#FFC93C]/12 px-4 text-[15px] font-black text-[#FFC93C] no-underline hover:bg-[#FFC93C]/20 md:px-[18px]"
              >
                <Icon name="favorite" size={18} />
                {ui.nav.supportLong}
              </Link>
              {whatsappButton(footer.whatsappShort, 'inline-flex md:hidden')}
            </div>
          </div>

          {/* Link columns on wider screens. */}
          {footer.columns.map((col, i) => (
            <nav key={col.title} aria-label={col.title} className="hidden flex-col gap-1 md:flex">
              <h2 className={`mb-2 ${HEADING} ${MUTED}`}>{col.title}</h2>
              {col.links.map((l) => (
                <Link key={l.label} href={l.href} className="self-start py-1.5 text-base font-bold text-white no-underline hover:text-[#FFC93C] hover:underline">
                  {l.label}
                </Link>
              ))}
              {i === footer.columns.length - 1 ? whatsappButton(footer.whatsapp, 'mt-2 hidden md:inline-flex') : null}
            </nav>
          ))}

          {/* On a phone the same links fold into rows, so the footer stays short. */}
          <div className="border-t-[1.5px] border-[#33344D] md:hidden">
            {footer.columns.map((col) => (
              <details key={col.title} className="group border-b-[1.5px] border-[#33344D] open:pb-3.5">
                <summary className="flex min-h-14 cursor-pointer list-none items-center text-base font-black [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{col.title}</span>
                  <Icon name="expand_more" size={22} className={`transition-transform group-open:rotate-180 group-open:text-[#FFC93C] ${MUTED}`} />
                </summary>
                <nav aria-label={col.title} className="grid grid-cols-2 gap-2">
                  {col.links.map((l) => (
                    <Link key={l.label} href={l.href} className="flex min-h-11 items-center rounded-[14px] bg-[#25253B] px-3.5 text-[15px] font-extrabold text-white no-underline hover:bg-[#30304A]">
                      {l.label}
                    </Link>
                  ))}
                </nav>
              </details>
            ))}
          </div>
        </div>

        {/* Bottom row. On a phone the language switch and Back to top come first, the copyright under them. */}
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-5 md:border-t-[1.5px] md:border-[#33344D] md:pt-5">
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-sm ${MUTED}`}>
            <span>
              © {site.copyrightYear} {site.name}
              <span className="max-md:hidden">. {ui.footer.rights}</span>
            </span>
            {footer.legal.map((l) => (
              <Link key={l.label} href={l.href} className={`inline-flex min-h-11 items-center font-bold no-underline hover:text-white hover:underline md:min-h-0 ${MUTED}`}>
                {l.label}
              </Link>
            ))}
            {otherSocial.map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center font-bold no-underline hover:text-white hover:underline md:min-h-0 ${MUTED}`}>
                {s.label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2.5 max-md:order-first md:ml-auto">
            <FooterLanguage />
            <a
              href="#main"
              aria-label={footer.backToTop}
              className="ml-auto inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#33344D] px-3 text-sm font-extrabold text-white no-underline hover:bg-white/10 md:ml-0 md:px-4"
            >
              <span className="max-md:hidden" aria-hidden="true">
                {footer.backToTop}
              </span>
              <Icon name="arrow_upward" size={18} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
