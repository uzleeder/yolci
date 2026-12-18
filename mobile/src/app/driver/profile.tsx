/**
 * Step 1 of the driver sign-up: who the driver is.
 *
 * The design puts the name, the home city and the language on their own screen before any
 * document is asked for, which is the right order: a driver who is not going to finish should
 * find that out before photographing a licence.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Avatar } from "@/components/people";
import { Button, Card, Chips, ErrorText, Field, H2, Line, Note, Small, Steps } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { taxi } from "@/lib/taxi";
import { space } from "@/theme";
import { SignupScreen } from "./_shell";

export default function DriverProfileStep() {
  const { t, me, places, lang, setLang } = useApp();
  const loaded = useLoad(taxi.driverProfile, 0);
  const profile = loaded.data ?? null;
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const save = useAction();
  const ready = loaded.data !== undefined;
  const fullName = name || profile?.full_name || me?.display_name || "";
  const region = area || profile?.service_region || "";
  const regions = [...new Set(places.map((p) => p.region))].sort();

  return (
    <SignupScreen
      title={t("driverSetup")}
      action={
        <>
          <ErrorText error={save.error} />
          <Button
            label={t("continue")}
            busy={save.busy}
            disabled={!ready || fullName.trim().length < 3 || !region}
            onPress={async () => {
              const ok = await save.run(() =>
                taxi.saveDriverProfile({ full_name: fullName.trim(), service_region: region }),
              );
              if (ok !== undefined) router.push("/driver/documents");
            }}
          />
        </>
      }
    >
      <Steps step={1} of={3} />
      <H2>{t("yourProfile")}</H2>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={fullName} photo={me?.profile_photo ?? null} size={52} />
          <View style={{ flex: 1, gap: 1 }}>
            <Small>{me?.phone ?? ""}</Small>
          </View>
        </View>
      </Card>
      <Card>
        <Field label={t("fullName")} value={fullName} onChangeText={setName} autoComplete="name" maxLength={120} />
        <Small>{t("homeCity")}</Small>
        <Chips value={region} onChange={setArea} options={regions.map((r) => ({ value: r, label: r }))} />
      </Card>
      <Card>
        <Line
          icon="globe-outline"
          value={lang === "uz" ? "Oʻzbekcha" : lang === "ru" ? "Русский" : "English"}
          label={t("language")}
          onPress={() => setLang(lang === "uz" ? "ru" : lang === "ru" ? "en" : "uz")}
        />
      </Card>
      <Note>{t("riderSeesName")}</Note>
    </SignupScreen>
  );
}
