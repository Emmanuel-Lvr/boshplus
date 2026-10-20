import { DonationCard } from '@/components/support/DonationCard';
import { OtherWays, SupportArt, SupportIntro, SupportNotes, WhereMoneyGoes } from '@/components/support/SupportBlocks';
import { Button } from '@/components/ui/Button';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

export async function SupportSection() {
  const { ui, lang } = await dict();
  return (
    <section id="support" aria-labelledby="support-title" className="flex flex-col gap-12 border-y-[1.5px] border-line bg-surface px-4 py-20 sm:px-14 sm:py-24">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div data-reveal className="flex flex-col gap-5">
          <SupportIntro titleId="support-title" />
          <SupportNotes />
          <SupportArt />
        </div>
        <div data-reveal>
          <DonationCard />
        </div>
      </div>
      <OtherWays />
      <WhereMoneyGoes />
      <div className="flex justify-center">
        <Button href={localize(lang, '/support')} variant="secondary" iconRight="arrow_forward">
          {ui.supportSection.more}
        </Button>
      </div>
    </section>
  );
}
