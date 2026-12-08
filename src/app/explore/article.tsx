import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { BlockSkeleton, ExploreScreen, Problem, SourceLine, Thumb, openLink } from '@/components/edu/parts';
import { Btn, Col, KCard, Ms, Row, Sect, T, kp } from '@/components/kit';
import type { Article, Entity, MediaImage, TopicHit } from '@/edu/types';
import { useEdu } from '@/edu/useEdu';

/** One topic: Wikipedia's summary, what Wikidata says it is, free pictures from Wikimedia Commons, and related topics. */
export default function ArticleScreen() {
  const router = useRouter();
  const p = kp();
  const params = useLocalSearchParams<{ title?: string; lang?: string }>();
  const title = typeof params.title === 'string' ? params.title : '';
  const lang = params.lang === 'fr' ? 'fr' : 'en';
  const article = useEdu<Article>(title ? 'wikipedia.summary' : null, { title, lang });
  const related = useEdu<TopicHit[]>(title ? 'wikipedia.related' : null, { title, lang });
  const entity = useEdu<Entity[]>(title ? 'wikidata.search' : null, { q: title, lang });
  const pictures = useEdu<MediaImage[]>(title ? 'commons.images' : null, { q: title });
  const fact = entity.data?.find((e) => e.label.toLowerCase() === title.toLowerCase()) ?? null;

  return (
    <ExploreScreen title="Article">
      {article.status === 'loading' ? <BlockSkeleton lines={7} /> : null}
      {article.status === 'error' && article.error ? <Problem error={article.error} onRetry={article.reload} /> : null}
      {article.status === 'ready' && article.data ? (
        <Col gap={12}>
          {article.data.image ? <Image source={{ uri: article.data.image }} contentFit="cover" transition={150} accessibilityIgnoresInvertColors style={{ width: '100%', height: 190, borderRadius: 18, backgroundColor: p.track }} /> : null}
          <Col gap={4}>
            <T k="h1" accessibilityRole="header">
              {article.data.title}
            </T>
            {article.data.description ? (
              <T k="sm" color={p.sub}>
                {article.data.description}
              </T>
            ) : null}
          </Col>
          <T k="blg" selectable>
            {article.data.extract}
          </T>
          <Btn tone="soft" trailingIcon="open_in_new" label="Read the full article on Wikipedia" onPress={() => openLink(article.data?.url)} />
          <SourceLine source={article.source} note="text may be shortened" />
        </Col>
      ) : null}

      {fact && (fact.description || fact.id) ? (
        <KCard tight flat onPress={() => openLink(fact.url)} accessibilityRole="link" accessibilityLabel={`Wikidata: ${fact.label}. ${fact.description}`}>
          <Row gap={12}>
            <Ms name="hub" size={24} color={p.primary} />
            <Col gap={2} f1>
              <T k="tag" color={p.sub}>
                Wikidata · {fact.id}
              </T>
              <T k="b" w="700">
                {fact.description || fact.label}
              </T>
            </Col>
            <Ms name="open_in_new" size={18} color={p.mute} />
          </Row>
        </KCard>
      ) : null}

      {pictures.status === 'ready' && pictures.data && pictures.data.length > 0 ? (
        <Col gap={8}>
          <Sect title="Pictures" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
            {pictures.data.map((picture) => (
              <KCard key={picture.url} p0 flat style={{ width: 200 }} onPress={() => openLink(picture.url)} accessibilityRole="link" accessibilityLabel={`${picture.title}. By ${picture.author || 'unknown author'}. Licence ${picture.licence || 'see the picture page'}.`}>
                <Image source={{ uri: picture.thumb }} contentFit="cover" transition={150} accessibilityIgnoresInvertColors style={{ width: '100%', height: 130, backgroundColor: p.track }} />
                <View style={{ padding: 10, gap: 2 }}>
                  <T k="sm" w="700" numberOfLines={1}>
                    {picture.title}
                  </T>
                  <T k="sm" size={12} lh={16} color={p.mute} numberOfLines={2}>
                    {picture.author ? `${picture.author} · ` : ''}
                    {picture.licence || 'Licence on the picture page'}
                  </T>
                </View>
              </KCard>
            ))}
          </ScrollView>
          <SourceLine source={pictures.source} note="tap a picture for its author and licence" />
        </Col>
      ) : null}

      {related.status === 'ready' && related.data && related.data.length > 0 ? (
        <Col gap={8}>
          <Sect title="Related topics" />
          {related.data.map((hit) => (
            <KCard key={hit.title} tight flat onPress={() => router.push({ pathname: '/explore/article', params: { title: hit.title, lang } } as never)} accessibilityRole="button" accessibilityLabel={`${hit.title}. ${hit.description}`}>
              <Row gap={12}>
                <Thumb uri={hit.thumb} icon="article" size={44} />
                <Col gap={2} f1>
                  <T w="800">{hit.title}</T>
                  {hit.description ? (
                    <T k="sm" color={p.sub} numberOfLines={1}>
                      {hit.description}
                    </T>
                  ) : null}
                </Col>
              </Row>
            </KCard>
          ))}
        </Col>
      ) : null}
    </ExploreScreen>
  );
}
