import { Button } from '@/components/ui/Button';
import { Img } from '@/components/ui/Img';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

/** "Even more in the app": the bottom of every tools page. */
export async function AppCta() {
  const { tools, images, lang } = await dict();
  return (
    <section data-reveal className="px-3 pb-6 sm:px-8">
      <div className="on-dark relative flex flex-wrap items-center gap-6 overflow-hidden rounded-[28px] bg-hero p-6 text-white shadow-[0_6px_0_var(--bp-hero-edge)] sm:p-10">
        <span data-ollie className="shrink-0">
          <Img src={images.mascot.coding.src} width={160} height={150} alt="" sizes="160px" className="h-auto w-[120px] sm:w-[160px]" />
        </span>
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
          <h2 className="text-2xl font-black">{tools.moreInApp.title}</h2>
          <p className="max-w-[34em] text-[15px] leading-[22px] font-semibold text-[#D9DDFB]">{tools.moreInApp.body}</p>
        </div>
        <Button href={localize(lang, '/#download')} variant="premium" icon="download">
          {tools.moreInApp.cta}
        </Button>
      </div>
    </section>
  );
}
