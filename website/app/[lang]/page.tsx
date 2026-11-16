import { SiteFrame } from '@/components/layout/SiteFrame';
import { AiTutor } from '@/components/sections/AiTutor';
import { BlogPreview } from '@/components/sections/BlogPreview';
import { CtaBanner } from '@/components/sections/CtaBanner';
import { Faq } from '@/components/sections/Faq';
import { Features } from '@/components/sections/Features';
import { Gamification } from '@/components/sections/Gamification';
import { Hero } from '@/components/sections/Hero';
import { Pricing } from '@/components/sections/Pricing';
import { ReadinessTeaser } from '@/components/sections/ReadinessTeaser';
import { Showcase } from '@/components/sections/Showcase';
import { Stats } from '@/components/sections/Stats';
import { SubjectsMarquee } from '@/components/sections/SubjectsMarquee';
import { SupportSection } from '@/components/sections/SupportSection';
import { Testimonials } from '@/components/sections/Testimonials';
import { WhyBoshPlus } from '@/components/sections/WhyBoshPlus';
import { dict } from '@/lib/dict';
import { appJsonLd, faqJsonLd, ldJson } from '@/lib/jsonld';

export default async function HomePage() {
  const d = await dict();
  return (
    <SiteFrame getAppBar>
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
      <ReadinessTeaser />
      <Pricing />
      <Testimonials />
      <Faq />
      {/* Hidden until at least one real article exists: the posts are bracketed placeholders for now. */}
      {d.blog.posts.some((p) => !p.title.startsWith('[')) ? <BlogPreview /> : null}
      {/* Asking for donations comes after the product, proof and answers, just before the final call to action. */}
      <SupportSection />
      <CtaBanner />
    </SiteFrame>
  );
}
