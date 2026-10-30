import { LegalScreen } from '@/components/legal/LegalScreen';
import { PRIVACY } from '@/legal/documents';

export default function PrivacyScreen() {
  return <LegalScreen document={PRIVACY} />;
}
