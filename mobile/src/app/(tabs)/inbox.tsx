import { Text, View } from "react-native";
import { Button, Card, Empty, ErrorText, IconBadge, Loading, Screen, Small, TopBar, type IconName } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { TX } from "@/lib/strings";
import { tashkentDay, tashkentTime, taxi } from "@/lib/taxi";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Icon and colour per kind of update (the kinds the API sends: backend/app/taxi/service.py). */
function look(kind: string): [IconName, string] {
  if (/confirmed|approved|accepted|completed/.test(kind)) return ["checkmark-circle", color.success];
  if (/cancel|reject|expired|suspended|declined/.test(kind)) return ["close-circle", color.error];
  if (/payment/.test(kind)) return ["wallet", color.warning];
  if (/started|arrival|request|offer/.test(kind)) return ["car-sport", color.primary];
  if (/support|complaint/.test(kind)) return ["chatbubbles", color.primary];
  return ["notifications", color.primary];
}

/** Notifications: every booking, trip, payment and support update, newest first. */
export default function Notifications() {
  const { t, lang, refreshUnread } = useApp();
  const { data, error, reload } = useLoad(taxi.notifications, 30_000);
  const action = useAction();
  return (
    <Screen>
      <TopBar title={t("notifications")} />
      <ErrorText error={error ?? action.error} />
      {!data ? (
        !error && <Loading />
      ) : data.items.length === 0 ? (
        <Empty text={t("noNotifications")} />
      ) : (
        <>
          {data.items.map((n) => {
            const [icon, tint] = look(n.kind);
            const key = `n.${n.kind}` as TxKey;
            return (
              <Card key={n.id} style={{ flexDirection: "row", gap: space.md, padding: space.md, alignItems: "flex-start" }}>
                <IconBadge name={icon} tint={tint} />
                <View style={{ flex: 1, gap: 2 }}>
                  {key in TX && <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "800" }]}>{t(key)}</Text>}
                  <Text style={[font.small, { color: color.text }, !n.read && { fontFamily: INTER.bold, fontWeight: "700" }]}>{n.text}</Text>
                  <Small>
                    {tashkentDay(n.created_at, lang)}, {tashkentTime(n.created_at)}
                  </Small>
                </View>
                {!n.read && <View accessibilityLabel="new" style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.primary, marginTop: 6 }} />}
              </Card>
            );
          })}
          {data.unread > 0 && (
            <Button
              kind="secondary"
              icon="checkmark-done"
              label={t("markAllRead")}
              busy={action.busy}
              onPress={async () => {
                await action.run(() => taxi.readNotifications());
                refreshUnread();
                reload();
              }}
            />
          )}
        </>
      )}
    </Screen>
  );
}
