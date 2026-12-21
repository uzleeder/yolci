/**
 * Where the sign-up ends: what Yölçi has, what it still wants, and where the application stands.
 *
 * The design calls this screen "Approved". It is not called that here, and it never says that
 * word unless the server does. A driver who has just sent three photographs is in the one moment
 * where a reassuring screen is most tempting and most harmful: the person reads "approved",
 * drives to the stand, and finds they cannot publish. So the status on this screen is the status
 * the server returned, the reason beside it is the reason the server gave, and the only claim
 * the screen makes on its own is how long a review usually takes -- said as a usual, not a
 * promise.
 *
 * It is also the only place that submits, because the server refuses an incomplete application
 * and the driver should see the missing list before pressing anything rather than after.
 */
import { router } from "expo-router";
import { View } from "react-native";
import { Button, Card, ErrorText, Line, Loading, Note, Small, Status, Steps } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { taxi } from "@/lib/taxi";
import { space } from "@/theme";
import { SignupScreen } from "./_shell";

export default function DriverStatus() {
  const { t, refreshDriver } = useApp();
  const { data, error, reload } = useLoad(taxi.driverProfile, 0);
  const profile = data ?? null;
  const send = useAction();

  const missingDocs = profile?.missing_documents ?? [];
  const needsCar = Boolean(profile) && !profile?.vehicle;
  const complete = Boolean(profile) && missingDocs.length === 0 && !needsCar;
  const canSend = complete && (profile?.status === "draft" || profile?.status === "rejected");
  const approved = profile?.status === "approved";

  return (
    <SignupScreen
      title={t("driverSetup")}
      action={
        approved ? (
          <Button label={t("goToDriverHome")} icon="arrow-forward" onPress={() => router.replace("/(tabs)/driver")} />
        ) : canSend ? (
          <>
            <ErrorText error={send.error} />
            <Button
              label={t("sendForReview")}
              icon="paper-plane-outline"
              busy={send.busy}
              onPress={async () => {
                const ok = await send.run(taxi.submitDriver);
                if (ok !== undefined) {
                  reload();
                  refreshDriver();
                }
              }}
            />
          </>
        ) : profile?.status === "submitted" ? (
          <Button kind="secondary" label={t("refresh")} busy={send.busy} onPress={reload} />
        ) : (
          <Button label={t("finishTheRest")} icon="arrow-forward" onPress={() => router.replace("/driver/documents")} />
        )
      }
    >
      {data === undefined && !error ? (
        <Loading />
      ) : profile === null ? (
        <>
          <ErrorText error={error} />
          <Note>{t("noDriverProfileYet")}</Note>
          <Button label={t("applyNow")} onPress={() => router.replace("/driver/profile")} />
        </>
      ) : (
        <>
          <Steps step={3} of={3} label={false} />
          <ErrorText error={error} />

          {/* The status, as the server gave it, with its own reason underneath. */}
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
              <Status status={profile.status} />
            </View>
            <Small>{t(`driverStatus.${profile.status}` as TxKey)}</Small>
            {profile.status_reason ? <Small>{profile.status_reason}</Small> : null}
          </Card>

          {/* What is still wanted. While anything is on this list the server will refuse the
              application, so the list is the screen's main job, not a footnote. */}
          <Card style={{ paddingVertical: 0 }}>
            <Line
              icon="person-outline"
              value={profile.full_name || t("yourProfile")}
              label={t("yourProfile")}
              tag="✓"
              tone="good"
              onPress={() => router.push("/driver/profile")}
            />
            {missingDocs.length === 0 ? (
              <Line icon="documents-outline" value={t("documents")} label={t("docAdded")} tag="✓" tone="good" onPress={() => router.push("/driver/documents")} />
            ) : (
              missingDocs.map((kind) => (
                <Line
                  key={kind}
                  icon="document-text-outline"
                  value={t(`doc.${kind}` as TxKey)}
                  label={t("docNeeded")}
                  tag="!"
                  tone="warn"
                  onPress={() => router.push(`/driver/photo?kind=${kind}`)}
                />
              ))
            )}
            <Line
              icon="car-outline"
              value={profile.vehicle ? `${profile.vehicle.make_model}, ${profile.vehicle.color}` : t("yourCar")}
              label={profile.vehicle?.plate ?? t("docNeeded")}
              tag={profile.vehicle ? "✓" : "!"}
              tone={profile.vehicle ? "good" : "warn"}
              onPress={() => router.push("/driver/vehicle")}
            />
          </Card>

          {profile.status === "submitted" ? <Note icon="time-outline">{t("reviewUsuallyTakes")}</Note> : null}
          {/* Neither of these goes to an approved driver. A driver who is already carrying
              passengers must not be told they cannot, and Yölçi has plainly reviewed an
              application it approved -- even where a document is still outstanding, which the
              list above says on its own line and is the admin's business, not a block. */}
          {approved ? null : (
            <>
              {!complete ? <Note icon="alert-circle-outline">{t("stillMissing")}</Note> : null}
              {/* Said once, plainly: nobody may carry a passenger on an unreviewed application. */}
              <Note>{t("noDrivingUntilApproved")}</Note>
            </>
          )}
        </>
      )}
    </SignupScreen>
  );
}
