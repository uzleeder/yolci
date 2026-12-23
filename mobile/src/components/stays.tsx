/**
 * The Sangardak stays system, as its design file draws it.
 *
 * The taxi screens and these share a palette and nothing else. A stays card is one frosted panel
 * with a 22 corner and a single soft drop; a taxi card is a four-stop wash with a 25 corner and
 * `--lift`'s four shadows. The banner is a block of colour that the search bar climbs into, not
 * a page that a sheet covers. Its type is set a shade tighter again (-0.45). Keeping the two
 * sets apart is what makes the module feel like its own place rather than the taxi screens with
 * a bed icon on them.
 *
 * Every number here was read out of the design file with getComputedStyle, not matched by eye.
 * The measured values live in `stay` in src/theme.ts.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Icon, type IconName } from "@/components/ui";
import { getItem, setItem } from "@/lib/storage";
import { useApp } from "@/lib/state";
import { photoUrl, type Property } from "@/lib/stays";
import { INTER } from "@/lib/typeface";
import { color, currentTheme, drop, sheen, space, stay, themedStyles, type ThemeName } from "@/theme";

export const scenes = {
  river: require("../../assets/sangardak/river.png"),
  wood: require("../../assets/sangardak/wood.png"),
  wide: require("../../assets/sangardak/wide.png"),
  fall: require("../../assets/sangardak/fall.png"),
  suite: require("../../assets/sangardak/suite.png"),
  deluxe: require("../../assets/sangardak/deluxe.png"),
};

export function StayLaunch() {
  const { t } = useApp();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/stays")}>
      <LinearGradient colors={[color.headerTo, color.btnFrom]} start={{x:0,y:0}} end={{x:1,y:1}}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 8, paddingRight: 14 }}>
        <Image alt="" source={scenes.river} style={{ width: 88, height: 72, borderRadius: 17 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="bed-outline" size={18} tint="white" />
            <Text style={{ fontFamily: INTER.regular, color: "#FFE7D2", fontSize: 13 }}>{t("stayFind")}</Text>
          </View>
          <Text style={{ fontFamily: INTER.bold, fontSize: 18, color: "white", letterSpacing: -0.6 }}>{t("sangardakHotels")}</Text>
        </View>
        <Icon name="chevron-forward" size={20} tint="white" />
      </LinearGradient>
    </Pressable>
  );
}

export function Circle({ name, label, onPress, active = false }: {
  name: IconName; label: string; onPress: () => void; active?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: 42, height: 42, alignItems: "center", justifyContent: "center",
        backgroundColor: active ? color.primary : "#F8FBFFF5", borderRadius: 14, opacity: pressed ? 0.7 : 1,
        boxShadow: `0 3px 12px ${drop(0.1)}` })}>
      <Icon name={name} size={21} tint={active ? "white" : "#B63805"} />
    </Pressable>
  );
}

export function useSavedHotels() {
  const { me } = useApp();
  const key = "yolci.hotels." + (me?.id ?? "guest");
  const [ids, setIds] = useState<string[]>([]);
  useFocusEffect(useCallback(() => {
    let alive = true;
    getItem(key).then((value) => {
      if (alive) setIds(value ? value.split(",") : []);
    });
    return () => { alive = false; };
  }, [key]));
  const toggle = (id: string) => {
    const next = ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id];
    setIds(next);
    void setItem(key, next.join(","));
  };
  return { ids, toggle };
}

export function Heart({ id, saved }: { id: string; saved: ReturnType<typeof useSavedHotels> }) {
  const { t } = useApp();
  const on = saved.ids.includes(id);
  return <Circle name={on ? "heart" : "heart-outline"} active={on}
    label={t(on ? "stayRemoveFav" : "stayFav")} onPress={() => saved.toggle(id)} />;
}

/** The design's `.stLike`: the same saved-hotels toggle, drawn as the lifted disc on a photo. */
export function StayHeart({ id, saved }: { id: string; saved: ReturnType<typeof useSavedHotels> }) {
  const { t } = useApp();
  const on = saved.ids.includes(id);
  return (
    <StayCircle
      icon={on ? "heart" : "heart-outline"}
      label={t(on ? "stayRemoveFav" : "stayFav")}
      tone="lift"
      onPress={() => saved.toggle(id)}
    />
  );
}

// Only sample listings use the prototype illustrations. Live hosts supply their own photos.
export function PropertyImage({ house, height = 141, wide = false }: { house: Property; height?: number; wide?: boolean }) {
  const photo = house.photo_ids[0];
  const source = photo ? { uri: photoUrl(photo) } : house.note && house.area === "Sangardak"
    ? house.name.startsWith("Chinor") ? scenes.wood : wide ? scenes.wide : scenes.river
    : null;
  if (source) return <Image alt={house.name} source={source} style={{ width: "100%", height }} />;
  return <View style={{ height, alignItems: "center", justifyContent: "center", backgroundColor: color.ice }}>
    <Icon name="bed-outline" size={48} />
  </View>;
}

const TINT: Record<ThemeName, "light" | "dark"> = { day: "light", night: "dark" };

/** `.stCard`: the frosted panel every stays screen is built from. */
export function StayCard({
  children,
  style,
  tone = "flat",
}: {
  children?: ReactNode;
  style?: object;
  tone?: "flat" | "wash";
}) {
  return (
    <View style={[s.card, style]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <BlurView intensity={20} tint={TINT[currentTheme()]} style={StyleSheet.absoluteFill} />
        {tone === "wash" ? (
          <LinearGradient
            colors={[stay.resultFrom, stay.resultMid, stay.resultTo]}
            locations={[0, 0.62, 1]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: stay.card }]} />
        )}
      </View>
      {children}
    </View>
  );
}

/** `.stCircle`, a glass disc on the banner; `tone="lift"` is `.stLike`, the same disc on a photo. */
export function StayCircle({
  icon,
  label,
  onPress,
  tone = "glass",
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  tone?: "glass" | "lift";
}) {
  const lift = tone === "lift";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [s.circle, lift ? s.circleLift : s.circleGlass, pressed && { opacity: 0.75 }]}
    >
      {lift && (
        <LinearGradient
          colors={[stay.likeFrom, stay.likeTo]}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: 14 }]}
          pointerEvents="none"
        />
      )}
      <Icon name={icon} size={18} tint={lift ? stay.likeInk : "#FFFFFF"} />
    </Pressable>
  );
}

/** `.stBanner`: the block of colour the Sangardak screens open on. */
export function StayBanner({
  title,
  caption,
  left,
  children,
}: {
  title: string;
  caption?: string;
  left?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <LinearGradient colors={[stay.bannerFrom, stay.bannerTo]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={s.banner}>
      {/* The design puts the valley behind the banner and lets the flat #301611 carry the rest,
          which is what keeps the white title readable wherever the photograph is bright. */}
      <Image alt="" source={scenes.fall} resizeMode="cover" style={s.bannerPhoto} />
      <LinearGradient pointerEvents="none" colors={["#30161199", "#3016118C", "#1C0D09E0"]}
        style={StyleSheet.absoluteFill} />
      {children}
      <View style={s.heroTitle}>
        {left}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.heroName} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {caption ? <Text style={s.heroCaption}>{caption}</Text> : null}
        </View>
      </View>
    </LinearGradient>
  );
}

/** `.stTop`: the plainer banner head the booking screens use, with no big name beneath. */
export function StayTop({ title, left, right }: { title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <LinearGradient colors={[stay.bannerFrom, stay.bannerTo]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={s.top}>
      <View style={{ width: 39 }}>{left}</View>
      <Text style={s.topTitle} accessibilityRole="header" numberOfLines={1}>{title}</Text>
      <View style={{ width: 39, alignItems: "flex-end" }}>{right}</View>
    </LinearGradient>
  );
}

/** `.stAmenities > div`: one small tile per thing the house offers. */
export function StayAmenity({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={s.amenity}>
      <LinearGradient
        colors={[stay.amenityFrom, stay.amenityTo]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: 15 }]}
        pointerEvents="none"
      />
      <Icon name={icon} size={17} tint={stay.link} />
      <Text style={s.amenityText} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** `.stOption`: a room, picked or not. The 2px border is the whole signal, as in the design. */
export function StayOption({
  title,
  caption,
  picked,
  disabled,
  onPress,
  photo,
}: {
  title: string;
  caption: string;
  picked: boolean;
  disabled?: boolean;
  onPress: () => void;
  photo?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: picked, disabled: Boolean(disabled) }}
      accessibilityLabel={`${title}. ${caption}`}
      disabled={disabled}
      onPress={onPress}
      style={[s.option, { borderColor: picked ? stay.picked : stay.cardEdge }, disabled ? { opacity: 0.55 } : null]}
    >
      <LinearGradient
        colors={[stay.resultFrom, stay.resultMid, stay.resultTo]}
        locations={[0, 0.62, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: 17 }]}
        pointerEvents="none"
      />
      {photo ? <View style={s.optionPhoto}>{photo}</View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.optionName} numberOfLines={1}>{title}</Text>
        <Text style={s.optionCaption} numberOfLines={2}>{caption}</Text>
      </View>
      <View style={[s.tick, picked ? { backgroundColor: stay.tick } : null]}>
        {picked ? <Icon name="checkmark" size={14} tint="#FFFFFF" /> : null}
      </View>
    </Pressable>
  );
}

/** `.stGreen`: the mint strip that carries one piece of good news and nothing else. */
export function StayGood({ icon = "shield-checkmark-outline", children }: { icon?: IconName; children: ReactNode }) {
  return (
    <View style={[s.good, { backgroundColor: stay.greenFill }]}>
      <Icon name={icon} size={17} tint={stay.greenInk} />
      <Text style={[s.goodText, { color: stay.greenInk }]}>{children}</Text>
    </View>
  );
}

/** `.stNote`: the quiet line under the action. Small, grey, and never styled as a warning. */
export function StayNote({ children }: { children: ReactNode }) {
  return <Text style={s.note}>{children}</Text>;
}

/** `.stPairs`: the two-column grid of check-in, check-out, room and guests. */
export function StayPairs({ items }: { items: { icon: IconName; label?: string; value: string }[] }) {
  return (
    <StayCard tone="wash" style={s.pairs}>
      {items.map((it, i) => (
        <View
          key={it.value + String(i)}
          style={[s.pair, i < items.length - 2 ? { borderBottomWidth: 1, borderBottomColor: stay.divider } : null]}
        >
          <Icon name={it.icon} size={19} tint={stay.link} />
          <View style={{ flex: 1, minWidth: 0 }}>
            {it.label ? <Text style={s.pairLabel}>{it.label}</Text> : null}
            <Text style={s.pairValue} numberOfLines={1}>{it.value}</Text>
          </View>
        </View>
      ))}
    </StayCard>
  );
}

/** A house in the list: `.stResult`, a photo with its name and price sitting under it. */
export function StayResult({
  name,
  price,
  caption,
  photo,
  onPress,
  right,
}: {
  name: string;
  price: string;
  caption?: string;
  photo: ReactNode;
  onPress: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={s.result}>
      <LinearGradient
        colors={[stay.resultFrom, stay.resultMid, stay.resultTo]}
        locations={[0, 0.62, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}. ${price}`} onPress={onPress}>
        <View style={s.resultPhoto}>{photo}</View>
        {/* Name over price, not name beside price.
            The design puts them on one line because its names are short and its prices are
            three digits. Neither holds here: "Sangardak mehmon uyi (demo)" wants two lines and
            "450 000 soʻm / bir kecha" is most of a phone's width, so side by side the two met
            in the middle and the name was cut to make room. Stacked, the name has the whole
            width however long it is, and the price has the whole width in every language. */}
        <View style={s.hotelText}>
          <Text style={s.hotelName} numberOfLines={2}>{name}</Text>
          {caption ? <Text style={s.hotelCaption} numberOfLines={1}>{caption}</Text> : null}
          <Text style={s.hotelPrice} numberOfLines={1}>{price}</Text>
        </View>
      </Pressable>
      {right ? <View style={s.resultRight}>{right}</View> : null}
    </View>
  );
}

/** The light panel the room screen draws over its photo: `.stRoomBody`. */
export function StayBody({ children, style }: { children: ReactNode; style?: object }) {
  return (
    <View style={[s.body, style]}>
      <LinearGradient
        colors={[stay.bodyFrom, stay.bodyMid, stay.bodyTo]}
        locations={[0, 0.53, 1]}
        start={{ x: 0.12, y: 0 }}
        end={{ x: 0.88, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

/** The page colour behind every stays screen. */
export function StayPage() {
  return (
    <LinearGradient
      colors={[stay.pageFrom, stay.pageMid, stay.pageTo]}
      locations={[0, 0.52, 1]}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}

/** The quiet link that ends a list, as on the design's houses screen. */
export function StayListEnd({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.listEnd}>
      <Text style={[s.listEndText, { color: stay.link }]}>{label}</Text>
      <Icon name="chevron-forward" size={16} tint={stay.link} />
    </Pressable>
  );
}

const s = themedStyles(() => ({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: stay.cardEdge,
    overflow: "hidden",
    boxShadow: stay.cardShadow,
  },
  // 237 tall in the design, with the title sitting on its floor and the search bar lapping 35
  // over the edge. The bottom padding is what the search bar covers; without it the bar eats
  // the caption instead.
  banner: { minHeight: 237, justifyContent: "flex-end", paddingTop: 28, paddingHorizontal: 20, paddingBottom: 46, overflow: "hidden" },
  // width and height as well as the four edges: on web an absolutely positioned image with
  // no intrinsic size laid on it only covers what its own pixels happen to fill.
  bannerPhoto: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%" },
  heroTitle: { flexDirection: "row", alignItems: "center", gap: 11, marginTop: 22 },
  heroName: { fontFamily: INTER.bold, fontSize: 32, fontWeight: "700", color: "#FFFFFF", letterSpacing: -1.5, lineHeight: 37 },
  heroCaption: { fontFamily: INTER.bold, fontSize: 18, fontWeight: "700", color: "rgba(255,255,255,0.86)", letterSpacing: -0.45, lineHeight: 24 },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: 40, paddingHorizontal: 19, paddingBottom: 14 },
  topTitle: { flex: 1, textAlign: "center", fontFamily: INTER.bold, fontSize: 19, fontWeight: "700", color: "#FFFFFF", letterSpacing: -0.45, lineHeight: 26 },
  circle: { width: 39, height: 39, borderRadius: 20, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  circleGlass: { backgroundColor: stay.circle, borderWidth: 1, borderColor: stay.circleEdge, boxShadow: `inset 0 1px 5px ${sheen(0.29)}` },
  circleLift: { boxShadow: `0 3px 11px ${drop(0.18)}, inset 0 1px 3px ${sheen(1)}` },
  amenity: { flex: 1, minWidth: 0, borderRadius: 15, borderWidth: 1, borderColor: stay.cardEdge, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 9, overflow: "hidden", boxShadow: `0 4px 9px ${drop(0.11)}` },
  amenityText: { fontFamily: INTER.regular, fontSize: 13, color: stay.ink, letterSpacing: -0.45, lineHeight: 18 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 19, borderWidth: 2, padding: 7, overflow: "hidden", minHeight: 95, marginBottom: 10 },
  optionPhoto: { width: 81, height: 81, borderRadius: 14, overflow: "hidden", backgroundColor: color.ice },
  optionName: { fontFamily: INTER.bold, fontSize: 18, fontWeight: "700", color: stay.ink, letterSpacing: -0.45, lineHeight: 24, marginBottom: 4 },
  optionCaption: { fontFamily: INTER.regular, fontSize: 14, color: stay.ink, letterSpacing: -0.4, lineHeight: 19 },
  tick: { width: 23, height: 23, borderRadius: 12, marginRight: 6, alignItems: "center", justifyContent: "center" },
  good: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 46, borderRadius: 17, paddingHorizontal: 14 },
  goodText: { fontFamily: INTER.bold, fontSize: 15, fontWeight: "700", letterSpacing: -0.45, lineHeight: 20 },
  note: { fontFamily: INTER.regular, fontSize: 13, color: stay.sub, letterSpacing: -0.45, lineHeight: 17, paddingHorizontal: 7, textAlign: "center" },
  pairs: { flexDirection: "row", flexWrap: "wrap", paddingVertical: 6, paddingHorizontal: 13 },
  pair: { width: "50%", flexDirection: "row", alignItems: "center", gap: 10, minHeight: 61, paddingLeft: 4 },
  pairLabel: { fontFamily: INTER.regular, fontSize: 14, color: stay.sub, letterSpacing: -0.45, lineHeight: 19 },
  pairValue: { fontFamily: INTER.bold, fontSize: 17, fontWeight: "700", color: stay.ink, letterSpacing: -0.45, lineHeight: 23 },
  result: { borderRadius: 18, borderWidth: 1, borderColor: stay.cardEdge, overflow: "hidden", boxShadow: stay.cardShadow },
  resultPhoto: { height: 143, backgroundColor: color.ice },
  resultRight: { position: "absolute", right: 12, top: 12 },
  hotelText: { gap: 2, paddingHorizontal: 15, minHeight: 65, paddingVertical: 10 },
  hotelName: { fontFamily: INTER.bold, fontSize: 20, fontWeight: "700", color: stay.ink, letterSpacing: -0.8, lineHeight: 27 },
  hotelCaption: { fontFamily: INTER.regular, fontSize: 14, color: stay.sub, letterSpacing: -0.45, lineHeight: 19 },
  hotelPrice: { marginTop: 3, fontFamily: INTER.bold, fontSize: 17, fontWeight: "700", color: stay.ink, letterSpacing: -0.6, lineHeight: 23 },
  body: { borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingHorizontal: 19, paddingTop: 18, marginTop: -36, overflow: "hidden", boxShadow: "0 -3px 18px rgba(66,32,8,0.125)" },
  listEnd: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, minHeight: 41 },
  listEndText: { fontFamily: INTER.bold, fontSize: 14, fontWeight: "700", letterSpacing: -0.45, lineHeight: 19 },
}));
