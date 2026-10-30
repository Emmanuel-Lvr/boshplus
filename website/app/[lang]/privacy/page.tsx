import type { Metadata } from 'next';

import { LegalPage } from '@/components/legal/LegalPage';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { currentLang, dict } from '@/lib/dict';
import { alternatesFor } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.privacy.title, description: meta.privacy.description, alternates: alternatesFor(await currentLang(), '/privacy') };
}

export default async function PrivacyPage() {
  const { privacy } = await dict();
  return (
    <SiteFrame>
      <LegalPage doc={privacy} kind="privacy" />
    </SiteFrame>
  );
}
