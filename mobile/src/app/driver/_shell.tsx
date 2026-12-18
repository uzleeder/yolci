/**
 * The frame every driver sign-up screen shares: the design's header, scrolling content and a
 * footer that holds the screen's one action.
 *
 * The chain is three steps in the design -- profile, documents, vehicle -- with the photo check
 * and the class review hanging off them. Each is its own route rather than a section of one long
 * form, because that is how the design draws them and because a driver on a phone in a car park
 * should be able to finish one of them and come back to the next.
 */
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PageBackground, GlassLayers, Sheet } from "@/components/Glass";
import { Footer, PageHeader, goBack } from "@/components/ui";
import { color, radius, space } from "@/theme";

export function SignupScreen({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <PageBackground sheet={false} />
      <PageHeader title={title} onBack={goBack} />
      <Sheet>
        <ScrollView
          contentContainerStyle={{ padding: 18, paddingTop: 22, paddingBottom: space.xxl, gap: space.lg }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </Sheet>
      {action ? (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.lg }}>
          <View style={{ borderRadius: radius.lg, overflow: "hidden", padding: space.md, backgroundColor: color.glassFill }}>
            <GlassLayers />
            <Footer>{action}</Footer>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}
