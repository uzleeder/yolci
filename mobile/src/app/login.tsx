import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Image, Linking, Pressable, Text, TextInput, View } from "react-native";
import { Button, Card, ErrorText, Field, Icon, Screen, Segmented, Small, Wordmark } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { taxi } from "@/lib/taxi";
import { color, font, radius, space, touch } from "@/theme";
import { framedAsDriver } from "@/lib/frame";
import { INTER } from "@/lib/typeface";

/**
 * Login and registration with the phone number and a one-time SMS code. Registration asks for the
 * name first; both end in the same verification. Recovery is the same: a code to the number.
 *
 * Telegram leads, above the phone form, but only when the server says the bot is configured
 * (`config.telegram_login`): it opens the Yölçi bot, which confirms the number, while this screen
 * asks the API until the sign-in completes. The phone form stays below the divider, because
 * Telegram reaches only people who have it. There is no Google button: Yölçi has no Google sign-in,
 * and a button that cannot sign anybody in does not belong on this screen.
 */
/** Where signing in lands. The preview's driver phone opens on the driver's own screen, since
 *  that is the whole reason for the second phone; every other copy opens on the passenger home. */
const HOME = (framedAsDriver ? "/(tabs)/driver" : "/(tabs)") as never;

export default function Login() {
  const { t, config, signIn, refreshMe } = useApp();
  // The server decides how long a sign-in code is; six until its config has arrived.
  const codeDigits = config?.otp_digits ?? 6;
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const complete = useCallback((hasName: boolean) => {
    if (returnTo === "stay" && router.canGoBack()) {
      if (hasName) router.back();
      else router.replace("/name?returnTo=stay");
    } else if (returnTo === "driver") {
      router.replace(hasName ? "/(tabs)/driver" : "/name?returnTo=driver");
    } else router.replace(hasName ? HOME : "/name");
  }, [returnTo]);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [digits, setDigits] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const send = useAction();
  const verify = useAction();
  const telegram = useAction();
  const [tgCode, setTgCode] = useState<string | null>(null);
  const [tgExpired, setTgExpired] = useState(false);
  const codeInput = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const pretty = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");

  const finish = useCallback(
    async (token: string, who: { display_name: string | null }) => {
      await signIn(token);
      complete(!!who.display_name);
    },
    [signIn, complete],
  );

  /** While a Telegram sign-in is open, ask the API every two seconds whether it completed. */
  useEffect(() => {
    if (!tgCode) return;
    let stop = false;
    const timer = setInterval(async () => {
      try {
        const r = await taxi.telegramFinish(tgCode);
        if (stop) return;
        if ("token" in r) {
          clearInterval(timer);
          setTgCode(null);
          await finish(r.token, r.user);
        }
      } catch {
        // 410 Gone: the code ran out. Anything else is a hiccup worth one more try.
        if (stop) return;
        clearInterval(timer);
        setTgCode(null);
        setTgExpired(true);
      }
    }, 2000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [tgCode, finish]);

  async function startTelegram() {
    setTgExpired(false);
    const r = await telegram.run(() => taxi.telegramStart());
    if (!r) return;
    setTgCode(r.code);
    await Linking.openURL(r.bot_url).catch(() => undefined);
  }

  async function requestCode() {
    const r = await send.run(() => taxi.smsSend(`+998${digits}`));
    if (r) {
      setSentTo(r.phone);
      setWait(r.resend_after_seconds);
      setCode("");
      setTimeout(() => codeInput.current?.focus(), 100);
    }
  }

  async function confirm(value = code) {
    if (!sentTo || value.length !== codeDigits) return;
    const r = await verify.run(() => taxi.smsVerify(sentTo, value));
    if (!r) return;
    await signIn(r.token);
    if (!r.user.display_name && name.trim().length >= 2) {
      await taxi.setName(name.trim()).catch(() => undefined);
      await refreshMe();
      complete(true);
      return;
    }
    complete(!!r.user.display_name);
  }

  const header = (
    <View style={{ alignItems: "center", gap: space.sm, marginTop: space.sm }}>
      {sentTo ? (
        <>
          <LinearGradient colors={["#2BD49A", color.success]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 96, height: 96, borderRadius: 30, alignItems: "center", justifyContent: "center" }}>
            <Icon name="shield-checkmark" size={56} tint={color.white} />
          </LinearGradient>
          <Text style={[font.title, { color: color.navy, textAlign: "center" }]}>{t("verifyPhone")}</Text>
        </>
      ) : (
        <LinearGradient colors={[color.headerFrom, color.btnFrom]} start={{x:0,y:0}} end={{x:1,y:1}} style={{ width: "100%", borderRadius: radius.xl, paddingLeft: 20, overflow: "hidden", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Wordmark onDark size={42} />
          <Image alt="" source={require("../../assets/sangardak/booking.webp")} resizeMode="contain" style={{ width: "49%", height: 152, marginTop: 6 }} />
        </LinearGradient>
      )}
    </View>
  );

  // Telegram leads, as the fastest way in for anyone who already has it; the phone form follows
  // the divider. Both are shown: Telegram reaches only people who have it.
  const telegramWay = config?.telegram_login ? (
    <>
      <Button
        label={t("continueTelegram")}
        icon="paper-plane"
        busy={telegram.busy || tgCode !== null}
        onPress={startTelegram}
      />
      {tgCode !== null && (
        <>
          <Small style={{ textAlign: "center" }}>{t("telegramWaiting")}</Small>
          <Pressable
            accessibilityRole="button"
            onPress={() => setTgCode(null)}
            style={{ alignItems: "center", minHeight: touch, justifyContent: "center" }}
          >
            <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{t("telegramCancel")}</Text>
          </Pressable>
        </>
      )}
      {tgExpired && (
        <Text style={{ fontFamily: INTER.bold, color: color.error, fontWeight: "600", textAlign: "center" }} accessibilityRole="alert">
          {t("telegramExpired")}
        </Text>
      )}
      <ErrorText error={telegram.error} />
    </>
  ) : null;

  const orPhone = telegramWay ? (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <View style={{ flex: 1, height: 1, backgroundColor: color.line }} />
      <Small>{t("orWithPhone")}</Small>
      <View style={{ flex: 1, height: 1, backgroundColor: color.line }} />
    </View>
  ) : null;

  if (config && !config.sms_login) {
    return (
      <Screen>
        {header}
        <Card>
          <Icon name="time-outline" size={32} />
          <Text style={font.body}>{t("smsOff")}</Text>
        </Card>
        {telegramWay}
      </Screen>
    );
  }

  if (sentTo) {
    // As many boxes as the server issues digits -- drawing six for a four-digit code would
    // leave two empty squares that never fill, and the eye reads that as a broken screen.
    const boxes = Array.from({ length: codeDigits }, (_, i) => code[i] ?? "");
    return (
      <Screen>
        {header}
        <Text style={[font.body, { textAlign: "center", color: color.muted }]}>{t("enterCodeSent", { phone: sentTo })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t("codeTitle")} onPress={() => codeInput.current?.focus()} style={{ flexDirection: "row", justifyContent: "center", gap: space.sm }}>
          {boxes.map((d, i) => (
            <View key={i} style={{ width: 46, height: 58, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 2, borderColor: i === code.length ? color.primary : color.line, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: INTER.bold, fontSize: 26, fontWeight: "800", color: color.navy }}>{d}</Text>
            </View>
          ))}
        </Pressable>
        <TextInput
          ref={codeInput}
          value={code}
          onChangeText={(v) => {
            const next = v.replace(/\D/g, "").slice(0, codeDigits);
            setCode(next);
            if (next.length === codeDigits) confirm(next);
          }}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          maxLength={codeDigits}
          autoFocus
          accessibilityLabel={t("codeTitle")}
          style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
        />
        <Text style={{ textAlign: "center", color: color.muted }}>
          {wait > 0 ? t("resendIn", { s: wait }) : ""}
        </Text>
        <ErrorText error={verify.error ?? send.error} />
        <Button label={t("verify")} busy={verify.busy} disabled={code.length !== codeDigits} onPress={() => confirm()} />
        {wait <= 0 && <Button kind="secondary" label={t("resend")} busy={send.busy} onPress={requestCode} />}
        <Pressable accessibilityRole="button" onPress={() => setSentTo(null)} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }}>
          <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{t("changePhone")}</Text>
        </Pressable>
        {config?.sms_development && (
          <Small style={{ textAlign: "center" }}>
            {config.sms_dev_code ? t("devFixedCode", { code: config.sms_dev_code }) : t("devCode")}
          </Small>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <Segmented value={mode} onChange={setMode} options={[{ value: "login", label: t("login") }, { value: "register", label: t("register") }]} />
      {telegramWay}
      {orPhone}
      <Card>
        {mode === "register" && <Field label={t("fullName")} value={name} onChangeText={setName} autoComplete="name" maxLength={80} />}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, borderWidth: 1, borderColor: color.line, borderRadius: radius.md, backgroundColor: color.surface, paddingHorizontal: space.md, minHeight: touch + 6 }}>
          <Icon name="call-outline" size={20} />
          <Text style={[font.h2, { color: color.navy }]}>+998</Text>
          <TextInput
            value={pretty(digits)}
            onChangeText={(v) => setDigits(v.replace(/\D/g, "").slice(0, 9))}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            placeholder="90 123 45 67"
            placeholderTextColor={color.muted}
            accessibilityLabel={t("phoneTitle")}
            style={[font.h2, { flex: 1, minWidth: 0, width: "100%", paddingVertical: space.sm }]}
          />
        </View>
        <Small>{t("phoneHint", { n: codeDigits })}</Small>
        <ErrorText error={send.error} />
        <Button
          label={t("sendOtp")}
          icon="arrow-forward"
          busy={send.busy}
          disabled={digits.length !== 9 || (mode === "register" && name.trim().length < 2)}
          onPress={requestCode}
        />
      </Card>
      <Small style={{ textAlign: "center" }}>{t("terms")}</Small>
      <Small style={{ textAlign: "center" }}>{t("privacy")}</Small>
    </Screen>
  );
}
