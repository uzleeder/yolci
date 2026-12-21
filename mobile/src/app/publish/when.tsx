/**
 * Step 2: when the ride leaves.
 *
 * The design offers two departure rules here -- a fixed time, or waiting until every seat is
 * taken. Only the first is built: a trip has a `departs_at` and nothing that says "go when
 * full", and the passenger side shows that time as exact. Drawing the second card would be a
 * button that changes nothing, and showing a passenger an approximate time we never compute
 * would be worse. So the screen states the rule Yölçi actually keeps, and says plainly that the
 * other one is not there yet rather than leaving a driver to wonder where it went.
 */
import { router } from "expo-router";
import { View } from "react-native";
import { Button, Card, DateChips, H2, Note, Small, Steps, Tag, TimeField, validTime } from "@/components/ui";
import { useApp } from "@/lib/state";
import { setDraft, useDraft } from "@/lib/draft";
import { color, space } from "@/theme";
import { PublishStep } from "./_shell";

export default function PublishWhen() {
  const { t } = useApp();
  const draft = useDraft();
  const ok = validTime(draft.time);

  return (
    <PublishStep
      title={t("departure")}
      action={<Button label={t("seatsAndPrice")} disabled={!ok} onPress={() => router.push("/publish/seats")} />}
    >
      <Steps step={2} of={4} />
      <H2>{t("whenLeave")}</H2>
      <Card>
        <DateChips label={t("date")} value={draft.date} onChange={(v) => setDraft({ date: v })} />
        <View style={{ height: 1, backgroundColor: color.line }} />
        <TimeField label={t("departure")} value={draft.time} onChange={(v) => setDraft({ time: v })} />
      </Card>
      <Small>{t("departureRule")}</Small>
      <Card style={{ borderColor: color.primary, borderWidth: 1.6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <H2>{t("fixedTime")}</H2>
          <View style={{ flex: 1 }} />
          <Tag label="✓" tone="good" />
        </View>
        <Small>{t("fixedTimeWhat", { time: ok ? draft.time : "08:00" })}</Small>
      </Card>
      <Note icon="construct-outline">{t("whenFullNotYet")}</Note>
    </PublishStep>
  );
}
