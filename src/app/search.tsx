import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import { images } from "@/assets";
import {
  Chip,
  Col,
  Hdr,
  Ico,
  IconBtn,
  K,
  KCard,
  List,
  Ms,
  Row,
  RowI,
  SearchBox,
  T,
  kp,
  type Tone,
} from "@/components/kit";
import { Screen } from "@/components/layout/Screen";
import { searchEverything } from "@/content/search";
import { thumbnailUrl } from "@/content/videos";
import { useT } from "@/i18n";
import { openTutorWith } from "@/lib/tutor-handoff";
import { useAcademicPath } from "@/store/academic";
import { useUserStore } from "@/store/user";

type Show = "all" | "lessons" | "topics" | "videos";

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Col gap={8}>
      <T k="tag" color={kp().sub}>
        {title}
      </T>
      <List>{children}</List>
    </Col>
  );
}

/** The title with the part that matches the search marked in yellow. */
function Marked({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <T w="800" color="#14142B" style={{ backgroundColor: "#FFE9A8" }}>
        {text.slice(at, at + q.length)}
      </T>
      {text.slice(at + q.length)}
    </>
  );
}

function Item({
  last,
  icon,
  tone,
  fill,
  title,
  query,
  detail,
  onPress,
  thumb,
  right,
}: {
  last: boolean;
  icon: string;
  tone?: Tone;
  fill?: "mint" | "blue";
  title: string;
  query: string;
  detail?: string;
  onPress: () => void;
  thumb?: string;
  right?: React.ReactNode;
}) {
  const p = kp();
  return (
    <RowI
      last={last}
      onPress={onPress}
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
    >
      {thumb ? (
        <Image
          source={{ uri: thumb }}
          contentFit="cover"
          style={{ width: 64, height: 36, borderRadius: 8 }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Ico
          size="sm"
          fill={fill}
          tone={fill ? undefined : tone}
          icon={icon}
          iconFill={!!fill}
        />
      )}
      <Col f1>
        <T w="800" numberOfLines={2}>
          <Marked text={title} query={query} />
        </T>
        {detail ? (
          <T k="sm" color={p.sub} numberOfLines={2}>
            {detail}
          </T>
        ) : null}
      </Col>
      {right ?? <Ms name="chevron_right" color={p.mute} />}
    </RowI>
  );
}

/** One search box for lessons (by title or by what they teach), topics (units) and the videos that go with lessons. */
export default function SearchScreen() {
  const router = useRouter();
  const t = useT();
  const path = useAcademicPath();
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchEverything(query, path), [query, path]);
  const typed = query.trim().length > 0;
  const total =
    results.lessons.length + results.units.length + results.videos.length;
  const openLesson = (id: string) =>
    router.push({ pathname: "/lesson", params: { id } });

  const [show, setShow] = useState<Show>("all");
  const p = kp();
  const lessonsDone = useUserStore((st) => st.lessonsDone);
  const done = useMemo(() => new Set(lessonsDone), [lessonsDone]);
  const counts = {
    all: total,
    lessons: results.lessons.length,
    topics: results.units.length,
    videos: results.videos.length,
  };
  const label = (k: Show) =>
    `${k === "all" ? t("exams.sourceAll") : t(`search.${k}`)}${typed ? ` · ${counts[k]}` : ""}`;
  return (
    <Screen tabBar={false} bottomPad={32}>
      <Hdr
        inset={false}
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
        style={{ paddingRight: 16 }}
      >
        <SearchBox
          value={query}
          onChangeText={setQuery}
          autoFocus
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          maxLength={80}
          accessibilityLabel={t("search.title")}
          placeholder={t("search.placeholder")}
          style={{ flex: 1, height: 44 }}
          right={
            typed ? (
              <IconBtn
                icon="close"
                label={t("search.clear")}
                onPress={() => setQuery("")}
                size={20}
              />
            ) : undefined
          }
        />
      </Hdr>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 16 }}>
        {typed && total > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -16 }}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            {(["all", "lessons", "topics", "videos"] as const).map((k) => (
              <Chip
                key={k}
                label={label(k)}
                on={show === k}
                onPress={() => setShow(k)}
              />
            ))}
          </ScrollView>
        ) : null}

        {!typed ? (
          <T k="b" color={p.sub}>
            {t("search.hint")}
          </T>
        ) : total === 0 ? (
          <KCard flat>
            <T k="b" color={p.sub}>
              {t("search.none", { q: query.trim() })}
            </T>
          </KCard>
        ) : (
          <Col gap={16}>
            {results.lessons.length > 0 &&
            (show === "all" || show === "lessons") ? (
              <Group title={t("search.lessons")}>
                {results.lessons.map((h, i, all) => {
                  const finished = done.has(h.ref.lesson.id);
                  return (
                    <Item
                      key={h.ref.lesson.id}
                      last={i === all.length - 1}
                      icon={finished ? "check" : "play_arrow"}
                      fill={finished ? "mint" : "blue"}
                      query={query}
                      title={h.ref.lesson.title}
                      detail={
                        h.snippet ??
                        `${h.ref.course.subject} · ${h.ref.unit.title}${finished ? ` · ${t("search.done")}` : ""}`
                      }
                      onPress={() => openLesson(h.ref.lesson.id)}
                    />
                  );
                })}
              </Group>
            ) : null}
            {results.units.length > 0 &&
            (show === "all" || show === "topics") ? (
              <Group title={t("search.topics")}>
                {results.units.map((u, i, all) => (
                  <Item
                    key={u.unitId}
                    last={i === all.length - 1}
                    icon="category"
                    tone="blue"
                    query={query}
                    title={u.title}
                    detail={`${u.courseSubject} · ${t("search.lessonsCount", { n: u.lessonCount })}`}
                    onPress={() =>
                      router.push({
                        pathname: "/learn",
                        params: { unit: u.unitId },
                      } as never)
                    }
                  />
                ))}
              </Group>
            ) : null}
            {results.videos.length > 0 &&
            (show === "all" || show === "videos") ? (
              <Group title={t("search.videos")}>
                {results.videos.map((v, i, all) => (
                  <Item
                    key={`${v.lesson.lesson.id}-${v.youtubeId}`}
                    last={i === all.length - 1}
                    icon="smart_display"
                    tone="rose"
                    thumb={thumbnailUrl(v.youtubeId)}
                    query={query}
                    title={v.title}
                    detail={t("search.watch", {
                      lesson: v.lesson.lesson.title,
                    })}
                    onPress={() => openLesson(v.lesson.lesson.id)}
                  />
                ))}
              </Group>
            ) : null}
          </Col>
        )}
        {typed ? (
          <KCard
            tight
            bg={p.violetBg}
            borderColor={K.violet}
            lipColor={K.violet}
            onPress={() =>
              openTutorWith(t("search.askPrompt", { q: query.trim() }))
            }
            accessibilityRole="button"
            accessibilityLabel={t("search.askTitle")}
          >
            <Row gap={12}>
              <Image
                source={images.mascotAvatar}
                contentFit="contain"
                style={{ width: 44, height: 44 }}
                accessibilityIgnoresInvertColors
              />
              <Col f1>
                <T w="800" color={p.violetInk}>
                  {t("search.askTitle")}
                </T>
                <T k="sm" color={p.sub}>
                  {t("search.askBody", { q: query.trim() })}
                </T>
              </Col>
              <Ms name="arrow_forward" color={p.violetInk} />
            </Row>
          </KCard>
        ) : null}
      </View>
    </Screen>
  );
}
