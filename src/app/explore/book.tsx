import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { AccessPill } from '@/components/edu/cards';
import { BlockSkeleton, Empty, ExploreScreen, SourceLine, Thumb, openLink } from '@/components/edu/parts';
import { Btn, Chip, Col, IconBtn, Note, Row, Sect, T, kp } from '@/components/kit';
import { parseBook, readerAllows } from '@/edu/links';
import { isBookSaved, useEduStore } from '@/edu/store';
import { useEdu } from '@/edu/useEdu';

/** One book: cover, authors, description, how it can be read, and a Read button when the whole book is free. */
export default function BookScreen() {
  const router = useRouter();
  const p = kp();
  const params = useLocalSearchParams<{ book?: string }>();
  const book = parseBook(params.book);
  const saved = useEduStore((s) => s.books);
  const toggleBook = useEduStore((s) => s.toggleBook);
  const work = useEdu<{ description: string; subjects: string[] }>(book && book.source === 'openlibrary' ? 'openLibrary.work' : null, { id: book?.id ?? '' });

  if (!book) {
    return (
      <ExploreScreen title="Book">
        <Empty icon="menu_book" title="This book could not be opened" body="Go back and choose it from the list again." />
      </ExploreScreen>
    );
  }
  const isSaved = isBookSaved(saved, book);
  const description = book.description || work.data?.description || '';
  const subjects = work.data?.subjects ?? [];
  const canRead = book.access === 'free' && readerAllows(book.readUrl);
  const sourceName = book.source === 'gutenberg' ? 'Project Gutenberg' : 'Open Library';

  return (
    <ExploreScreen title="Book" right={<IconBtn icon={isSaved ? 'bookmark_added' : 'bookmark_add'} label={isSaved ? 'Remove from saved books' : 'Save this book'} color={isSaved ? p.primary : undefined} onPress={() => toggleBook(book)} />}>
      <Row gap={14} top>
        <Thumb uri={book.cover} icon="menu_book" tone="orange" size={104} radius={12} />
        <Col gap={6} f1>
          <T k="h2" accessibilityRole="header">
            {book.title}
          </T>
          <T k="b" color={p.sub}>
            {book.authors.join(', ') || 'Unknown author'}
          </T>
          <T k="sm" color={p.mute}>
            {[book.year ? `First published ${book.year}` : null, book.publisher || null].filter(Boolean).join(' · ')}
          </T>
          <View style={{ flexDirection: 'row' }}>
            <AccessPill access={book.access} />
          </View>
        </Col>
      </Row>

      {canRead ? <Btn icon="auto_stories" label="Read this book" onPress={() => router.push({ pathname: '/explore/reader', params: { url: book.readUrl ?? '', title: book.title, source: sourceName } } as never)} /> : null}
      {book.access === 'borrow' ? <Note icon="schedule">This book is a library loan on Open Library: you need a free Open Library account to borrow it there. It is not free to keep.</Note> : null}
      {book.access === 'info' ? <Note icon="info">Only the details of this book are available here. The book itself is not offered free by this source.</Note> : null}
      <Btn tone="soft" trailingIcon="open_in_new" label={`See it on ${sourceName}`} onPress={() => openLink(book.url)} />

      {book.source === 'openlibrary' && work.status === 'loading' ? <BlockSkeleton lines={4} /> : null}
      {description ? (
        <Col gap={8}>
          <Sect title="About this book" />
          <T k="b" selectable>
            {description}
          </T>
        </Col>
      ) : null}
      {subjects.length > 0 ? (
        <Col gap={8}>
          <Sect title="Subjects" />
          <Row gap={8} wrap>
            {subjects.slice(0, 10).map((subject) => (
              <Chip key={subject} label={subject} />
            ))}
          </Row>
        </Col>
      ) : null}
      <SourceLine source={book.source === 'gutenberg' ? { name: 'Project Gutenberg, through Gutendex', url: book.url, licence: 'Public domain in the United States' } : (work.source ?? { name: 'Open Library', url: book.url, licence: 'Catalogue data: CC0' })} />
    </ExploreScreen>
  );
}
