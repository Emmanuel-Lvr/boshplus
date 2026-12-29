import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Alert, Pressable, View } from "react-native";

import { isLoginExpired } from "@/auth/reauth";
import { showMoment } from "@/components/moments/host";
import { useMayPlay } from "@/components/moments/kit";
import { images } from "@/assets";
import {
  ForumProblem,
  PostSkeleton,
  useReauth,
} from "@/components/community/parts";
import {
  Btn,
  Col,
  Hdr,
  Ico,
  IconBtn,
  K,
  KCard,
  LinkBtn,
  List,
  Rise,
  Row,
  T,
  kp,
  type Tone,
} from "@/components/kit";
import { Screen } from "@/components/layout/Screen";
import { ArtIcon, hasArt, type ArtName } from "@/components/ui/ArtIcon";
import { timeAgo } from "@/community/format";
import { useT, type StringKey } from "@/i18n";
import { haptic } from "@/lib/haptics";
import {
  notificationText,
  type NotificationJson,
} from "@/notifications/present";
import { useInbox } from "@/notifications/useInbox";
import { remindersSupported } from "@/reminders";
import { Group } from "@/components/settings/SettingsParts";
import { PushAlertsRow } from "@/components/settings/PushAlertsRow";
import { RemindersRows } from "@/components/settings/RemindersRows";

const ICON: Record<NotificationJson["kind"], { name: string; tone: Tone }> = {
  reply: { name: "forum", tone: "mint" },
  answer: { name: "check_circle", tone: "violet" },
  like: { name: "thumb_up", tone: "mint" },
  announcement: { name: "campaign", tone: "gold" },
  badge: { name: "military_tech", tone: "violet" },
  goal: { name: "flag", tone: "mint" },
  league: { name: "trophy", tone: "gold" },
  invite: { name: "group", tone: "violet" },
};

/** Each kind's illustrated icon (a badge alert shows the badge's own picture instead). */
const ALERT_ART: Partial<Record<NotificationJson["kind"], ArtName>> = {
  reply: "alert-reply",
  answer: "alert-answer",
  like: "alert-like",
  announcement: "alert-announcement",
  goal: "alert-goal",
  league: "alert-league",
};

/** The inbox behind the bell on Home: replies to the student's questions, answers chosen, likes, and messages from BoshPlus. */
export default function NotificationsScreen() {
  const router = useRouter();
  const t = useT();
  const inbox = useInbox();
  const reauth = useReauth();
  const p = kp();

  const open = (n: NotificationJson) => {
    if (!n.read) inbox.markRead(n.id);
    if (n.postId)
      router.push({ pathname: "/discussion", params: { id: n.postId } });
    else if (n.kind === "badge") router.push("/profile");
    else if (n.kind === "goal") router.push("/study-time");
    else if (n.kind === "league")
      router.push({ pathname: "/community", params: { view: "league" } });
    else if (n.kind === "invite") router.push("/invite");
  };
  const confirmClear = () =>
    Alert.alert(t("notifications.clearTitle"), t("notifications.clearBody"), [
      { text: t("settings.cancel"), style: "cancel" },
      {
        text: t("notifications.clear"),
        style: "destructive",
        onPress: inbox.clear,
      },
    ]);

  const fresh = inbox.items.filter((n) => !n.read);
  // Reading them all: the alerts fold into the bell (canvas "BoshPlus more app moments", board 10).
  const mayPlay = useMayPlay();
  const markAll = () => {
    if (mayPlay && fresh.length > 0) {
      const items = fresh.slice(0, 3).map((n) => {
        const { title, detail } = notificationText(n, (key: StringKey, vars?: Record<string, string | number>) => t(key, vars));
        const art = n.kind === "badge" && hasArt(n.subject) ? n.subject : (ALERT_ART[n.kind] ?? null);
        return { art, title, detail };
      });
      showMoment({ kind: "inbox", props: { items, count: inbox.unreadHere } });
    }
    inbox.markAllRead();
  };
  const earlier = inbox.items.filter((n) => n.read);
  return (
    <Screen tabBar={false} bottomPad={32}>
      <Hdr
        inset={false}
        title={t("notifications.title")}
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
        right={
          inbox.status === "ready" && inbox.items.length > 0 ? (
            <LinkBtn
              label={t("notifications.markAll")}
              color={inbox.unreadHere === 0 ? p.mute : p.primary}
              onPress={inbox.unreadHere === 0 ? undefined : markAll}
            />
          ) : undefined
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        {inbox.status === "loading" ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}

        {inbox.status === "error" && inbox.error && isLoginExpired(inbox.error) ? (
          // Signed out: a calm invitation, not an error. Alerts live with the account, so they follow the student to any phone.
          <KCard style={{ alignItems: "center", gap: 10 }}>
            <ArtIcon name="icon-bell" size={88} />
            <T k="h2" center>
              {t("notifications.signInTitle")}
            </T>
            <T k="b" center color={p.sub}>
              {t("notifications.signInBody")}
            </T>
            <View style={{ alignSelf: "stretch" }}>
              <Btn icon="login" label={t("notifications.signIn")} onPress={reauth} />
            </View>
            <T k="sm" center color={p.sub}>
              {t("notifications.signInSafe")}
            </T>
          </KCard>
        ) : null}

        {inbox.status === "error" && inbox.error && !isLoginExpired(inbox.error) ? (
          <ForumProblem
            offline={inbox.error.status === 0}
            message={inbox.error.message}
            onRetry={inbox.reload}
          />
        ) : null}

        {inbox.status === "ready" && fresh.length > 0 ? (
          <Col gap={8}>
            <Row between>
              <T k="tag" color={p.sub}>
                {t("notifications.new")}
              </T>
              <View
                style={{
                  minWidth: 24,
                  height: 24,
                  borderRadius: 12,
                  paddingHorizontal: 6,
                  backgroundColor: K.rose,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <T k="tag" color="#3b0010">
                  {fresh.length}
                </T>
              </View>
            </Row>
            {fresh.map((n, i) => (
              <Rise key={n.id} delay={Math.min(i, 5) * 40}>
                <Item
                  n={n}
                  onOpen={() => open(n)}
                  onDelete={() => inbox.remove(n.id)}
                />
              </Rise>
            ))}
          </Col>
        ) : null}

        {inbox.status === "ready" && earlier.length > 0 ? (
          <Col gap={8}>
            {fresh.length > 0 ? (
              <T k="tag" color={p.sub}>
                {t("notifications.earlier")}
              </T>
            ) : null}
            <Rise>
              <List>
                {earlier.map((n, i) => (
                  <Item
                    key={n.id}
                    plain
                    last={i === earlier.length - 1}
                    n={n}
                    onOpen={() => open(n)}
                    onDelete={() => inbox.remove(n.id)}
                  />
                ))}
              </List>
            </Rise>
          </Col>
        ) : null}

        {inbox.status === "ready" && inbox.items.length === 0 ? (
          <KCard style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Image source={images.reading} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
            <Col gap={2} f1>
            <T k="h3">{t("notifications.emptyTitle")}</T>
            <T k="sm" color={p.sub}>
              {t("notifications.emptyBody")}
            </T>
            </Col>
          </KCard>
        ) : null}

        {inbox.status === "ready" && inbox.hasMore ? (
          <Btn
            tone="soft"
            disabled={inbox.loadingMore}
            label={
              inbox.loadingMore
                ? t("forum.loading")
                : inbox.moreFailed
                  ? t("forum.moreFailed")
                  : t("forum.showMore")
            }
            onPress={() => void inbox.loadMore()}
          />
        ) : null}

        {inbox.status === "ready" && inbox.items.length > 0 ? (
          <View style={{ alignSelf: "center" }}>
            <Btn
              sm
              tone="ghost"
              icon="delete_sweep"
              label={t("notifications.clear")}
              onPress={confirmClear}
            />
          </View>
        ) : null}

        {/* The same switches as Settings › Alerts, so the two can never disagree. */}
        {remindersSupported ? (
          <>
            <RemindersRows />
            <Group label={t("settings.alertsCommunity")} index={1}>
              <PushAlertsRow />
            </Group>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

function Item({
  n,
  onOpen,
  onDelete,
  plain,
  last,
}: {
  n: NotificationJson;
  onOpen: () => void;
  onDelete: () => void;
  plain?: boolean;
  last?: boolean;
}) {
  const t = useT();
  const p = kp();
  const icon = ICON[n.kind];
  const { title, detail } = notificationText(
    n,
    (key: StringKey, vars?: Record<string, string | number>) => t(key, vars),
  );
  const body = (
    <Row gap={4} top>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${detail}`}
        accessibilityState={{ selected: !n.read }}
        onPress={onOpen}
        style={{
          flex: 1,
          flexDirection: "row",
          gap: 12,
          padding: 12,
          alignItems: "flex-start",
        }}
      >
        {n.kind === "badge" && hasArt(n.subject) ? (
          <ArtIcon name={n.subject} size={plain ? 36 : 44} />
        ) : ALERT_ART[n.kind] ? (
          <ArtIcon name={ALERT_ART[n.kind]!} size={plain ? 36 : 44} />
        ) : (
          <Ico
            size={plain ? "sm" : "md"}
            tone={icon.tone}
            icon={icon.name}
            iconSize={plain ? 20 : undefined}
          />
        )}
        <Col gap={2} f1>
          <T w={n.read ? "700" : "800"}>{title}</T>
          {detail ? (
            <T k="sm" color={p.sub} numberOfLines={2}>
              {detail}
            </T>
          ) : null}
          <T k="tag" color={p.mute}>
            {timeAgo(n.createdAt)}
          </T>
        </Col>
        {n.read ? null : (
          <View
            accessibilityLabel={t("notifications.unread")}
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: K.blue,
              marginTop: 6,
            }}
          />
        )}
      </Pressable>
      <IconBtn
        icon="close"
        size={18}
        color={p.mute}
        label={t("notifications.delete")}
        onPress={() => {
          haptic.tap();
          onDelete();
        }}
      />
    </Row>
  );
  if (plain)
    return (
      <View
        style={{ borderBottomWidth: last ? 0 : 1.5, borderBottomColor: p.line }}
      >
        {body}
      </View>
    );
  return (
    <KCard tight sel={!n.read} flat={n.read} style={{ padding: 0 }}>
      {body}
    </KCard>
  );
}
