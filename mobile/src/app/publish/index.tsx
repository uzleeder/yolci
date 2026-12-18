/**
 * Step 1 of publishing a ride: where it goes.
 *
 * The design asks only for the route here -- two lines, each opening a picker -- with the pickup
 * point shown beneath as something to check rather than something to fill in. Everything else
 * waits for its own screen.
 */
import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Card, H2, Line, Note, PlacePicker, Steps, Button } from "@/components/ui";
import { useApp } from "@/lib/state";
import { setDraft, startDraft, useDraft } from "@/lib/draft";
import { taxi, type PickupPoint, type Place } from "@/lib/taxi";
import { PublishStep } from "./_shell";

export default function PublishRoute() {
  const { t, config } = useApp();
  const draft = useDraft();
  const { again } = useLocalSearchParams<{ again?: string }>();
  const [places, setPlaces] = useState<Place[]>([]);
  const [points, setPoints] = useState<PickupPoint[]>([]);
  const [editing, setEditing] = useState<"from" | "to" | null>(null);

  // A fresh ride whenever the chain is entered from outside it; `again` marks a step coming back.
  useEffect(() => {
    if (!again) startDraft(config?.default_origin_id ?? "");
  }, [again, config?.default_origin_id]);
  useEffect(() => {
    taxi.places().then(setPlaces).catch(() => setPlaces([]));
  }, []);
  useEffect(() => {
    if (draft.origin) taxi.pickupPoints(draft.origin).then(setPoints).catch(() => setPoints([]));
  }, [draft.origin]);

  const name = (id: string) => places.find((p) => p.id === id)?.name ?? "";
  const point = points.find((p) => p.id === draft.pickupPointId) ?? null;

  return (
    <PublishStep
      title={t("newRide")}
      action={
        <Button
          label={t("checkPickup")}
          disabled={!draft.origin || !draft.destination || draft.origin === draft.destination}
          onPress={() => router.push("/publish/pickup")}
        />
      }
    >
      <Steps step={1} of={4} />
      <H2>{t("whereGoing")}</H2>
      <Card>
        {editing === "from" || !draft.origin ? (
          <PlacePicker label={t("from")} value={draft.origin} places={places} icon="radio-button-on" onChange={(v) => { setDraft({ origin: v, pickupPointId: null }); setEditing(null); }} />
        ) : (
          <Line icon="radio-button-on" value={name(draft.origin)} label={t("from")} onPress={() => setEditing("from")} />
        )}
        {editing === "to" || !draft.destination ? (
          <PlacePicker label={t("to")} value={draft.destination} places={places} icon="location" onChange={(v) => { setDraft({ destination: v }); setEditing(null); }} />
        ) : (
          <Line icon="location" value={name(draft.destination)} label={t("to")} onPress={() => setEditing("to")} />
        )}
      </Card>
      {draft.origin ? (
        <Card>
          <Line
            icon="flag-outline"
            value={point?.name ?? (draft.pickupNote.trim() || t("choose"))}
            label={t("pickup")}
            tag={point || draft.pickupNote.trim() ? "\u2713" : undefined}
            tone={point || draft.pickupNote.trim() ? "good" : undefined}
            onPress={() => router.push("/publish/pickup")}
          />
        </Card>
      ) : null}
      {draft.destination ? (
        <Card>
          <Line icon="exit-outline" value={name(draft.destination)} label={t("dropOff")} />
        </Card>
      ) : null}
      <Note>{t("noArrivalTime")}</Note>
    </PublishStep>
  );
}
