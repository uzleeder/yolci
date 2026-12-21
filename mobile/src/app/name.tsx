import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button, Card, ErrorText, Field, Screen, Small } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { taxi } from "@/lib/taxi";

/** First sign-in: the name drivers and passengers see. */
export default function NameScreen() {
  const { t, refreshMe } = useApp();
  const [name, setName] = useState("");
  const action = useAction();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  return (
    <Screen title={t("yourName")}>
      <Small>{t("nameHint")}</Small>
      <Card>
        <Field label={t("fullName")} value={name} onChangeText={setName} autoComplete="name" maxLength={80} autoFocus />
        <ErrorText error={action.error} />
        <Button
          label={t("continue")}
          icon="arrow-forward"
          busy={action.busy}
          disabled={name.trim().length < 2}
          onPress={async () => {
            const ok = await action.run(() => taxi.setName(name.trim()));
            if (ok) {
              await refreshMe();
              if (returnTo === "stay" && router.canGoBack()) router.back();
              else router.replace(returnTo === "driver" ? "/(tabs)/driver" : "/(tabs)");
            }
          }}
        />
      </Card>
    </Screen>
  );
}
