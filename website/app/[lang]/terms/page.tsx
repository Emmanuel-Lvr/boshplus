import type { Metadata } from 'next';

import { LegalPage } from '@/components/legal/LegalPage';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { currentLang, dict } from '@/lib/dict';
import { alternatesFor } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.terms.title, description: meta.terms.description, alternates: alternatesFor(await currentLang(), '/terms') };
}

export default async function TermsPage() {
  const { terms } = await dict();
  return (
    <SiteFrame>
      <LegalPage doc={terms} kind="terms" />
    </SiteFrame>
  );
}
