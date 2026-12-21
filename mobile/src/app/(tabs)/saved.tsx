import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { BoardRow } from "@/components/boards";
import { Button, Card, Icon, Loading, PlacePicker, Screen, Small } from "@/components/ui";
import { useApp } from "@/lib/state";
import { getItem, setItem } from "@/lib/storage";
import { tashkentDate } from "@/lib/taxi";
import { color } from "@/theme";

type Favorites = { home: string; work: string; other: string[] };
const empty: Favorites = { home: "", work: "", other: [] };

export default function Saved() {
  const { me } = useApp();
  const storageKey = "yolci.places." + (me?.id ?? "guest");
  return <SavedPlaces key={storageKey} storageKey={storageKey} />;
}

function SavedPlaces({ storageKey }: { storageKey: string }) {
  const { places, t, config } = useApp();
  const [favorites, setFavorites] = useState<Favorites>();
  const [origin, setOrigin] = useState<string>();
  const [extra, setExtra] = useState("");
  const from = origin ?? config?.default_origin_id ?? "";
  useEffect(() => {
    let disposed = false;
    getItem(storageKey).then(value => {
      if (disposed) return;
      const data = value && JSON.parse(value);
      setFavorites(data && typeof data.home === "string" && typeof data.work === "string" &&
        Array.isArray(data.other) && data.other.every((id: unknown) => typeof id === "string") ? data : empty);
    }).catch(() => { if (!disposed) setFavorites(empty); });
    return () => { disposed = true; };
  }, [storageKey]);

  const save = (next: Favorites) => {
    setFavorites(next);
    void setItem(storageKey, JSON.stringify(next));
  };
  const find = (destination: string) => router.push({ pathname: "/results",
    params: { origin: from, destination, date: tashkentDate(), seats: "1" } });
  const canSearch = (id: string) => !!from && from !== id && places.some(p => p.id === id);
  if (!favorites) return <Screen title={t("savedPlaces")}><Loading /></Screen>;
  return (
    <Screen title={t("savedPlaces")}>
      <Card>
        <PlacePicker label={t("from")} value={from} onChange={setOrigin} places={places} icon="radio-button-on" />
        <Small>{t("savedHint")}</Small>
      </Card>
      <Card style={{ gap: 4 }}>
        {(["home", "work"] as const).map(key => {
          const id = favorites[key];
          const label = t(key === "home" ? "homePlace" : "workPlace");
          return <View key={key} style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <PlacePicker label={label} value={id} onChange={v => save({ ...favorites, [key]: v })}
                places={places} icon={key === "home" ? "home-outline" : "briefcase-outline"} />
            </View>
            {!!id && <>
              <Remove label={label} onPress={() => save({ ...favorites, [key]: "" })} />
              <Pressable accessibilityRole="button" accessibilityLabel={t("findRides") + " · " + label}
                disabled={!canSearch(id)} onPress={() => find(id)}
                style={{ backgroundColor: color.btnTo, padding: 12, borderRadius: 23, opacity: canSearch(id) ? 1 : 0.35 }}>
                <Icon name="search" tint="white" size={20} />
              </Pressable>
            </>}
          </View>;
        })}
        {favorites.other.map(id => {
          const name = places.find(p => p.id === id)?.name ?? id;
          return <View key={id} style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <BoardRow label={name} icon="bookmark-outline" onPress={canSearch(id) ? () => find(id) : undefined} />
            </View>
            <Remove label={name} onPress={() => save({ ...favorites, other: favorites.other.filter(p => p !== id) })} />
          </View>;
        })}
      </Card>
      <Card>
        <PlacePicker label={t("addPlace")} value={extra} onChange={setExtra} places={places} icon="add-circle-outline" />
        <Button label={t("save")} disabled={!extra || favorites.other.includes(extra)}
          onPress={() => { save({ ...favorites, other: [...favorites.other, extra] }); setExtra(""); }} />
      </Card>
    </Screen>
  );
}

function Remove({ label, onPress }: { label: string; onPress: () => void }) {
  const { t } = useApp();
  return <Pressable accessibilityRole="button" accessibilityLabel={t("remove") + " · " + label} onPress={onPress} style={{ padding: 12 }}>
    <Icon name="close" size={19} tint={color.muted} />
  </Pressable>;
}
