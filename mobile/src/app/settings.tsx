import { router, Stack } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, ErrorText, Screen, Segmented, Small, ThemePicker, TopBar } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { Lang } from "@/lib/strings";
import { taxi } from "@/lib/taxi";
import { font, space } from "@/theme";

/** Settings: language, theme, privacy, and deleting the account. */
export default function Settings() {
  const { t, lang, setLang, signOut } = useApp();
  const [confirming, setConfirming] = useState(false);
  const action = useAction();
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("settings")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"))} />
      <Card>
        <Small>{t("language")}</Small>
        <Segmented<Lang>
          value={lang}
          onChange={setLang}
          options={[
            { value: "uz", label: "Oʻzbek" },
            { value: "ru", label: "Русский" },
            { value: "en", label: "English" },
          ]}
        />
      </Card>
      <Card>
        <Small>{t("theme")}</Small>
        <ThemePicker />
      </Card>
      <Card>
        <Small>{t("privacy")}</Small>
      </Card>
      {!confirming ? (
        <Button kind="danger" label={t("deleteAccount")} onPress={() => setConfirming(true)} />
      ) : (
        <Card>
          <Text style={font.body}>{t("deleteConfirm")}</Text>
          <ErrorText error={action.error} />
          <View style={{ flexDirection: "row", gap: space.md }}>
            <Button kind="secondary" style={{ flex: 1 }} label={t("no")} onPress={() => setConfirming(false)} />
            <Button
              kind="danger"
              style={{ flex: 1 }}
              label={t("yes")}
              busy={action.busy}
              onPress={async () => {
                const done = await action.run(async () => {
                  await taxi.deleteAccount();
                  return true;
                });
                if (done) {
                  await signOut();
                  router.replace("/welcome");
                }
              }}
            />
          </View>
        </Card>
      )}
    </Screen>
  );
}
