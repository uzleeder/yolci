/**
 * The frame the four publish screens share: the design's page header, the sheet, and a footer
 * holding the step's one action.
 *
 * Identical in shape to the driver sign-up shell, and kept separate from it because the two
 * chains step differently -- this one is "New ride / 2 of 4" over a bar, that one "Step 2 of 3".
 */
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { GlassLayers } from "@/components/Glass";
import { DrivePage, DriveSheet } from "@/components/driver";
import { Footer, PageHeader, Surface, goBack } from "@/components/ui";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, radius, space } from "@/theme";

export function PublishStep({
  title,
  children,
  action,
  onBack,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  onBack?: () => void;
}) {
  return (
    // Everything below is drawn in the driver's system, not the passenger's.
    <Surface kind="drive">
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      {/* Publishing is driver work, so these four steps sit on the driver page and sheet
          rather than the passenger ones the rest of the app uses. */}
      <DrivePage />
      <PageHeader title={title} onBack={onBack ?? goBack} />
      <DriveSheet>
        <ScrollView
          contentContainerStyle={{ padding: 18, paddingTop: 22, paddingBottom: space.xxl, gap: space.lg }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
        {action ? (
          <View style={{ paddingHorizontal: 18, paddingBottom: space.lg }}>
            <View style={{ borderRadius: radius.lg, overflow: "hidden", padding: space.md, backgroundColor: color.glassFill }}>
              <GlassLayers />
              <Footer>{action}</Footer>
            </View>
          </View>
        ) : null}
      </DriveSheet>
    </SafeAreaView>
    </Surface>
  );
}
