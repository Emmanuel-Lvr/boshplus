import { useRouter } from 'expo-router';
import { useState } from 'react';

import { BookCard } from '@/components/edu/cards';
import { ChipRow, Empty, ExploreScreen, ListSkeleton, Problem, SourceLine, shortNumber } from '@/components/edu/parts';
import { Btn, Col, Note, SearchBox, Seg, T, kp } from '@/components/kit';
import { isBookSaved, useEduStore } from '@/edu/store';
import type { Book } from '@/edu/types';
import { useDebounced, useEduPages } from '@/edu/useEdu';

type Shelf = 'openlibrary' | 'gutenberg' | 'saved';
type Field = 'all' | 'title' | 'author' | 'subject' | 'isbn';
type Lang = 'any' | 'en' | 'fr';

/** Digital Library: search Open Library's catalogue or Project Gutenberg's free ebooks, and keep a shelf of saved books. */
export default function LibraryScreen() {
  const router = useRouter();
  const p = kp();
  const [shelf, setShelf] = useState<Shelf>('openlibrary');
  const [text, setText] = useState('');
  const [field, setField] = useState<Field>('all');
  const [lang, setLang] = useState<Lang>('any');
  const query = useDebounced(text.trim(), 500);
  const saved = useEduStore((s) => s.books);
  const toggleBook = useEduStore((s) => s.toggleBook);

  const searching = shelf !== 'saved' && query.length >= 2;
  const list = useEduPages<Book>(searching ? (shelf === 'gutenberg' ? 'gutendex.search' : 'openLibrary.search') : null, shelf === 'gutenberg' ? { q: query, lang } : { q: query, field });
  const open = (book: Book) => router.push({ pathname: '/explore/book', params: { book: JSON.stringify(book) } } as never);
  const card = (book: Book) => <BookCard key={`${book.source}:${book.id}`} book={book} saved={isBookSaved(saved, book)} onPress={() => open(book)} onSave={() => toggleBook(book)} />;

  return (
    <ExploreScreen title="Digital Library">
      <Seg
        value={shelf}
        onChange={(key) => setShelf(key as Shelf)}
        items={[
          { key: 'openlibrary', label: 'All books' },
          { key: 'gutenberg', label: 'Free ebooks' },
          { key: 'saved', label: `Saved${saved.length ? ` (${saved.length})` : ''}` },
        ]}
      />

      {shelf !== 'saved' ? (
        <>
          <SearchBox placeholder={shelf === 'gutenberg' ? 'Search free ebooks' : field === 'isbn' ? 'Type an ISBN' : 'Search books'} value={text} onChangeText={setText} autoCorrect={false} returnKeyType="search" keyboardType={shelf === 'openlibrary' && field === 'isbn' ? 'numbers-and-punctuation' : 'default'} />
          {shelf === 'openlibrary' ? (
            <ChipRow
              label="Search by"
              value={field}
              onChange={setField}
              items={[
                { key: 'all', label: 'Everything' },
                { key: 'title', label: 'Title' },
                { key: 'author', label: 'Author' },
                { key: 'subject', label: 'Subject' },
                { key: 'isbn', label: 'ISBN' },
              ]}
            />
          ) : (
            <ChipRow
              label="Language of the book"
              value={lang}
              onChange={setLang}
              items={[
                { key: 'any', label: 'Any language' },
                { key: 'en', label: 'English' },
                { key: 'fr', label: 'Français' },
              ]}
            />
          )}
        </>
      ) : null}

      {shelf === 'saved' ? (
        saved.length === 0 ? (
          <Empty icon="bookmarks" title="No saved books yet" body="Tap the bookmark on any book to keep it here. Saved books stay on this phone." />
        ) : (
          <Col gap={10}>{saved.map(card)}</Col>
        )
      ) : null}

      {shelf !== 'saved' && !searching ? (
        shelf === 'gutenberg' ? (
          <Note icon="auto_stories">Project Gutenberg holds older books whose copyright has ended in the United States. Every book here is free to read in full.</Note>
        ) : (
          <Note icon="local_library">Open Library lists millions of books. Most show details only. The ones marked FREE TO READ can be read in full, at no cost.</Note>
        )
      ) : null}
      {searching && list.status === 'loading' ? <ListSkeleton /> : null}
      {searching && list.status === 'error' && list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {searching && list.status === 'ready' && list.items.length === 0 ? <Empty icon="search_off" title="No book found" body="Check the spelling, or search by title or author only." /> : null}
      {searching && list.status === 'ready' && list.items.length > 0 ? (
        <Col gap={10}>
          {list.total ? (
            <T k="sm" color={p.sub}>
              {shortNumber(list.total)} {list.total === 1 ? 'book' : 'books'} found
            </T>
          ) : null}
          {list.items.map(card)}
          {list.moreFailed ? (
            <T k="sm" center color={p.sub}>
              The next page could not be loaded.
            </T>
          ) : null}
          {list.hasMore ? <Btn tone="soft" label={list.loadingMore ? 'Loading…' : list.moreFailed ? 'Try again' : 'Show more books'} disabled={list.loadingMore} onPress={list.loadMore} /> : null}
          <SourceLine source={list.source} />
        </Col>
      ) : null}
    </ExploreScreen>
  );
}
