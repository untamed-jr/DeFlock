import { spokenDistance, type CameraType, type Units } from '@sightroute/core';
import * as Speech from 'expo-speech';

import { navStrings } from '../i18n/nav';
import {
  createSpeechQueue,
  type SpeechDriver,
  type SpeechLine,
  type SpeechQueue,
} from './speechQueue';

/** The alert voice line, e.g. "License plate camera ahead, 500 feet". */
export function cameraVoiceLine(type: CameraType, distanceMeters: number, units: Units): string {
  return navStrings.cameraAhead(
    navStrings.cameraNames[type],
    spokenDistance(distanceMeters, units),
  );
}

/**
 * expo-speech as a queue driver. `onDone`, `onStopped` and `onError` all end the line.
 *
 * iOS: `useApplicationAudioSession: false` lets the system run speech in its own audio session,
 * which lowers ("ducks") music for the length of the line and restores it afterwards.
 */
export const expoSpeechDriver: SpeechDriver = {
  speak(text, onEnd) {
    Speech.speak(text, {
      language: 'en-US',
      useApplicationAudioSession: false,
      onDone: onEnd,
      onStopped: onEnd,
      onError: onEnd,
    });
  },
  stop() {
    Speech.stop().catch(() => undefined);
  },
};

let shared: SpeechQueue | undefined;

function queue(): SpeechQueue {
  shared ??= createSpeechQueue(expoSpeechDriver);
  return shared;
}

/** What hooks need from the voice: one shared queue for guidance and camera alerts. */
export interface Voice {
  say(line: SpeechLine): void;
  /** Stops speech now and forgets waiting lines (mute, end of trip). */
  silence(): void;
}

/** The app-wide voice. Navigation and camera alerts share it so they never overlap. */
export const voice: Voice = {
  say: (line) => queue().enqueue(line),
  silence: () => queue().clear(),
};
