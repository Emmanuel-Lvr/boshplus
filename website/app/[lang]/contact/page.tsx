import type { Metadata } from 'next';
import Link from 'next/link';

import { ContactForm } from '@/components/forms/ContactForm';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { currentLang, dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { FeatureIcon } from '@/components/ui/FeatureIcon';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.contact.title, description: meta.contact.description, alternates: alternatesFor(await currentLang(), '/contact') };
}

/** /contact: the team's email addresses, the contact form, and shortcuts to the help centre and the schools page. */
export default async function ContactPage() {
  const { pages, images, lang, site } = await dict();
  const p = pages.contact;
  return (
    <SiteFrame>
      <ToolHeader crumbs={[]} pill={p.pill} icon="mail" tone="primary" title={p.title} intro={p.intro} art={images.mascot.mail} artOnPhones={false} />
      <div data-reveal-group className="grid items-start gap-8 px-4 py-12 sm:px-14 lg:grid-cols-[1fr_1.3fr]">
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-3">
            {p.channels.map((c) => {
              const address = site.contact[c.key];
              // An address still written as "[…]" is a placeholder: shown as text, not as a broken mailto link.
              const real = !address.startsWith('[');
              return (
                <li key={c.key} className="flex items-center gap-3.5 rounded-card border-[1.5px] border-line bg-card p-4">
                  <FeatureIcon icon={c.icon} title={c.title} tone="primary" size={44} iconSize={22} fill={false} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[15px] font-extrabold text-ink">{c.title}</span>
                    {real ? (
                      <a href={`mailto:${address}`} className="truncate text-[15px] font-bold text-primary">
                        {address}
                      </a>
                    ) : (
                      <span className="truncate text-[15px] font-semibold text-ink-muted">{address}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <Card tone="xp" tinted className="flex flex-col gap-2 p-5">
            <h2 className="text-lg font-extrabold text-ink">{p.helpTitle}</h2>
            <p className="text-[15px] font-medium text-ink-muted">{p.helpBody}</p>
            <Link href={localize(lang, '/help')} className="inline-flex items-center gap-1 self-start text-[15px] font-extrabold text-primary no-underline hover:underline">
              {p.helpCta}
              <Icon name="arrow_forward" size={18} />
            </Link>
          </Card>
          <Link href={localize(lang, '/schools')} className="inline-flex items-center gap-1.5 self-start text-[15px] font-extrabold text-ink no-underline hover:underline">
            <Icon name="school" size={20} className="text-primary" />
            {p.schoolsTitle} <span className="text-primary">{p.schoolsCta}</span>
          </Link>
        </div>
        <section aria-labelledby="contact-form" className="flex flex-col gap-5 rounded-[28px] border-[1.5px] border-line bg-card p-6 sm:p-9">
          <div className="flex flex-col gap-1.5">
            <h2 id="contact-form" className="text-[26px] leading-8 font-black text-ink">
              {p.formTitle}
            </h2>
            <p className="text-[15px] font-semibold text-ink-muted">{p.formBody}</p>
          </div>
          <ContactForm />
        </section>
      </div>
    </SiteFrame>
  );
}
