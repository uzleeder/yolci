import { LinearGradient } from "expo-linear-gradient";
import { Redirect } from "expo-router";
import { Text, View } from "react-native";
import { BoardNote, BoardRow } from "@/components/boards";
import { Card, ErrorText, Icon, Loading, Money, Screen, Small } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { taxi } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";

export default function Earnings() {
  const { driverStatus } = useApp();
  return driverStatus === "approved" ? <DriverEarnings /> : <Redirect href="/(tabs)/driver" />;
}

function DriverEarnings() {
  const { t } = useApp();
  const { data, error, reload, busy } = useLoad(taxi.earnings);
  return (
    <Screen surface="drive" title={t("navEarnings")} onRefresh={reload} refreshing={busy}>
      <ErrorText error={error} />
      {!data && !error && <Loading />}
      {data && <>
        <LinearGradient colors={[color.headerFrom, color.btnFrom]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ borderRadius: radius.xl, padding: space.xl, gap: space.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name="wallet-outline" tint="white" size={24} />
            <Text style={{ ...font.h3, color: "white" }}>{t("netEarnings")}</Text>
          </View>
          <Money amount={data.net} style={{ ...font.title, color: "white" }} />
          <Small style={{ color: "white" }}>{t("paidRecorded", { n: data.paid_bookings, u: data.unpaid_bookings })}</Small>
        </LinearGradient>
        <Card style={{ paddingVertical: 0 }}>
          <BoardRow label={t("fareGross")} icon="receipt-outline" value={<Money amount={data.gross} />} />
          <BoardRow label={t("fareFees")} icon="calculator-outline" value={<Money amount={data.platform_fees} />} />
          <BoardRow label={t("completed")} icon="checkmark-circle-outline" value={<Text style={font.h3}>{data.completed_bookings}</Text>} last />
        </Card>
        <BoardNote text={t("earningsNote")} />
      </>}
    </Screen>
  );
}
