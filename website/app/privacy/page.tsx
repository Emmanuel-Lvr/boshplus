import type { Metadata } from 'next';

import { LegalPage } from '@/components/legal/LegalPage';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { privacy } from '@/content';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'What BoshPlus collects, why, who receives it, and the choices you have. In plain words.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <SiteFrame>
      <LegalPage doc={privacy} kind="privacy" />
    </SiteFrame>
  );
}
