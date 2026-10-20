import type { Metadata } from 'next';

import { LegalPage } from '@/components/legal/LegalPage';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { terms } from '@/content';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'The rules for using BoshPlus and this website, including donations.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <SiteFrame>
      <LegalPage doc={terms} kind="terms" />
    </SiteFrame>
  );
}
