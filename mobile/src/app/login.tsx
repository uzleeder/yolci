import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Button, Card, ErrorText, Field, Icon, Screen, Segmented, Small, Wordmark } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { taxi } from "@/lib/taxi";
import { color, font, radius, space, touch } from "@/theme";

/**
 * Login and registration with the phone number and a one-time SMS code. Registration asks for the
 * name first; both end in the same verification. Recovery is the same: a code to the number.
 */
export default function Login() {
  const { t, config, signIn, refreshMe } = useApp();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [digits, setDigits] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const send = useAction();
  const verify = useAction();
  const codeInput = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const pretty = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");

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
    if (!sentTo || value.length !== 6) return;
    const r = await verify.run(() => taxi.smsVerify(sentTo, value));
    if (!r) return;
    await signIn(r.token);
    if (!r.user.display_name && name.trim().length >= 2) {
      await taxi.setName(name.trim()).catch(() => undefined);
      await refreshMe();
    }
    router.replace(r.user.display_name || name.trim().length >= 2 ? "/(tabs)" : "/name");
  }

  const header = (
    <View style={{ alignItems: "center", gap: space.sm, marginTop: space.xl }}>
      {sentTo ? (
        <>
          <LinearGradient colors={["#2BD49A", color.success]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 96, height: 96, borderRadius: 30, alignItems: "center", justifyContent: "center" }}>
            <Icon name="shield-checkmark" size={56} tint={color.white} />
          </LinearGradient>
          <Text style={[font.title, { color: color.navy, textAlign: "center" }]}>{t("verifyPhone")}</Text>
        </>
      ) : (
        <Wordmark size={60} />
      )}
    </View>
  );

  if (config && !config.sms_login) {
    return (
      <Screen>
        {header}
        <Card>
          <Icon name="time-outline" size={32} />
          <Text style={font.body}>{t("smsOff")}</Text>
        </Card>
      </Screen>
    );
  }

  if (sentTo) {
    const boxes = Array.from({ length: 6 }, (_, i) => code[i] ?? "");
    return (
      <Screen>
        {header}
        <Text style={[font.body, { textAlign: "center", color: color.muted }]}>{t("enterCodeSent", { phone: sentTo })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t("codeTitle")} onPress={() => codeInput.current?.focus()} style={{ flexDirection: "row", justifyContent: "center", gap: space.sm }}>
          {boxes.map((d, i) => (
            <View key={i} style={{ width: 46, height: 58, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 2, borderColor: i === code.length ? color.primary : color.line, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 26, fontWeight: "800", color: color.navy }}>{d}</Text>
            </View>
          ))}
        </Pressable>
        <TextInput
          ref={codeInput}
          value={code}
          onChangeText={(v) => {
            const next = v.replace(/\D/g, "").slice(0, 6);
            setCode(next);
            if (next.length === 6) confirm(next);
          }}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          maxLength={6}
          autoFocus
          accessibilityLabel={t("codeTitle")}
          style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
        />
        <Text style={{ textAlign: "center", color: color.muted }}>
          {wait > 0 ? t("resendIn", { s: wait }) : ""}
        </Text>
        <ErrorText error={verify.error ?? send.error} />
        <Button label={t("verify")} busy={verify.busy} disabled={code.length !== 6} onPress={() => confirm()} />
        {wait <= 0 && <Button kind="secondary" label={t("resend")} busy={send.busy} onPress={requestCode} />}
        <Pressable accessibilityRole="button" onPress={() => setSentTo(null)} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: color.primary, fontWeight: "700" }}>{t("changePhone")}</Text>
        </Pressable>
        {config?.sms_development && <Small style={{ textAlign: "center" }}>{t("devCode")}</Small>}
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <Segmented value={mode} onChange={setMode} options={[{ value: "login", label: t("login") }, { value: "register", label: t("register") }]} />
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
        <Small>{t("phoneHint")}</Small>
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
