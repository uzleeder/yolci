/**
 * The photo check the design puts between picking a document and sending it.
 *
 * Picking and uploading are two steps here, which is the point of the screen: the driver sees
 * the picture at the size the reviewer will see it and can retake it before anything leaves the
 * phone. Until "Use photo" is pressed the file has gone nowhere, and the note on the screen says
 * so rather than leaving it to be assumed.
 */
import { useState } from "react";
import { Image, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Card, ErrorText, H2, Line, Note, Small } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { pickDocumentPhotoPreview } from "@/lib/photo";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { taxi } from "@/lib/taxi";
import { color, radius, space } from "@/theme";
import { SignupScreen } from "./_shell";

export default function DocumentPhoto() {
  const { t } = useApp();
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const [shot, setShot] = useState<{ blob: Blob; uri: string } | null>(null);
  const pick = useAction();
  const send = useAction();
  const name = kind ? t(`doc.${kind}` as TxKey) : t("documents");

  return (
    <SignupScreen
      title={t("checkPhoto")}
      action={
        shot ? (
          <>
            <ErrorText error={send.error} />
            <Button
              label={t("usePhoto")}
              busy={send.busy}
              onPress={async () => {
                const ok = await send.run(() => taxi.uploadDocument(kind, shot.blob, "image/jpeg", null));
                if (ok !== undefined) router.replace("/driver/documents");
              }}
            />
            <Button kind="secondary" label={t("retake")} onPress={() => setShot(null)} />
          </>
        ) : (
          <>
            <ErrorText error={pick.error} />
            <Button label={t("fromCamera")} busy={pick.busy} onPress={() => pick.run(async () => setShot(await pickDocumentPhotoPreview("camera")))} />
            <Button kind="secondary" label={t("fromGallery")} busy={pick.busy} onPress={() => pick.run(async () => setShot(await pickDocumentPhotoPreview("library")))} />
          </>
        )
      }
    >
      <H2>{name}</H2>
      <View style={{ borderRadius: radius.lg, overflow: "hidden", backgroundColor: color.ice, aspectRatio: 1.45, alignItems: "center", justifyContent: "center" }}>
        {shot ? (
          <Image source={{ uri: shot.uri }} alt={name} accessibilityLabel={name} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
        ) : (
          <Small>{t("docNeeded")}</Small>
        )}
      </View>
      {shot && (
        <Card>
          <Line icon="scan-outline" value={t("cornersVisible")} />
          <Line icon="text-outline" value={t("textReadable")} />
        </Card>
      )}
      <Note icon="lock-closed-outline">{t("photoNotSent", { action: t("usePhoto") })}</Note>
      <View style={{ height: space.sm }} />
    </SignupScreen>
  );
}
