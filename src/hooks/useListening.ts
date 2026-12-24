import { useEffect, useSyncExternalStore } from "react";
import { isDesktop } from "../lib/auth";
import type { Listen } from "../lib/listening";
import { listeningStore } from "../lib/listeningStore";
import { usePlayer } from "./usePlayer";

/** The listening log, newest last. */
export function useListening(): readonly Listen[] {
  return useSyncExternalStore(listeningStore.subscribe, listeningStore.read);
}

/** Feeds the log from the player. Mounted once, by the workspace. */
export function useListeningRecorder(): void {
  const { state, current, engine } = usePlayer();
  // Muted music is not listened to. On the desktop only real sound counts, never the simulated transport. The
  // browser preview has nothing else, and is labelled as simulated throughout.
  const sounding = state.isPlaying && !state.muted && state.volume > 0 && (engine === "audio" || !isDesktop());

  useEffect(() => {
    listeningStore.record({
      track: current,
      token: state.playToken,
      position: state.position,
      sounding,
      rate: state.rate,
      now: Date.now(),
    });
  }, [current, state.playToken, state.position, state.rate, sounding]);

  // Closing the window keeps the last seconds too.
  useEffect(() => {
    window.addEventListener("pagehide", listeningStore.save);
    return () => window.removeEventListener("pagehide", listeningStore.save);
  }, []);
}
