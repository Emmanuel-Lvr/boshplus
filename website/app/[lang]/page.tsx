import { SiteFrame } from '@/components/layout/SiteFrame';
import { AiTutor } from '@/components/sections/AiTutor';
import { BlogPreview } from '@/components/sections/BlogPreview';
import { CtaBanner } from '@/components/sections/CtaBanner';
import { Faq } from '@/components/sections/Faq';
import { Features } from '@/components/sections/Features';
import { Gamification } from '@/components/sections/Gamification';
import { Hero } from '@/components/sections/Hero';
import { Pricing } from '@/components/sections/Pricing';
import { Showcase } from '@/components/sections/Showcase';
import { Stats } from '@/components/sections/Stats';
import { SubjectsMarquee } from '@/components/sections/SubjectsMarquee';
import { SupportSection } from '@/components/sections/SupportSection';
import { Testimonials } from '@/components/sections/Testimonials';
import { WhyBoshPlus } from '@/components/sections/WhyBoshPlus';
import { firstPaintScript } from '@/lib/first-paint';
import { dict } from '@/lib/dict';
import { appJsonLd, faqJsonLd, ldJson } from '@/lib/jsonld';

export default async function HomePage() {
  const d = await dict();
  return (
    <SiteFrame getAppBar>
      {/* Before the sections are parsed: lets the first paint skip everything below the fold (lib/first-paint.ts). */}
      <script dangerouslySetInnerHTML={{ __html: firstPaintScript }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(appJsonLd(d)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqJsonLd(d)) }} />
      <Hero />
      <SubjectsMarquee />
      <Features />
      <AiTutor />
      <Showcase />
      <Gamification />
      <WhyBoshPlus />
      <Stats />
      <Pricing />
      <SupportSection />
      <Testimonials />
      <BlogPreview />
      <Faq />
      <CtaBanner />
    </SiteFrame>
  );
}
