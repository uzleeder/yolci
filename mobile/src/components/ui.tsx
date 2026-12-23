/**
 * Yölçi interface kit: frosted cards, clear buttons, form fields, the place picker, date chips.
 * Text always comes from the translation table (lib/strings.ts) via useApp().t.
 */
import { type ReactNode, type RefObject, createContext, useContext, useDeferredValue, useId, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DrivePage, DriveSheet } from "@/components/driver";
import { useOverlay } from "@/components/Overlay";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "@/lib/api";
import { GlassLayers, PageBackground, Sheet } from "@/components/Glass";
import { useApp, type ThemePref } from "@/lib/state";
import { TX, type Lang, type TxKey } from "@/lib/strings";
import { som, tashkentDate, tashkentDay, type Place } from "@/lib/taxi";
import { BUTTON_SHADOW, glassButtonShadow, color, currentTheme, drive, drop, font, radius, shadowOf, sheen, space, themedStyles, touch } from "@/theme";
import { INTER } from "@/lib/typeface";

export function Screen({
  children,
  scroll = true,
  onRefresh,
  refreshing,
  title,
  right,
  onBack,
  surface = "ride",
  scrollRef,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Which of the design's two systems to draw in. Driver screens pass "drive". */
  surface?: SurfaceKind;
  /** For a screen that opens a panel: it can then bring what it opened into view. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Pass this and the header is drawn the design's way: on the page, above the sheet, in white. */
  title?: string;
  right?: ReactNode;
  onBack?: () => void;
}) {
  const onDrive = surface === "drive";
  // A titled screen is an inner page, and the design does not sheet those: the content sits
  // straight on the page wash, header and all. Only the hero screens -- the ones that open with
  // a picture and pass no title -- keep the rounded sheet, because there the sheet is what
  // separates the content from the picture.
  const inner = title !== undefined;
  const body = <View style={styles.screenBody}>{children}</View>;
  // The design's own structure: a coloured page, and the content inside a sheet whose two top
  // corners are rounded to 36. Glass also needs something behind it to blur -- on a flat
  // background every surface reads as a plain translucent box rather than as frosted.
  return (
    <Surface kind={surface}>
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {onDrive ? <DrivePage /> : <PageBackground sheet={inner} />}

      {title !== undefined && <PageHeader title={title} right={right} onBack={onBack} />}
      <Bare bare={inner && !onDrive} surface={surface} style={{ marginTop: inner ? 0 : space.sm }}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {onRefresh && (
            <Pressable onPress={onRefresh} accessibilityRole="button" style={styles.refresh}>
              {refreshing ? <ActivityIndicator color={color.primary} /> : <Text style={styles.refreshText}>↻</Text>}
            </Pressable>
          )}
          {body}
        </ScrollView>
      ) : (
        body
      )}
      </Bare>
    </SafeAreaView>
    </Surface>
  );
}

/** The sheet, or nothing at all where the design puts the content straight on the page. */
function Bare({ bare, surface, style, children }: { bare: boolean; surface: SurfaceKind; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (bare) return <View style={[{ flex: 1 }, style]}>{children}</View>;
  return <SheetFor surface={surface} style={style}>{children}</SheetFor>;
}

/** The sheet for whichever system the screen is in: the two are different shapes, not tints. */
function SheetFor({ surface, style, children }: { surface: SurfaceKind; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (surface === "drive") return <DriveSheet style={style}>{children}</DriveSheet>;
  return <Sheet style={style}>{children}</Sheet>;
}

/**
 * Which of the design's two systems a screen is drawn in.
 *
 * The file gives the driver a system of its own, and the difference is not a colour: smaller
 * type, a tighter card on a lighter shadow, a taller-cornered button. Rather than a driver copy
 * of every component -- two things to keep in step, and one of them always behind -- the shared
 * parts read the surface they are standing on. A driver screen wraps itself once, in its shell,
 * and everything inside comes out in the driver's system.
 */
export type SurfaceKind = "ride" | "drive";
const SurfaceContext = createContext<SurfaceKind>("ride");
export const useSurface = () => useContext(SurfaceContext);
export function Surface({ kind, children }: { kind: SurfaceKind; children: ReactNode }) {
  return <SurfaceContext.Provider value={kind}>{children}</SurfaceContext.Provider>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  // Both sides are glass. They differ in density, not in material: the driver's corner is 24
  // against the passenger's 26, and its rows sit closer together.
  if (useSurface() === "drive") {
    return (
      <View style={[styles.dCard, style]}>
        <GlassLayers corner={18} surface="drive" />
        {children}
      </View>
    );
  }

  return (
    <View style={[styles.card, style]}>
      <GlassLayers />
      {children}
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text style={font.title} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return (
    <Text style={[font.h2, { marginTop: space.sm }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Small({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[font.small, style]}>{children}</Text>;
}

/**
 * Every button in Yölçi is a piece of glass: a frosted pane with a lit top edge and a gloss curving
 * down its face, so a button reads as a raised surface rather than as a painted rectangle.
 *
 * The three kinds differ in what is behind the glass, not in whether they are glass:
 *
 * `secondary` is the pane alone, so the page shows through it.
 *
 * `primary` carries the accent behind the glass. It stays nearly opaque, because a primary action
 * is the one thing on the screen that has to be found at a glance, and over the app's pale pages a
 * see-through primary is neither findable nor legible: its white label would fall below the 4.5:1
 * the rest of the app holds to. The glass is what it shares with the others; the accent is what
 * makes it the one to press.
 *
 * `danger` carries a wash of the error colour, which is enough to mark it without shouting, since
 * it is usually sitting next to the action someone actually wants.
 */
export function Button({
  label,
  onPress,
  kind = "primary",
  disabled,
  busy,
  style,
  icon,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  kind?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const primary = kind === "primary";
  const danger = kind === "danger";
  const onDrive = useSurface() === "drive";
  const ink = onDrive && primary ? "#FFFFFF" : primary ? color.white : danger ? color.error : color.navy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy) }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        onDrive ? styles.dBtn : styles.btn,
        // The rim. On a filled button it is the lit top edge of the orange itself; on glass it
        // is near-white, because there is no fill to catch the light.
        { borderColor: primary ? color.sunset3 : color.btnRim },
        !primary && { boxShadow: glassButtonShadow() },
        (disabled || busy) && { opacity: 0.5 },
        pressed && { opacity: 0.88, transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      {!onDrive && <GlassLayers tone={primary ? "deep" : "btn"} corner={radius.pill} sheen={false} />}
      {primary && onDrive && (
        <LinearGradient
          colors={[color.sunset1, color.sunset2]}
          locations={[0, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      {!primary && onDrive && <GlassLayers tone="btn" corner={30} sheen={false} surface="drive" />}
      {primary && !onDrive && (
        <LinearGradient
          colors={[color.sunset1, color.sunset2]}
          locations={[0, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      {danger && <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(201,43,69,0.10)" }]} />}
      {/* The gloss: bright along the top edge, fading out by the middle. It is what makes the face
          of the button look curved instead of flat, and it goes over the fill, never under it. */}
      <LinearGradient
        colors={
          primary
            ? ["rgba(255,255,255,0.46)", "rgba(255,255,255,0.10)", "transparent"]
            : ["rgba(255,255,255,0.58)", "rgba(255,255,255,0.08)", "transparent"]
        }
        locations={[0, primary ? 0.42 : 0.5, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          {icon && <Ionicons name={icon} size={18} color={ink} />}
          <Text style={[styles.btnText, { color: ink }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * A header control: the small pane of glass the design calls a hub. Round when it holds only an
 * icon, a pill when it carries a word, and 44 either way, which is the smallest thing a thumb can
 * be asked to hit.
 *
 * `dot` is the unread mark. It is a mark, not a count: the count belongs on the screen the hub
 * opens, where there is room to say what it counts.
 */
export function Hub({
  icon,
  label,
  onPress,
  accessibilityLabel,
  dot,
  onDark,
}: {
  icon: IconName;
  label?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  dot?: boolean;
  /** On the home hero, which the design paints near-black: white glass instead of white paper. */
  onDark?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        {
          height: 44, minWidth: 44, borderRadius: 32, flexDirection: "row", alignItems: "center",
          justifyContent: "center", gap: 6, paddingHorizontal: label ? 13 : 0,
          backgroundColor: onDark ? "rgba(255,255,255,0.13)" : color.btnGlass,
          borderWidth: 1,
          // Over the dark hero the rim is the only thing holding the shape, so it stays as it
          // was. On paper it takes the same near-white hairline and the same drop as every
          // other button, so a round one and a pill one are plainly the same material.
          borderColor: onDark ? "rgba(255,255,255,0.34)" : color.btnRim,
          boxShadow: onDark
            ? "inset 0 1.5px 2px rgba(255,255,255,0.26), 0 6px 14px rgba(0,0,0,0.20)"
            : glassButtonShadow(),
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Ionicons name={icon} size={19} color={onDark ? "#FFFFFF" : color.hubInk} />
      {label ? (
        <Text style={{ fontFamily: INTER.bold, fontSize: 14, fontWeight: "700", letterSpacing: -0.3, color: onDark ? "#FFFFFF" : color.hubInk }}>{label}</Text>
      ) : null}
      {dot ? (
        <View
          style={{
            position: "absolute", right: 9, top: 8, width: 8, height: 8, borderRadius: 4,
            backgroundColor: color.warning, borderWidth: 2, borderColor: color.surface,
          }}
        />
      ) : null}
    </Pressable>
  );
}

export function Field({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={color.muted} accessibilityLabel={label} {...props} style={[styles.input, props.style]} />
    </View>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  const { t } = useApp();
  if (!error) return null;
  const message =
    error instanceof ApiError ? (error.status === 0 ? t("offline") : error.message) : t("error");
  const fields = error instanceof ApiError ? error.details.map((d) => d.message).filter(Boolean) : [];
  return (
    <View style={styles.error} accessibilityRole="alert">
      <Text style={{ fontFamily: INTER.bold, color: color.error, fontWeight: "600" }}>{message}</Text>
      {fields.length > 0 && <Text style={{ fontFamily: INTER.regular, color: color.error, fontSize: 12 }}>{fields.join(" · ")}</Text>}
    </View>
  );
}

export function Money({ amount, style }: { amount: number; style?: object }) {
  const { lang } = useApp();
  return <Text style={[font.money, style]}>{som(amount)} {lang === "ru" ? "сум" : lang === "uz" ? "söm" : "soʻm"}</Text>;
}

// The pills' two colours, ink over fill. These were written as pale literals -- a mint and a
// cream -- which is right on paper and is a lit lozenge on charcoal. The palette already
// carries both halves for both themes (successSoft and warnSoft), so the pills ask it.
const tones = (): Record<string, [string, string]> => {
  const good: [string, string] = [color.success, color.successSoft];
  const waiting: [string, string] = [color.warnInk, color.warnSoft];
  const going: [string, string] = [color.primary, color.ice];
  return {
    confirmed: good,
    completed: good,
    approved: good,
    accepted: good,
    published: going,
    in_progress: going,
    pending: waiting,
    awaiting_payment: waiting,
    submitted: waiting,
    open: waiting,
  };
};

export function Status({ status }: { status: string }) {
  const { t } = useApp();
  const [fg, bg] = tones()[status] ?? [color.muted, "#EEF1F6"];
  const key = `status.${status}` as TxKey;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={{ fontFamily: INTER.bold, color: fg, fontSize: 12, fontWeight: "700" }}>{key in TX ? t(key) : status}</Text>
    </View>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.value }}
          onPress={() => onChange(o.value)}
          style={[styles.segmentItem, value === o.value && styles.segmentActive]}
        >
          <Text style={[styles.segmentText, value === o.value && { color: color.white }]} numberOfLines={1}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Stepper({ label, value, min = 1, max = 8, onChange }: { label: string; value: number; min?: number; max?: number; onChange: (v: number) => void }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable accessibilityRole="button" accessibilityLabel="−" onPress={() => onChange(Math.max(min, value - 1))} style={styles.stepBtn}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text style={[font.h2, { minWidth: 32, textAlign: "center" }]} accessibilityLiveRegion="polite">
          {value}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="+" onPress={() => onChange(Math.min(max, value + 1))} style={styles.stepBtn}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** The next `days` days in Tashkent as chips (no native date picker needed). */
export function DateChips({ label, value, onChange, days = 14 }: { label: string; value: string; onChange: (d: string) => void; days?: number }) {
  const { lang } = useApp();
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => tashkentDate(i)), [days]);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {dates.map((d) => {
          const active = d === value;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(d)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && { color: color.white }]}>{tashkentDay(`${d}T07:00:00Z`, lang)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** "HH:MM" with a numeric keyboard; returns "" until valid. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field
      label={label}
      value={value}
      keyboardType="numbers-and-punctuation"
      maxLength={5}
      placeholder="08:00"
      onChangeText={(v) => {
        const digits = v.replace(/\D/g, "").slice(0, 4);
        onChange(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
      }}
    />
  );
}

export const validTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** Full-screen place selection: search, the pilot region's places ("Popular") or all, then Select. */
export function PlacePicker({
  label,
  value,
  onChange,
  places,
  icon = "location",
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  places: Place[];
  icon?: IconName;
}) {
  const { t } = useApp();
  const pickerId = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"popular" | "all">("popular");
  const [pick, setPick] = useState(value);
  const chosen = places.find((p) => p.id === value);
  // Typing and filtering are deliberately on different clocks. The box keeps `q` and repaints at
  // once; the list reads a deferred copy and catches up when React has a moment. Without that,
  // every keystroke re-sorted a few hundred places before the character appeared, and fast typing
  // dropped letters -- "Sariosiyo" arriving as "aisyo", every other letter lost, because each
  // keystroke was read against a value the previous one had not finished writing.
  const typed = useDeferredValue(q);
  // Sorting depends only on the places, so it happens once rather than on every keystroke.
  const ordered = useMemo(
    () => [...places].sort((a, b) => Number(b.home) - Number(a.home) || a.name.localeCompare(b.name)),
    [places],
  );
  const list = useMemo(() => {
    const needle = typed.trim().toLowerCase();
    // Aliases are searched with the name: a passenger looking for Termiz shahri is as likely to
    // type Termez or Термез, and finding nothing would tell them the city is not served.
    if (needle)
      return ordered.filter((p) =>
        `${p.name} ${p.region} ${(p.aliases ?? []).join(" ")}`.toLowerCase().includes(needle),
      );
    return scope === "all" ? ordered : ordered.filter((p) => p.home);
  }, [ordered, typed, scope]);

  // The chooser covers the app, not the browser window: a Modal would mount outside the frame.
  useOverlay(
    `place:${pickerId}`,
    open,
      <SafeAreaView style={{ flex: 1, backgroundColor: color.background }}>
        <View style={{ padding: space.lg, gap: space.md, flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("close")} onPress={() => setOpen(false)} style={{ padding: space.xs }}>
              <Ionicons name="chevron-back" size={26} color={color.navy} />
            </Pressable>
            <Text style={[font.h2, { flex: 1, textAlign: "center" }]}>{t("selectLocation")}</Text>
            <View style={{ width: 34 }} />
          </View>
          <View style={[styles.input, { flexDirection: "row", alignItems: "center", gap: space.sm }]}>
            <Ionicons name="search" size={18} color={color.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={t("searchPlace")}
              placeholderTextColor={color.muted}
              accessibilityLabel={t("searchPlace")}
              style={{ fontFamily: INTER.regular, flex: 1, minWidth: 0, fontSize: 16, color: color.text, minHeight: 40 }}
            />
          </View>
          <Segmented value={scope} onChange={setScope} options={[{ value: "popular", label: t("popularTab") }, { value: "all", label: t("allTab") }]} />
          <FlatList
            data={list}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              q.trim() ? (
                <View style={{ alignItems: "center", gap: space.sm, paddingVertical: space.xxl }}>
                  <Ionicons name="search-outline" size={34} color={color.muted} />
                  <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700", textAlign: "center" }]}>
                    {t("noPlaceFound", { q: q.trim() })}
                  </Text>
                  {/* Half the misses are someone looking for a place the pilot does not serve, so
                      say which places are on offer rather than only that this one is not. */}
                  <Small style={{ textAlign: "center" }}>{t("noPlaceHint")}</Small>
                  <Button kind="secondary" label={t("clearSearch")} onPress={() => setQ("")} />
                </View>
              ) : (
                <View />
              )
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: item.id === pick }}
                onPress={() => setPick(item.id)}
                style={[styles.placeRow, item.id === pick && { backgroundColor: color.ice, borderRadius: radius.md }]}
              >
                <Ionicons name="location" size={20} color={color.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "600" }]}>{item.name}</Text>
                  <Small>{item.region}</Small>
                </View>
                {item.id === pick && <Ionicons name="checkmark-circle" size={22} color={color.primary} />}
              </Pressable>
            )}
          />
          <Button
            label={t("selectLocation")}
            disabled={!pick}
            onPress={() => {
              onChange(pick);
              setOpen(false);
              setQ("");
            }}
          />
        </View>
      </SafeAreaView>,
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${chosen?.name ?? t("choose")}`}
        onPress={() => {
          setPick(value);
          setOpen(true);
        }}
        style={styles.pickRow}
      >
        <View style={styles.pickIcon}>
          <Ionicons name={icon} size={18} color={color.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: INTER.regular, fontSize: 12, color: color.muted }}>{label}</Text>
          <Text style={{ fontFamily: INTER.bold, fontSize: 16, fontWeight: "700", color: chosen ? color.text : color.muted }} numberOfLines={1}>
            {chosen ? chosen.name : t("choose")}
          </Text>
        </View>
      <Ionicons name="chevron-forward" size={18} color={color.muted} />
    </Pressable>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <Card style={{ alignItems: "center" }}>
      <Text style={[font.small, { textAlign: "center" }]}>{text}</Text>
    </Card>
  );
}

export function Loading() {
  return (
    <View style={{ padding: space.xxl, alignItems: "center" }} accessibilityRole="progressbar">
      <ActivityIndicator color={color.primary} size="large" />
    </View>
  );
}

export function Stars({ rating, count }: { rating: number | null; count: number }) {
  const { t } = useApp();
  return <Small>{rating === null ? t("newRating") : `★ ${rating.toFixed(1)} (${count})`}</Small>;
}

const styles = themedStyles(() => ({
  // The driver system, measured from the design file. Kept beside the passenger ones rather
  // than in a second sheet so that the two stay visible to each other when either is changed.
  dCard: { borderRadius: 18, borderWidth: 1, borderColor: drive.cardEdge, overflow: "hidden", padding: 17, gap: 10, boxShadow: drive.cardShadow },
  dBtn: { height: 55, borderRadius: 30, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 14, borderWidth: 1, borderColor: drive.btnEdge, overflow: "hidden", boxShadow: drive.btnShadow },
  dLine: { flexDirection: "row", alignItems: "center", gap: 11, minHeight: 64, paddingVertical: 11, borderTopWidth: 1, borderTopColor: drive.divider },
  dLineIcon: { width: 38, height: 38, borderRadius: 14, backgroundColor: drive.icFill, alignItems: "center", justifyContent: "center" },
  dLineValue: { fontFamily: INTER.bold, fontSize: 15.5, fontWeight: "700", color: drive.ink, letterSpacing: -0.4, lineHeight: 21 },
  dLineLabel: { fontFamily: INTER.regular, fontSize: 13, color: drive.sub, letterSpacing: -0.22, lineHeight: 18 },
  dNote: { flexDirection: "row", alignItems: "flex-start", gap: 9, borderRadius: 17, borderWidth: 1, borderColor: color.sheetRim, backgroundColor: drive.note, padding: 13 },
  dNoteText: { flex: 1, fontFamily: INTER.regular, fontSize: 14, color: drive.sub, letterSpacing: -0.4, lineHeight: 19 },
  screen: { flex: 1, backgroundColor: color.background },

  scroll: { paddingBottom: 42 },
  screenBody: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, gap: 14 },
  refresh: { alignSelf: "flex-end", paddingHorizontal: space.lg, paddingTop: space.sm, minHeight: 32 },
  refreshText: { fontFamily: INTER.regular, fontSize: 22, color: color.primary },
  card: {
    // No background of its own: GlassLayers paints it, so the card is frosted rather than filled.
    backgroundColor: "transparent",
    borderColor: color.glassEdge,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 17,
    gap: 14,
    ...shadowOf(),
  },
  // The design's button, from its glass layer: `height:56; border-radius:28; border:1px #598fff`
  // over the `--blue` gradient, carrying `--buttonshadow` -- a bright inset along the top, a
  // dark one along the bottom and two outer drops. The card beside it is 25, so the button being
  // 28 is what makes it sit forward of the card rather than flush into it.
  btn: {
    minHeight: 56, borderRadius: radius.btn, paddingHorizontal: 14,
    alignItems: "center", justifyContent: "center", overflow: "hidden",
    borderWidth: 1, borderColor: "rgba(250,104,30,0.55)",
    boxShadow: BUTTON_SHADOW,
  },
  btnText: { fontFamily: INTER.bold, fontSize: 16, fontWeight: "700", letterSpacing: -0.4 },
  label: { fontFamily: INTER.bold, fontSize: 13, color: color.muted, fontWeight: "600" },
  input: { fontFamily: INTER.regular,
    minHeight: touch,
    backgroundColor: color.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: "center",
    fontSize: 16,
    color: color.text,
  },
  error: { backgroundColor: "#FDECEC", borderRadius: radius.md, padding: space.md, gap: 2 },
  badge: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  segment: { flexDirection: "row", backgroundColor: color.surface, borderRadius: radius.pill, padding: 4, borderWidth: 1, borderColor: color.line },
  segmentItem: { flex: 1, minHeight: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm },
  segmentActive: { backgroundColor: color.primary },
  segmentText: { fontFamily: INTER.bold, fontWeight: "700", color: color.navy, fontSize: 14 },
  stepper: { flexDirection: "row", alignItems: "center", gap: space.md },
  stepBtn: { width: touch, height: touch, borderRadius: radius.pill, backgroundColor: color.btnGlass, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.btnRim, boxShadow: glassButtonShadow() },
  stepText: { fontFamily: INTER.bold, fontSize: 24, color: color.primary, fontWeight: "700" },
  chip: { minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: color.btnGlass, borderWidth: 1, borderColor: color.btnRim, justifyContent: "center", boxShadow: glassButtonShadow() },
  chipActive: { backgroundColor: color.primary, borderColor: color.primary },
  chipText: { fontFamily: INTER.bold, fontWeight: "600", color: color.navy },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.btnGlass, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.btnRim, boxShadow: glassButtonShadow() },
  badgeDot: { position: "absolute", top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: color.error, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingVertical: space.sm },
  pageHeader: { flexDirection: "row", alignItems: "center", gap: space.sm, height: 64, paddingHorizontal: 16, paddingBottom: 8 },
  pageHeaderTitle: {
    flex: 1, textAlign: "center", fontFamily: INTER.bold, fontSize: 20, fontWeight: "700",
    // Dark ink, not white: the design's header is a pale warm wash, and white on it is invisible.
    // It was white when the header was near-black navy; the colour changed, so the ink does too.
    color: color.topInk, letterSpacing: -0.6, lineHeight: 22,
  },
  headerCircle: {
    width: 43, height: 43, borderRadius: 22, alignItems: "center", justifyContent: "center",
    backgroundColor: color.hubFill, borderWidth: 1, borderColor: color.hubEdge,
    boxShadow: `inset 0 1px 1px ${sheen(0.5)}, 0 5px 12px ${drop(0.13)}`,
  },
  stepLabel: { fontFamily: INTER.bold, fontSize: 12, fontWeight: "700", color: color.muted, letterSpacing: 0.6, textTransform: "uppercase" },
  bar: { height: 6, borderRadius: radius.pill, backgroundColor: color.ice, overflow: "hidden" },
  line: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 54, paddingVertical: space.sm },
  lineIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" },
  lineValue: { fontFamily: INTER.bold, fontSize: 15, fontWeight: "600", color: color.text },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  note: { flexDirection: "row", gap: space.sm, alignItems: "flex-start", paddingHorizontal: space.xs },
  footer: { gap: space.sm, paddingTop: space.md },
  art: { borderRadius: radius.lg, overflow: "hidden", justifyContent: "flex-start" },
  artImage: { position: "absolute", right: -6, bottom: -4, width: 150, height: 150 },
  menuIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" },
  placeRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, paddingHorizontal: space.sm, minHeight: touch },
  pickRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingVertical: space.sm },
  pickIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" },
}));

export type IconName = keyof typeof Ionicons.glyphMap;

export function Icon({ name, size = 22, tint = color.primary }: { name: IconName; size?: number; tint?: string }) {
  return <Ionicons name={name} size={size} color={tint} />;
}

/** Round icon button with an optional count badge (the bell). */
export function IconButton({ name, onPress, label, badge = 0 }: { name: IconName; onPress: () => void; label: string; badge?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label} (${badge})` : label} onPress={onPress} style={styles.iconBtn}>
      <Ionicons name={name} size={22} color={color.navy} />
      {badge > 0 && (
        <View style={styles.badgeDot}>
          <Text style={{ fontFamily: INTER.bold, color: color.white, fontSize: 11, fontWeight: "800" }}>{badge > 9 ? "9+" : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Horizontal choice chips (categories, filters). */
export function Chips<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={[styles.chip, on && styles.chipActive]}>
            <Text style={[styles.chipText, on && { color: color.white }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A row of a settings-style menu. */
/**
 * A row in the account menu.
 *
 * `art` puts a drawn object in place of the line icon. Four rows have one -- driver mode, the
 * Sangardak houses, the wallet and your bookings -- because those four are what the product is,
 * and a list of twelve identical line icons gives a reader no way to see that. The rest keep
 * the line icon: if everything is a picture, nothing is.
 */
export function MenuRow({ icon, art, label, onPress, badge = 0, danger }: { icon: IconName; art?: number; label: string; onPress: () => void; badge?: number; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menuRow}>
      {art !== undefined ? (
        <Image alt="" source={art} resizeMode="contain" style={{ width: 34, height: 34, marginHorizontal: 2 }} />
      ) : (
        <View style={[styles.menuIcon, danger && { backgroundColor: "#FDECEC" }]}>
          <Ionicons name={icon} size={18} color={danger ? color.error : color.primary} />
        </View>
      )}
      <Text style={[font.body, { flex: 1 }, danger && { fontFamily: INTER.bold, color: color.error, fontWeight: "600" }]}>{label}</Text>
      {badge > 0 && (
        <View style={[styles.badgeDot, { position: "relative", top: 0, right: 0 }]}>
          <Text style={{ fontFamily: INTER.bold, color: color.white, fontSize: 11, fontWeight: "800" }}>{badge}</Text>
        </View>
      )}
      {!danger && <Ionicons name="chevron-forward" size={18} color={color.muted} />}
    </Pressable>
  );
}

/** The brand bar on the main screens: logo, name, and the notifications bell. */
export function BrandBar({ right }: { right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Wordmark size={28} />
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

/** The three interface languages, laid out like ThemePicker so they pair in Settings. */
export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { t, lang, setLang } = useApp();
  const options: { value: Lang; label: string; code: string }[] = [
    { value: "uz", label: "Oʻzbek", code: "UZ" },
    { value: "ru", label: "Русский", code: "RU" },
    { value: "en", label: "English", code: "EN" },
  ];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("language")} style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {options.map((o) => {
        const on = lang === o.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${t("language")}: ${o.label}`}
            onPress={() => setLang(o.value)}
            style={{ flexBasis: "47%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: compact ? 5 : space.sm, minHeight: 44, paddingHorizontal: compact ? 8 : space.md, borderRadius: radius.md, borderWidth: 2, borderColor: on ? color.primary : color.line, backgroundColor: color.surface }}
          >
            <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: on ? color.primary : color.line }}>
              <Text style={{ fontFamily: INTER.bold, fontSize: 9, fontWeight: "900", color: on ? color.white : color.muted }}>{o.code}</Text>
            </View>
            <Text style={{ fontFamily: INTER.bold, flex: 1, fontSize: compact ? 13 : 14, fontWeight: "700", color: color.text }} numberOfLines={compact ? 2 : 1}>
              {o.label}
            </Text>
            {on && <Ionicons name="checkmark-circle" size={18} color={color.primary} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { t, themePref, setThemePref } = useApp();
  const options: { value: ThemePref; label: string; swatch: [string, string] }[] = [
    { value: "system", label: t("themeSystem"), swatch: ["#FF8319", "#130F0D"] },
    { value: "day", label: t("themeDay"), swatch: ["#FF8319", "#CE3500"] },
    { value: "night", label: t("themeNight"), swatch: ["#352A25", "#130F0D"] },
  ];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("theme")} style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {options.map((o) => {
        const on = themePref === o.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${t("theme")}: ${o.label}`}
            onPress={() => setThemePref(o.value)}
            style={{ flexBasis: "47%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: compact ? 5 : space.sm, minHeight: 44, paddingHorizontal: compact ? 8 : space.md, borderRadius: radius.md, borderWidth: 2, borderColor: on ? color.primary : color.line, backgroundColor: color.surface }}
          >
            <LinearGradient colors={o.swatch} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: "rgba(0,0,0,0.12)" }} />
            <Text style={{ fontFamily: INTER.bold, flex: 1, fontSize: compact ? 13 : 14, fontWeight: "700", color: color.text }} numberOfLines={compact ? 2 : 1}>
              {o.label}
            </Text>
            {on && <Ionicons name="checkmark-circle" size={18} color={color.primary} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export function BrandMark({ size }: { size: number }) {
  return (
    <Image
      accessible={false}
      alt=""
      source={require("../../assets/brand-mark.png")}
      style={{ width: size * (372 / 324), height: size }}
      resizeMode="contain"
    />
  );
}

/**
 * The district's own emblem, which sits in the header row of every screen beside the wordmark.
 *
 * Two things were wrong with the first version, and they had different causes.
 *
 * It looked stuck on because it was a large chip centred on a row of its own, with a border and a
 * drop shadow. That is fixed by putting it in the header row at the size of the other controls.
 *
 * It needed a light backing because the artwork was drawn on white and had no alpha channel. That
 * is fixed in the file: assets/sariosiyo.webp has a real alpha channel now, so the emblem can be
 * laid on any colour. The white left inside it is the artwork's own -- snow on the peaks, the
 * fall of the water, the light around the lettering.
 *
 * The backing is still here, and deliberately. "Sariosiyo" is lettered in the same deep navy as
 * the header, so with nothing behind it the word disappears and only the sun and the green verge
 * show. Recolouring the emblem would read it back, but this is the district's own mark and its
 * colours are not ours to change for a presentation. So the plate stays, as a plain light surface
 * with no border and no shadow: enough to carry the mark, not enough to look pasted on.
 */
export function DistrictMark({ width = 78 }: { width?: number }) {
  return (
    <View style={{ backgroundColor: "#FFFFFF", borderRadius: 10, paddingHorizontal: 7, paddingVertical: 4 }}>
      <Image
        accessibilityLabel="Sariosiyo tumani"
        source={require("../../assets/sariosiyo.webp")}
        style={{ width, height: width / (640 / 205) }}
        resizeMode="contain"
      />
    </View>
  );
}

/** Font of the "BOR" in the wordmark (loaded in app/_layout.tsx; the system font is shown until then). */
export const WORDMARK_FONT = "Exo2_800ExtraBold_Italic";

/**
 * The Yölçi wordmark, drawn once as artwork rather than assembled from a mark and live text: the
 * "Y" is two peaks with a road winding between them, which only reads as a Y at the proportions
 * it was drawn at. Two files, because the lettering is near-black by day and near-white at
 * night and a tint cannot turn one into the other. `size` is the artwork's height.
 */
export function Wordmark({ size = 48, onDark }: { size?: number; onDark?: boolean }) {
  const dark = onDark ?? currentTheme() === "night";
  return (
    <Image
      accessible
      accessibilityRole="image"
      accessibilityLabel="Yölçi"
      alt="Yölçi"
      source={dark ? require("../../assets/wordmark-dark.png") : require("../../assets/wordmark.png")}
      style={{ width: size * (946 / 324), height: size }}
      resizeMode="contain"
    />
  );
}

/** Underlined tabs (My Trips: Upcoming / Completed / Cancelled). */
export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: color.line }}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={{ flex: 1, alignItems: "center", paddingVertical: space.md, marginBottom: -1, borderBottomWidth: 3, borderBottomColor: on ? color.primary : "transparent" }}>
            <Text style={{ fontFamily: INTER.regular, fontWeight: on ? "800" : "600", color: on ? color.primary : color.text, fontSize: 14 }} numberOfLines={1}>
              {o.label}
              {o.count ? ` (${o.count})` : ""}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A round tinted icon (notifications, menu rows, journey details). */
export function IconBadge({ name, tint = color.primary, size = 40 }: { name: IconName; tint?: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `${tint}22`, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={name} size={size * 0.5} color={tint} />
    </View>
  );
}

/**
 * The header the design draws on every inner screen: white on the coloured page, above the sheet.
 *
 *   header { height:64px; padding:0 16px 8px; color:white; font-size:19px; font-weight:bold;
 *            letter-spacing:-.6px }
 *   header b { text-shadow: 0 2px 8px #0035928c }
 *   .ic / header .circle { 43px round, linear-gradient(135deg,#fff4,#c9dfff10),
 *            border 1px #ffffff52, box-shadow inset 0 1px 1px #ffffff80, 0 5px 12px #01094120 }
 *
 * The text shadow is not decoration: the page behind it runs from near-black at one corner to a
 * pale blue at the other, and without it the title dissolves where the page goes light.
 */
export function PageHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const { t, lang, setLang } = useApp();
  return (
    <View style={styles.pageHeader}>
      <View style={{ width: 43 }}>
        {onBack && (
          <Pressable accessibilityRole="button" accessibilityLabel={t("back")} onPress={onBack} hitSlop={8} style={styles.headerCircle}>
            <Ionicons name="chevron-back" size={20} color={color.hubInk} />
          </Pressable>
        )}
      </View>
      <Text style={styles.pageHeaderTitle} accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
      <View style={{ width: 43, alignItems: "flex-end" }}>
        {right ?? (
          <Pressable accessibilityRole="button" accessibilityLabel={t("language") + " · " + lang.toUpperCase()}
            onPress={() => setLang(lang === "uz" ? "ru" : lang === "ru" ? "en" : "uz")} style={styles.headerCircle}>
            <Ionicons name="globe-outline" size={18} color={color.hubInk} />
            <Text style={{ color: color.hubInk, fontFamily: INTER.bold, fontSize: 10 }}>{lang.toUpperCase()}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Screen header from the mockups: back button, centred title, optional action on the right. */
export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  const { t } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, gap: space.sm }}>
      <View style={{ width: 44 }}>
        {onBack && (
          <Pressable accessibilityRole="button" accessibilityLabel={t("back")} onPress={onBack} hitSlop={8} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: color.surface, borderWidth: 1, borderColor: color.line }}>
            <Ionicons name="chevron-back" size={20} color={color.navy} />
          </Pressable>
        )}
      </View>

      <Text style={[font.h2, { flex: 1, textAlign: "center" }]} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: 44, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

/**
 * The pieces the design builds its step-by-step screens out of.
 *
 * Every one of them is in the design file as a named block -- `label` + `bar`, `card list > line`,
 * `tag`, `note`, `footer`, `art` -- used on screen after screen. They live here rather than being
 * redrawn per screen so that a change to the kit moves every screen at once, which is the whole
 * point of the design having them.
 */

/** "Step 2 of 3" over a progress bar: the registration and publish chains both run on it. */
export function Steps({ step, of, label = true }: { step: number; of: number; label?: boolean }) {
  const { t } = useApp();
  const share = of > 0 ? Math.max(0, Math.min(1, step / of)) : 0;
  return (
    <View style={{ gap: space.sm }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: of, now: step }}>
      {label && <Text style={styles.stepLabel}>{t("stepOf", { step: String(step), of: String(of) })}</Text>}
      <View style={styles.bar}>
        <LinearGradient
          colors={[color.btnFrom, color.btnTo]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ width: `${share * 100}%`, height: "100%", borderRadius: radius.pill }}
        />
      </View>
    </View>
  );
}

/**
 * One row of a `card list`: an icon, a title with a note under it, and something on the right.
 *
 * `value` is the line's answer and `label` says what it answers, which is the way round the
 * design has it -- the plate is what you are checking, "Plate" is only the caption. Give it
 * `onPress` and it becomes a button with a chevron; give it `tag` and it carries that instead.
 */
export function Line({
  icon,
  value,
  label,
  tag,
  tone,
  onPress,
}: {
  icon: IconName;
  value: string;
  label?: string;
  tag?: string;
  tone?: "good" | "warn";
  onPress?: () => void;
}) {
  const onDrive = useSurface() === "drive";
  const inner = (
    <>
      <View style={onDrive ? styles.dLineIcon : styles.lineIcon}>
        <Ionicons name={icon} size={onDrive ? 19 : 17} color={onDrive ? drive.icInk : color.primary} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={onDrive ? styles.dLineValue : styles.lineValue}>{value}</Text>
        {label ? <Text style={onDrive ? styles.dLineLabel : font.small}>{label}</Text> : null}
      </View>
      {tag ? <Tag label={tag} tone={tone} /> : null}
      {onPress ? <Ionicons name="chevron-forward" size={17} color={onDrive ? drive.sub : color.muted} /> : null}
    </>
  );
  const box = onDrive ? styles.dLine : styles.line;
  if (!onPress) return <View style={box}>{inner}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ? `${value}, ${label}` : value} onPress={onPress} style={box}>
      {inner}
    </Pressable>
  );
}

/** A small pill: the design's `tag`, green when something is done and amber when it is waiting. */
export function Tag({ label, tone }: { label: string; tone?: "good" | "warn" }) {
  const fill = tone === "good" ? color.successSoft : tone === "warn" ? color.warnSoft : color.ice;
  const ink = tone === "good" ? color.success : tone === "warn" ? color.warning : color.primary;
  return (
    <View style={[styles.tag, { backgroundColor: fill }]}>
      <Text style={{ fontFamily: INTER.bold, fontSize: 12, fontWeight: "700", color: ink }}>{label}</Text>
    </View>
  );
}

/** The design's `note`: a quiet line of guidance under a card, with an icon to mark it as such. */
export function Note({ children, icon = "information-circle-outline" }: { children: ReactNode; icon?: IconName }) {
  const onDrive = useSurface() === "drive";
  return (
    <View style={onDrive ? styles.dNote : styles.note}>
      <Ionicons name={icon} size={onDrive ? 18 : 16} color={onDrive ? drive.sub : color.muted} style={{ marginTop: 1 }} />
      <Text style={onDrive ? styles.dNoteText : [font.small, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

/**
 * The design's `footer`: the screen's one action, held at the bottom rather than scrolled to.
 *
 * On a step-by-step screen the button is the whole point of the screen, so it does not wait at
 * the end of a list the way an ordinary form's would.
 */
export function Footer({ children }: { children: ReactNode }) {
  return <View style={styles.footer}>{children}</View>;
}

/** The design's `art` panel: a heading and a caption over a picture, as the finished screens use. */
export function ArtPanel({ title, caption, source, height = 156 }: { title: string; caption?: string; source: number; height?: number }) {
  return (
    <View style={[styles.art, { height }]}>
      <LinearGradient colors={[color.headerFrom, color.headerTo]} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, padding: space.lg, gap: 2 }}>
        <Text style={{ fontFamily: INTER.bold, fontSize: 21, fontWeight: "700", color: color.onDeep, letterSpacing: -0.8 }}>{title}</Text>
        {caption ? <Text style={{ fontFamily: INTER.regular, fontSize: 13, color: color.onDeep, opacity: 0.78 }}>{caption}</Text> : null}
      </View>
      <Image source={source} alt="" accessibilityElementsHidden style={styles.artImage} resizeMode="contain" />
    </View>
  );
}

/** Back, or Home when there is nothing to go back to (a page opened directly in the browser). */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/(tabs)");
}
