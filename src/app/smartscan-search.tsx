import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";

import { images } from "@/assets";
import {
  Chip,
  Col,
  Hdr,
  IconBtn,
  K,
  KCard,
  KPill,
  List,
  Ms,
  Note,
  RowI,
  Row,
  SearchBox,
  Sect,
  Seg,
  T,
  kp,
} from "@/components/kit";
import { ScanState, StatusLine } from "@/components/smartscan/ScanParts";
import { useScanFavourites } from "@/smartscan/favourites";
import {
  plainMath,
  questionTitle,
  smartScanApi,
  SmartScanError,
  type SearchFilters,
  type SearchResult,
} from "@/smartscan/api";
import { useAcademicProfile } from "@/store/academic";

/** Highlights the words of the search in a line of text (case-insensitive, whole words and their beginnings). */
function Highlighted({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const re = new RegExp(
    `(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "ig",
  );
  return (
    <>
      {text.split(re).map((piece, i) =>
        i % 2 ? (
          <T
            key={i}
            w="800"
            color="#14142B"
            style={{ backgroundColor: "#FFE9A8" }}
          >
            {piece}
          </T>
        ) : (
          piece
        ),
      )}
    </>
  );
}

const stems = (q: string) =>
  q
    .toLowerCase()
    .split(/[^a-z0-9à-ÿ]+/i)
    .filter((w) => w.length >= 3)
    .map((w) => (w.length > 5 ? w.slice(0, w.length - 2) : w));

/**
 * Search every scanned question of the student's path, by meaning of the words ("integrate" finds "integration"), with
 * the paper, year and section of each. Opened from a paper, it can also search just that paper.
 */
export default function SmartScanSearchScreen() {
  const router = useRouter();
  const p = kp();
  const params = useLocalSearchParams<{ paper?: string; q?: string }>();
  const path = useAcademicProfile().path;
  const [text, setText] = useState(params.q ?? "");
  const [scope, setScope] = useState<"all" | "paper">(
    params.paper ? "paper" : "all",
  );
  const [year, setYear] = useState<number | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [counts, setCounts] = useState<{ paper: number; all: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const favourites = useScanFavourites((s) => s.items);
  const toggle = useScanFavourites((s) => s.toggle);
  const starred = new Set(favourites.map((f) => f.id));
  const seq = useRef(0);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) return;
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const filters: SearchFilters = {
          ...(scope === "paper" && params.paper ? { paper: params.paper } : {}),
          ...(year ? { year } : {}),
        };
        // Opened from a paper, the other tab's count comes too, so both tabs say how many they hold.
        const [r, other] = await Promise.all([
          smartScanApi.search(path, q, filters),
          params.paper
            ? smartScanApi.search(
                path,
                q,
                scope === "paper" ? {} : { paper: params.paper },
              )
            : Promise.resolve(null),
        ]);
        if (mine !== seq.current) return;
        setResult(r);
        setProblem(null);
        if (other)
          setCounts(
            scope === "paper"
              ? { paper: r.total, all: other.total }
              : { paper: other.total, all: r.total },
          );
      } catch (error) {
        if (mine === seq.current)
          setProblem(
            error instanceof SmartScanError
              ? error.message
              : "Search is not available right now.",
          );
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [text, scope, year, path, params.paper]);

  const back = () =>
    router.canGoBack() ? router.back() : router.navigate("/paper-library");
  const words = stems(text);
  const favList = favourites.length ? (
    <Col gap={10}>
      <Sect
        title="Your favourites"
        right={<T k="tag" color={p.sub}>{`${favourites.length} saved`}</T>}
      />
      <List>
        {favourites.slice(0, 30).map((f, i, all) => (
          <RowI
            key={f.id}
            last={i === all.length - 1}
            onPress={() =>
              router.push({
                pathname: "/smartscan-question",
                params: { id: String(f.id) },
              })
            }
            accessibilityLabel={`${f.paperTitle}. ${plainMath(f.text)}`}
          >
            <Ms name="star" color={K.gold} fill />
            <Col f1>
              <T w="800" numberOfLines={1}>
                {plainMath(f.text)}
              </T>
              <T k="sm" color={p.sub} numberOfLines={1}>
                {f.paperTitle} ·{" "}
                {f.number ? `Question ${f.number}` : "Question"}
              </T>
            </Col>
            <Ms name="chevron_right" color={p.mute} />
          </RowI>
        ))}
      </List>
    </Col>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <Hdr title="Find questions" onBack={back} backLabel="Back" />
      <ScrollView
        contentContainerStyle={{
          gap: 16,
          paddingHorizontal: 16,
          paddingBottom: 32,
          paddingTop: 4,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <SearchBox
          autoFocus
          value={text}
          onChangeText={(v) => setText(v.slice(0, 120))}
          placeholder="A topic, a word, a formula…"
          accessibilityLabel="Search questions"
          returnKeyType="search"
          right={
            text ? (
              <IconBtn
                icon="close"
                label="Clear search"
                onPress={() => setText("")}
                size={20}
              />
            ) : undefined
          }
        />
        {params.paper ? (
          <Seg
            accessibilityLabel="Where to search"
            value={scope}
            onChange={setScope}
            items={(["paper", "all"] as const).map((s) => {
              const n =
                counts && text.trim().length >= 2
                  ? s === "paper"
                    ? counts.paper
                    : counts.all
                  : null;
              return {
                key: s,
                label: `${s === "paper" ? "This paper" : "All papers"}${n !== null ? ` · ${n}` : ""}`,
              };
            })}
          />
        ) : null}

        {result && text.trim().length >= 2 && result.years.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -16 }}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
            accessibilityLabel="Year"
          >
            {[null, ...result.years.slice().reverse()].map((y) => (
              <Chip
                key={y ?? "any"}
                label={y ? String(y) : "Any year"}
                on={y === year}
                onPress={() => setYear(y)}
              />
            ))}
          </ScrollView>
        ) : null}

        {result &&
        text.trim().length >= 2 &&
        !year &&
        result.years.length >= 3 ? (
          <KCard flat bg={p.hero} borderColor={p.hero}>
            <Row gap={10}>
              <Ms name="repeat" color={K.gold} />
              <Col f1>
                <T w="900" color="#ffffff">
                  Came up in {result.years.length} different years
                </T>
                <T k="sm" color={p.heroSub}>
                  {result.years[0]}–{result.years[result.years.length - 1]}, in{" "}
                  {result.papers} scanned paper{result.papers === 1 ? "" : "s"}
                </T>
              </Col>
            </Row>
          </KCard>
        ) : null}

        {busy && !result ? <ActivityIndicator color={p.primary} /> : null}
        {problem ? (
          <ScanState
            image={images.offline}
            title="Search is not available"
            body={problem}
          />
        ) : null}

        {!text.trim() && !problem
          ? (favList ?? (
              <ScanState
                image={images.reading}
                title="Search past questions"
                body="Type a topic such as photosynthesis, integration or marketing. Words are matched in any form, across every scanned paper of your level."
              />
            ))
          : null}

        {result && text.trim().length >= 2 ? (
          result.total === 0 ? (
            <ScanState
              image={images.thinking}
              title="No questions found"
              body="Try another word, or search all papers. Only papers that were scanned with SmartScan can be searched."
            />
          ) : (
            <Col gap={10}>
              <Sect
                title="Treasure Found"
                right={
                  <T
                    k="tag"
                    color={p.sub}
                    accessibilityLiveRegion="polite"
                  >{`${result.total} QUESTION${result.total === 1 ? "" : "S"} · BEST MATCH FIRST`}</T>
                }
              />
              {result.items.map((h) => (
                <KCard
                  key={h.question.id}
                  tight
                  onPress={() =>
                    router.push({
                      pathname: "/smartscan-question",
                      params: { id: String(h.question.id), paper: h.paper.id },
                    })
                  }
                  accessibilityLabel={`${h.paper.subject ?? ""} ${h.paper.year ?? ""} ${questionTitle(h.question)}. ${plainMath(h.question.text)}`}
                  style={{ gap: 8 }}
                >
                  <Row gap={6} wrap>
                    <KPill
                      tone="blue"
                      label={[
                        h.paper.paperNumber
                          ? `Paper ${h.paper.paperNumber}`
                          : h.paper.subject,
                        h.paper.year,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      upper
                      style={{ maxWidth: "60%" }}
                    />
                    <KPill
                      label={questionTitle(h.question).replace(
                        "Question ",
                        "Q",
                      )}
                    />
                    {h.question.section ? (
                      <KPill label={`Section ${h.question.section}`} />
                    ) : null}
                    <View style={{ flex: 1 }} />
                    {h.question.marks !== null ? (
                      <T k="tag" color={p.sub}>
                        {h.question.marks} marks
                      </T>
                    ) : null}
                    <IconBtn
                      icon="star"
                      fill={starred.has(h.question.id)}
                      color={starred.has(h.question.id) ? K.gold : p.mute}
                      size={20}
                      label={
                        starred.has(h.question.id)
                          ? "Remove from favourites"
                          : "Add to favourites"
                      }
                      onPress={() =>
                        toggle({
                          id: h.question.id,
                          paperId: h.paper.id,
                          paperTitle: h.paper.title,
                          number: h.question.number,
                          text: h.question.text,
                        })
                      }
                    />
                  </Row>
                  <T w="700" numberOfLines={4}>
                    <Highlighted
                      text={plainMath(
                        [
                          h.question.text,
                          ...h.question.parts.map(
                            (pt) => `(${pt.label}) ${pt.text}`,
                          ),
                        ].join(" "),
                      )}
                      words={words}
                    />
                  </T>
                  <StatusLine status={h.question.status} />
                </KCard>
              ))}
              {result.total > result.items.length ? (
                <T k="sm" center color={p.sub}>
                  Showing the best {result.items.length} of {result.total}. Add
                  a word or pick a year to narrow it down.
                </T>
              ) : null}
            </Col>
          )
        ) : null}
        {text.trim().length >= 2 && result && favList ? favList : null}
        <Note icon="info" iconColor={p.primary}>
          I search every paper of your level that was scanned with SmartScan.
          When more papers are scanned, more questions turn up.
        </Note>
      </ScrollView>
    </View>
  );
}
