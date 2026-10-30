import { LegalScreen } from '@/components/legal/LegalScreen';
import { TERMS } from '@/legal/documents';

export default function TermsScreen() {
  return <LegalScreen document={TERMS} />;
}
