import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Avatar } from "@/components/people";
import { Button, Card, ErrorText, Field, Icon, Screen, Small, TopBar } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { pickProfilePhoto } from "@/lib/photo";
import { useApp } from "@/lib/state";
import type { Me } from "@/lib/taxi";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

export default function Account() {
  const { me } = useApp();
  if (me === undefined) return null;
  if (!me) return <Redirect href="/welcome" />;
  return <Editor key={me.id} user={me} />;
}

function Editor({ user }: { user: Me["user"] }) {
  const { t, updateProfile } = useApp();
  const [name, setName] = useState(user.display_name ?? "");
  const [photo, setPhoto] = useState(user.profile_photo ?? null);
  const [photoError, setPhotoError] = useState(false);
  const action = useAction();
  const clean = name.trim().replace(/\s+/g, " ");
  const renamed = clean !== (user.display_name ?? "");
  const changedPhoto = photo !== (user.profile_photo ?? null);
  const back = () => router.canGoBack() ? router.back() : router.replace("/(tabs)/profile");
  const choose = async () => {
    setPhotoError(false);
    try {
      const next = await pickProfilePhoto();
      if (next) setPhoto(next);
    } catch {
      setPhotoError(true);
    }
  };

  return (
    <Screen>
      <TopBar title={t("myAccount")} onBack={back} />
      <Card>
        <View style={{ alignItems: "center", gap: space.sm }}>
          <Pressable accessibilityRole="button" disabled={action.busy} onPress={choose}
            style={{ alignItems: "center", gap: space.sm }}>
            <Avatar name={clean || user.phone} photo={photo} size={108} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 40 }}>
              <Icon name="images-outline" size={19} />
              <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{t(photo ? "changePhoto" : "addPhoto")}</Text>
            </View>
          </Pressable>
          <Small>{t("photoPrivate")}</Small>
          {photo && (
            <Pressable accessibilityRole="button" disabled={action.busy}
              onPress={() => { setPhoto(null); setPhotoError(false); }}
              style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={{ fontFamily: INTER.bold, color: color.error, fontWeight: "600" }}>{t("removePhoto")}</Text>
            </Pressable>
          )}
          {photoError && <Text style={{ color: color.error }}>{t("photoError")}</Text>}
        </View>
      </Card>
      <Card>
        <Field label={t("fullName")} value={name} onChangeText={setName} autoComplete="name"
          maxLength={80} editable={!action.busy} />
        <Small>{t("nameHint")}</Small>
        {user.phone && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Icon name="lock-closed-outline" size={17} tint={color.muted} />
            <Small>{t("phone")}</Small>
            <Text style={font.body}>{user.phone}</Text>
          </View>
        )}
      </Card>
      <ErrorText error={action.error} />
      <Button label={t("save")} icon="checkmark" busy={action.busy}
        disabled={(!renamed && !changedPhoto) || (renamed && clean.length < 2)}
        onPress={async () => {
          const saved = await action.run(async () => {
            await updateProfile({
              ...(renamed && { display_name: clean }),
              ...(changedPhoto && { profile_photo: photo }),
            });
            return true;
          });
          if (saved) back();
        }} />
    </Screen>
  );
}
