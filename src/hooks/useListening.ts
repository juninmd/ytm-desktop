import { useEffect, useSyncExternalStore } from "react";
import { isDesktop } from "../lib/auth";
import type { Listen } from "../lib/listening";
import { listeningStore } from "../lib/listeningStore";
import { usePlayer, usePlayhead } from "./usePlayer";

/** The listening log, newest last. */
export function useListening(): readonly Listen[] {
  return useSyncExternalStore(listeningStore.subscribe, listeningStore.read);
}

/**
 * Feeds the log from the player. Mounted once, by the workspace. A component of its own (it draws nothing)
 * because it follows the playhead: as a hook it would redraw the whole workspace on every step.
 */
export function ListeningRecorder(): null {
  const { state, current, engine } = usePlayer();
  const position = usePlayhead();
  // Muted music is not listened to. On the desktop only real sound counts, never the simulated transport. The
  // browser preview has nothing else, and is labelled as simulated throughout.
  const sounding = state.isPlaying && !state.muted && state.volume > 0 && (engine === "audio" || !isDesktop());

  useEffect(() => {
    listeningStore.record({
      track: current,
      token: state.playToken,
      position,
      sounding,
      rate: state.rate,
      now: Date.now(),
    });
  }, [current, state.playToken, position, state.rate, sounding]);

  // Closing the window keeps the last seconds too.
  useEffect(() => {
    window.addEventListener("pagehide", listeningStore.save);
    return () => window.removeEventListener("pagehide", listeningStore.save);
  }, []);

  return null;
}
