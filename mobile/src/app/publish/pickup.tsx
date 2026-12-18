/**
 * The pickup point, which the design hangs off step 1 rather than folding into it.
 *
 * It gets its own screen because it is the one thing on the ride a passenger has to find in the
 * street. The points come from the server for the chosen origin; where a town has none, the
 * driver writes where they will wait, and that text is what the passenger is shown.
 *
 * No map is drawn. The design's screen has one, marked "Sample map"; a map that cannot show
 * where the driver actually stands is a picture of a map, so the words do the work instead.
 */
import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Button, Card, Field, H2, Line, Note, Small } from "@/components/ui";
import { useApp } from "@/lib/state";
import { setDraft, useDraft } from "@/lib/draft";
import { taxi, type PickupPoint, type Place } from "@/lib/taxi";
import { PublishStep } from "./_shell";

export default function PublishPickup() {
  const { t } = useApp();
  const draft = useDraft();
  const [points, setPoints] = useState<PickupPoint[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);

  useEffect(() => {
    taxi.places().then(setPlaces).catch(() => setPlaces([]));
    if (draft.origin) taxi.pickupPoints(draft.origin).then(setPoints).catch(() => setPoints([]));
  }, [draft.origin]);

  const town = places.find((p) => p.id === draft.origin)?.name ?? "";
  const chosen = points.find((p) => p.id === draft.pickupPointId) ?? null;
  const ready = Boolean(chosen) || draft.pickupNote.trim().length >= 3;

  return (
    <PublishStep
      title={t("pickup")}
      action={<Button label={t("usePlace")} disabled={!ready} onPress={() => router.push("/publish/when")} />}
    >
      <H2>{chosen?.name ?? town}</H2>
      <Small>{town}</Small>
      {points.length > 0 ? (
        <Card>
          {points.map((p) => (
            <Line
              key={p.id}
              icon="flag-outline"
              value={p.name}
              label={p.note ?? undefined}
              tag={draft.pickupPointId === p.id ? "✓" : undefined}
              tone={draft.pickupPointId === p.id ? "good" : undefined}
              onPress={() => setDraft({ pickupPointId: draft.pickupPointId === p.id ? null : p.id })}
            />
          ))}
        </Card>
      ) : (
        <Note icon="alert-circle-outline">{t("noPickupPoints")}</Note>
      )}
      <Card>
        <Field
          label={points.length ? t("pickupNote") : t("anotherPlace")}
          value={draft.pickupNote}
          onChangeText={(v) => setDraft({ pickupNote: v })}
          maxLength={280}
        />
      </Card>
      <Note>{t("pickupSeenBefore")}</Note>
    </PublishStep>
  );
}
