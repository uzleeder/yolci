/**
 * Is this copy of the app the preview's driver phone?
 *
 * The preview can show a second phone beside the first, which is this same app running in an
 * iframe so the driver's screens can be watched next to the passenger's. The framed copy is a
 * separate person: it keeps its own sign-in and its own settings (see src/lib/storage.ts, which
 * scopes everything it writes), and it opens on the driver's own screen rather than on the
 * passenger home.
 *
 * Only the preview frames the app, so on a device and in an ordinary browser tab this is false
 * and nothing about the app changes. Reading `top` across origins throws, and a frame we cannot
 * see out of is still a frame, so the throw counts as framed rather than as an error.
 */
import { Platform } from "react-native";

export const framedAsDriver =
  Platform.OS === "web" &&
  (() => {
    try {
      return globalThis.self !== globalThis.top;
    } catch {
      return true;
    }
  })();
