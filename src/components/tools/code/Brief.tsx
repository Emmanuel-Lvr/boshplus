import { T } from '@/components/kit';

/** What a task asks, with the function it names (`sum_to(n)`) standing out. */
export function Brief({ text, lines }: { text: string; lines?: number }) {
  return (
    <T size={17} lh={25} w="700" numberOfLines={lines}>
      {text.split(/([A-Za-z_]\w*\([^()]*\))/).map((part, i) =>
        i % 2 === 1 ? (
          <T key={i} size={17} lh={25} w="900">
            {part}
          </T>
        ) : (
          part
        ),
      )}
    </T>
  );
}
