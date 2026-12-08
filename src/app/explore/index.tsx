import { useRouter } from 'expo-router';

import { ExploreScreen } from '@/components/edu/parts';
import { Col, Ico, KCard, Ms, Note, Rise, Row, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { EXPLORE_SECTIONS } from '@/edu/sections';

/** The Explore hub: the eight sections, each one tap away. */

/** Each Explore section's illustrated icon (components/ui/ArtIcon). */
const SECTION_ART: Record<string, ArtName | undefined> = {
  knowledge: 'explore',
  library: 'explore-library',
  research: 'explore-research',
  dictionary: 'explore-dictionary',
  maths: 'explore-maths',
  quiz: 'explore-quiz',
  world: 'explore-world',
  science: 'explore-science',
};
export default function ExploreHub() {
  const router = useRouter();
  const p = kp();
  return (
    <ExploreScreen title="Explore">
      <T k="b" color={p.sub}>
        Look things up, read, and test yourself. Everything here comes from free, open sources, and each page says which.
      </T>
      <Col gap={12}>
        {EXPLORE_SECTIONS.map((section, i) => (
          <Rise key={section.id} delay={Math.min(i, 6) * 40}>
            <KCard tight onPress={() => router.push(section.href as never)} accessibilityRole="button" accessibilityLabel={`${section.title}. ${section.detail}`}>
              <Row gap={12}>
                {SECTION_ART[section.id] ? <ArtIcon name={SECTION_ART[section.id]!} size={56} /> : <Ico icon={section.icon} tone={section.tone} size="lg" />}
                <Col gap={2} f1>
                  <T k="h3">{section.title}</T>
                  <T k="sm" color={p.sub}>
                    {section.detail}
                  </T>
                  <T k="sm" size={12} lh={16} color={p.mute}>
                    {section.sources}
                  </T>
                </Col>
                <Ms name="chevron_right" size={24} color={p.mute} />
              </Row>
            </KCard>
          </Rise>
        ))}
      </Col>
      <Note icon="verified_user">These pages are for general learning. They are not the official syllabus, and the quizzes here are not examination questions.</Note>
    </ExploreScreen>
  );
}
