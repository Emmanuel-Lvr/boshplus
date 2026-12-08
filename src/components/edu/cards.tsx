import { View } from 'react-native';

import { Col, IconBtn, KCard, KPill, Row, T, kp } from '@/components/kit';
import type { Book, Paper } from '@/edu/types';

import { Thumb } from './parts';

/** Says honestly how a book can be read. "FREE" appears only when the source lists the whole book as free to read. */
export function AccessPill({ access }: { access: Book['access'] }) {
  if (access === 'free') return <KPill label="FREE TO READ" tone="mint" icon="lock_open" />;
  if (access === 'borrow') return <KPill label="LIBRARY LOAN" tone="gold" icon="schedule" />;
  return <KPill label="DETAILS ONLY" tone="grey" />;
}

export function BookCard({ book, saved, onPress, onSave }: { book: Book; saved: boolean; onPress: () => void; onSave: () => void }) {
  const p = kp();
  const by = book.authors.slice(0, 2).join(', ') || 'Unknown author';
  return (
    <KCard tight flat onPress={onPress} accessibilityRole="button" accessibilityLabel={`${book.title}, by ${by}${book.year ? `, ${book.year}` : ''}. ${book.access === 'free' ? 'Free to read.' : book.access === 'borrow' ? 'Library loan.' : 'Details only.'}`}>
      <Row gap={12} top>
        <Thumb uri={book.cover} icon="menu_book" tone="orange" size={64} radius={10} />
        <Col gap={4} f1>
          <T w="800" numberOfLines={2}>
            {book.title}
          </T>
          <T k="sm" color={p.sub} numberOfLines={1}>
            {by}
            {book.year ? ` · ${book.year}` : ''}
          </T>
          <View style={{ flexDirection: 'row' }}>
            <AccessPill access={book.access} />
          </View>
        </Col>
        <IconBtn icon={saved ? 'bookmark_added' : 'bookmark_add'} label={saved ? `Remove ${book.title} from saved books` : `Save ${book.title}`} color={saved ? p.primary : p.mute} onPress={onSave} />
      </Row>
    </KCard>
  );
}

/** Says what the source itself reports about access. No pill at all when the source does not say. */
export function OpenAccessPill({ paper }: { paper: Paper }) {
  if (paper.openAccess === true) return <KPill label="OPEN ACCESS" tone="mint" icon="lock_open" />;
  if (paper.openAccess === false) return <KPill label="MAY NEED PAYMENT" tone="grey" icon="lock" />;
  return null;
}

export function PaperCard({ paper, saved, onPress, onSave }: { paper: Paper; saved: boolean; onPress: () => void; onSave: () => void }) {
  const p = kp();
  const by = paper.authors.length > 3 ? `${paper.authors.slice(0, 3).join(', ')} and others` : paper.authors.join(', ') || 'Unknown authors';
  return (
    <KCard tight flat onPress={onPress} accessibilityRole="button" accessibilityLabel={`${paper.title}. ${by}${paper.year ? `, ${paper.year}` : ''}.${paper.openAccess === true ? ' Open access.' : ''}`}>
      <Row gap={10} top>
        <Col gap={4} f1>
          <T w="800" numberOfLines={3}>
            {paper.title}
          </T>
          <T k="sm" color={p.sub} numberOfLines={2}>
            {by}
          </T>
          <T k="sm" size={12} lh={16} color={p.mute} numberOfLines={1}>
            {[paper.year, paper.venue, paper.citations !== null ? `cited ${paper.citations} times` : null].filter(Boolean).join(' · ')}
          </T>
          <View style={{ flexDirection: 'row' }}>
            <OpenAccessPill paper={paper} />
          </View>
        </Col>
        <IconBtn icon={saved ? 'bookmark_added' : 'bookmark_add'} label={saved ? 'Remove this paper from saved papers' : 'Save this paper'} color={saved ? p.primary : p.mute} onPress={onSave} />
      </Row>
    </KCard>
  );
}
