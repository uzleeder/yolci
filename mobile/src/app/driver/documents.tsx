/**
 * Step 2 of the driver sign-up: the documents.
 *
 * The screen says what has been added and what is still wanted, counted from the profile the
 * server returns rather than from anything kept on the phone -- the server decides which
 * documents are required, and it is the only thing that knows which have arrived.
 */
import { router } from "expo-router";
import { Card, Line, Loading, Note, Small, Steps, Button, H2 } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { taxi } from "@/lib/taxi";
import type { TxKey } from "@/lib/strings";
import { SignupScreen } from "./_shell";

const DOCS = ["driving_licence", "vehicle_registration", "driver_photo", "vehicle_photo", "taxi_licence"] as const;

export default function DriverDocuments() {
  const { t } = useApp();
  const { data: profile, busy } = useLoad(taxi.driverProfile, 0);
  const required = profile ? DOCS.filter((k) => profile.missing_documents.includes(k) || profile.documents.some((d) => d.kind === k)) : [];
  const wanted = required.length || 3;
  const have = profile?.documents.length ?? 0;
  const missing = profile?.missing_documents ?? [];

  return (
    <SignupScreen
      title={t("documents")}
      action={
        <Button
          label={missing.length ? t("addVehicleDoc") : t("continue")}
          disabled={!profile}
          onPress={() => (missing.length ? router.push(`/driver/photo?kind=${missing[0]}`) : router.push("/driver/vehicle"))}
        />
      }
    >
      <Steps step={2} of={3} />
      <H2>{t("verifyDetails")}</H2>
      {busy && !profile ? (
        <Loading />
      ) : (
        <>
          <Small>{t("docsAdded", { n: String(have), m: String(wanted) })}</Small>
          <Card>
            {DOCS.map((kind) => {
              const added = profile?.documents.find((d) => d.kind === kind);
              return (
                <Line
                  key={kind}
                  icon={added ? "document-text" : "document-text-outline"}
                  value={t(`doc.${kind}` as TxKey)}
                  label={added ? t("docAdded") : t("docNeeded")}
                  tag={added ? "✓" : undefined}
                  tone={added ? "good" : undefined}
                  onPress={() => router.push(`/driver/photo?kind=${kind}`)}
                />
              );
            })}
          </Card>
          <Note>{t("docCorners")}</Note>
        </>
      )}
    </SignupScreen>
  );
}
