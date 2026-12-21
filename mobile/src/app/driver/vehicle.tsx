/**
 * Step 3 of the driver sign-up: the car.
 *
 * The class sits on this screen rather than on one of its own. The design draws a separate
 * "Ride classes" page, but that one is the passenger's -- it explains what economy and comfort
 * mean before a booking. For the driver the class is not a decision about the service, it is a
 * fact about the car in the yard, so it is asked where the rest of the car is asked.
 *
 * Nothing here is submitted. Saving leaves the profile a draft, and the status screen is where
 * it goes for review, because the server refuses a submission that is missing a document and the
 * driver should see that list before pressing anything.
 */
import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Button, Card, Chips, ErrorText, Field, H2, Loading, Note, Small, Steps, Stepper } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { taxi } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { drive } from "@/theme";
import { SignupScreen } from "./_shell";

export default function DriverVehicleStep() {
  const { t, config } = useApp();
  const loaded = useLoad(taxi.driverProfile, 0);
  const profile = loaded.data ?? null;
  const car = profile?.vehicle ?? null;

  // Each field starts empty and falls back to what the server holds, so a reload mid-form does
  // not wipe what is being typed and an untouched field keeps the saved value.
  const [make, setMake] = useState("");
  const [colour, setColour] = useState("");
  const [plate, setPlate] = useState("");
  const [year, setYear] = useState("");
  const [seats, setSeats] = useState<number | null>(null);
  const [category, setCategory] = useState("");
  const save = useAction();

  const makeV = make || car?.make_model || "";
  const colourV = colour || car?.color || "";
  const plateV = plate || car?.plate || "";
  const yearV = year || (car?.year ? String(car.year) : "");
  const seatsV = seats ?? car?.seats ?? 4;
  const categoryV = category || car?.category || "economy";
  const categories = config?.vehicle_categories ?? ["economy", "comfort", "minivan"];

  const ready =
    loaded.data !== undefined &&
    makeV.trim().length >= 2 &&
    colourV.trim().length >= 2 &&
    plateV.trim().length >= 5;

  return (
    <SignupScreen
      title={t("yourCar")}
      action={
        <>
          <ErrorText error={save.error} />
          <Button
            label={t("save")}
            busy={save.busy}
            disabled={!ready}
            onPress={async () => {
              const ok = await save.run(() =>
                taxi.saveDriverProfile({
                  full_name: (profile?.full_name ?? "").trim(),
                  service_region: profile?.service_region ?? null,
                  vehicle: {
                    make_model: makeV.trim(),
                    color: colourV.trim(),
                    plate: plateV.trim(),
                    seats: seatsV,
                    category: categoryV,
                    year: yearV ? Number(yearV) : null,
                  },
                }),
              );
              if (ok !== undefined) router.replace("/driver/status");
            }}
          />
        </>
      }
    >
      <Steps step={3} of={3} />
      <H2>{t("yourCar")}</H2>
      {loaded.data === undefined ? (
        <Loading />
      ) : (
        <>
          <Card>
            <Field label={t("car")} value={makeV} onChangeText={setMake} placeholder="Chevrolet Cobalt" maxLength={60} />
            <Field label={t("color")} value={colourV} onChangeText={setColour} maxLength={30} />
            <Field
              label={t("plate")}
              value={plateV}
              onChangeText={(v) => setPlate(v.toUpperCase())}
              placeholder="75 A 123 BC"
              autoCapitalize="characters"
              maxLength={16}
            />
            <Field
              label={t("carYear")}
              value={yearV}
              onChangeText={(v) => setYear(v.replace(/\D/g, "").slice(0, 4))}
              keyboardType="number-pad"
              placeholder="2020"
            />
            <Stepper label={t("carSeats")} value={seatsV} onChange={setSeats} />
          </Card>

          <Card>
            <Text style={{ fontFamily: INTER.bold, fontSize: 12, fontWeight: "700", color: drive.sub, letterSpacing: 1.4, textTransform: "uppercase" }}>
              {t("category")}
            </Text>
            <Chips
              value={categoryV}
              onChange={setCategory}
              options={categories.map((c) => ({ value: c, label: t(`cat.${c}` as TxKey) }))}
            />
            <Small>{t("categoryIsChecked")}</Small>
          </Card>

          {/* A car that is already in review goes back into review when its details change, and
              the server says so rather than this screen guessing. */}
          {car?.status ? (
            <Note>
              {t("carStatus")}: {t(`status.${car.status}` as TxKey)}
              {car.status_reason ? ` — ${car.status_reason}` : ""}
            </Note>
          ) : null}
          <Note>{t("plateMustMatch")}</Note>
          <View style={{ height: 4 }} />
        </>
      )}
    </SignupScreen>
  );
}
