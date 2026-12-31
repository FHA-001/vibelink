"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  isSoundEnabled,
  playPop,
  setSoundEnabled,
  subscribeSound,
} from "@/lib/sound";
import { cn } from "@/lib/utils";

/** Footer toggle for the subtle UI sounds. Choice persists in localStorage. */
export function SoundToggle({ className }: { className?: string }) {
  const enabled = useSyncExternalStore(
    subscribeSound,
    isSoundEnabled,
    () => true,
  );

  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label={enabled ? "Turn interface sounds off" : "Turn interface sounds on"}
      onClick={() => {
        const next = !enabled;
        setSoundEnabled(next);
        if (next) playPop();
      }}
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-ivory/70 transition-colors hover:bg-ivory/10 hover:text-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        className,
      )}
    >
      {enabled ? (
        <Volume2 className="size-4" aria-hidden="true" />
      ) : (
        <VolumeX className="size-4" aria-hidden="true" />
      )}
      Sound {enabled ? "on" : "off"}
    </button>
  );
}
