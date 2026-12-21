/**
 * Is this copy of the app the driver's?
 *
 * The preview can show a second phone beside the first, which is this same app running in an
 * iframe so the driver's screens can be watched next to the passenger's. The framed copy is a
 * separate person: it keeps its own sign-in and its own settings (see src/lib/storage.ts, which
 * scopes everything it writes), and it opens on the driver's own screen rather than on the
 * passenger home.
 *
 * A tab opened with `?as=driver` is the same copy at full size, which is how the driver's app is
 * looked at on its own. The mark is kept in sessionStorage rather than in the address, because
 * sessionStorage belongs to one tab: the driver tab stays the driver through every reload and
 * every link it follows, and no other tab is touched. localStorage would have leaked it to the
 * passenger tab, which shares the browser profile, and signed that person out.
 *
 * On a device and in any other tab this is false and nothing about the app changes. Reading `top`
 * across origins throws, and a frame we cannot see out of is still a frame, so the throw counts
 * as framed rather than as an error.
 */
import { Platform } from "react-native";

const MARK = "yolci.as-driver";

export const framedAsDriver =
  Platform.OS === "web" &&
  (() => {
    try {
      if (globalThis.self !== globalThis.top) return globalThis.frameElement?.getAttribute("name") !== "yolci-passenger";
    } catch {
      return true;
    }
    try {
      const store = globalThis.sessionStorage;
      if (new URLSearchParams(globalThis.location?.search ?? "").get("as") === "driver") store?.setItem(MARK, "1");
      return store?.getItem(MARK) === "1";
    } catch {
      return false; // a browser with storage switched off: an ordinary tab, then
    }
  })();
