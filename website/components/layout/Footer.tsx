import Link from 'next/link';

import { EmailForm } from '@/components/forms/EmailForm';
import { Img } from '@/components/ui/Img';
import { WhatsAppLogo } from '@/components/ui/WhatsAppLogo';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

export async function Footer() {
  const { footer, forms, images, site, ui, lang } = await dict();
  return (
    <footer className="flex flex-col gap-10 border-t-[1.5px] border-line px-4 pt-12 pb-7 sm:px-14">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex max-w-sm flex-col gap-3">
          <Link href={localize(lang, '/')} className="flex items-center gap-2.5 text-ink no-underline">
            <Img src={images.logo.src} width={48} height={48} alt="" className="h-12 w-12 object-contain" />
            <span className="text-2xl font-black">
              Bosh<span className="text-primary">Plus</span>
            </span>
          </Link>
          <p className="text-[15px] leading-[22px] font-semibold text-ink-muted">{site.tagline}</p>
        </div>
        <div className="flex flex-col items-start gap-3">
          <span className="label text-ink-muted">{footer.follow}</span>
          <ul className="flex flex-wrap gap-2">
            {site.social.map((s) => (
              <li key={s.label}>
                {/* Until the account exists its address is a "[…]" placeholder: show it as coming soon, not as a broken link. */}
                {s.href.startsWith('[') ? (
                  <span className="inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-line px-4 text-sm font-extrabold text-ink-muted">
                    {s.label}
                    <span className="label !text-[10px]">{ui.footer.soon}</span>
                  </span>
                ) : (
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tactile-sm inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-4 text-sm font-extrabold text-ink no-underline hover:bg-tint"
                  >
                    {s.href.includes('wa.me') || s.href.includes('whatsapp.com') ? <WhatsAppLogo size={18} className="text-[#25D366]" /> : null}
                    {s.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <nav aria-label={ui.footer.nav} className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {footer.columns.map((col) => (
            <div key={col.title} className="flex flex-col gap-1">
              <h2 className="mb-1 text-[15px] font-black text-ink">{col.title}</h2>
              {col.links.map((l) => (
                <Link key={l.label} href={l.href} className="py-1.5 text-[15px] font-semibold text-ink-muted no-underline hover:text-ink max-lg:flex max-lg:min-h-11 max-lg:items-center">
                  {l.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="flex flex-col gap-3 rounded-card border-[1.5px] border-line bg-tint p-6">
          <h2 className="text-lg font-extrabold text-ink">{forms.newsletter.title}</h2>
          <p className="text-sm leading-5 font-semibold text-ink-muted">{forms.newsletter.body}</p>
          <EmailForm kind="newsletter" variant="inline" />
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-3 border-t-[1.5px] border-line pt-5 text-[13px] font-semibold text-ink-muted">
        <span>
          © {site.copyrightYear} {site.name}. {ui.footer.rights}
        </span>
        <span>{footer.madeWith}</span>
      </div>
    </footer>
  );
}
