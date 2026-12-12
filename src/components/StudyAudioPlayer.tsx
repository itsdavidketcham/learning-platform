import { useEffect, useRef, useState } from "react";

type SoundTrack = "white-noise" | "pink-noise" | "ambient-tone";
type SoundSource = AudioBufferSourceNode;

const TRACKS: { id: SoundTrack; label: string; description: string }[] = [
  { id: "white-noise", label: "White noise", description: "A steady, even sound" },
  { id: "pink-noise", label: "Soft noise", description: "A softer, lower-filtered noise" },
  { id: "ambient-tone", label: "Ambient tones", description: "A gentle two-note synthetic tone" },
];
const LOOP_SECONDS = 8;

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function StudyAudioPlayer() {
  const [track, setTrack] = useState<SoundTrack>("pink-noise");
  const [volume, setVolume] = useState(0.18);
  const [loop, setLoop] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [loopProgress, setLoopProgress] = useState(0);
  const [error, setError] = useState("");
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<SoundSource | null>(null);
  const filterRef = useRef<BiquadFilterNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const startedAtRef = useRef(0);
  const elapsedBeforePauseRef = useRef(0);

  function stopSound() {
    const source = sourceRef.current;
    sourceRef.current = null;
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    filterRef.current?.disconnect();
    filterRef.current = null;
    gainRef.current?.disconnect();
    gainRef.current = null;
    setPlaying(false);
    setLoopProgress(0);
  }

  function createBuffer(context: AudioContext, selectedTrack: SoundTrack) {
    const buffer = context.createBuffer(1, context.sampleRate * LOOP_SECONDS, context.sampleRate);
    const samples = buffer.getChannelData(0);

    if (selectedTrack === "ambient-tone") {
      for (let index = 0; index < samples.length; index += 1) {
        const time = index / context.sampleRate;
        samples[index] = Math.sin(2 * Math.PI * 110 * time) * 0.5
          + Math.sin(2 * Math.PI * 165 * time) * 0.35;
      }
    } else {
      for (let index = 0; index < samples.length; index += 1) {
        samples[index] = Math.random() * 2 - 1;
      }
    }

    return buffer;
  }

  async function togglePlayback() {
    setError("");
    try {
      let context = contextRef.current;
      if (!context) {
        if (!window.AudioContext) throw new Error("Audio playback is not supported by this browser.");
        context = new window.AudioContext();
        contextRef.current = context;
      }

      if (sourceRef.current) {
        if (playing) {
          elapsedBeforePauseRef.current += Math.max(0, context.currentTime - startedAtRef.current);
          await context.suspend();
          setPlaying(false);
        } else {
          await context.resume();
          startedAtRef.current = context.currentTime;
          setPlaying(true);
        }
        return;
      }

      await context.resume();
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = createBuffer(context, track);
      source.loop = loop;
      gain.gain.value = volume;
      if (track === "pink-noise") {
        const filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 1000;
        source.connect(filter);
        filter.connect(gain);
        filterRef.current = filter;
      } else {
        source.connect(gain);
      }
      gain.connect(context.destination);
      source.onended = () => {
        if (sourceRef.current !== source) return;
        sourceRef.current = null;
        source.disconnect();
        filterRef.current?.disconnect();
        filterRef.current = null;
        gainRef.current?.disconnect();
        gainRef.current = null;
        setPlaying(false);
        setLoopProgress(100);
      };
      sourceRef.current = source;
      gainRef.current = gain;
      startedAtRef.current = context.currentTime;
      elapsedBeforePauseRef.current = 0;
      source.start();
      setElapsedSeconds(0);
      setLoopProgress(0);
      setPlaying(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The study sound could not be played.");
    }
  }

  useEffect(() => {
    if (!playing) return;
    const timerId = window.setInterval(() => {
      const context = contextRef.current;
      if (!context || context.state !== "running") return;
      const elapsed = elapsedBeforePauseRef.current + Math.max(0, context.currentTime - startedAtRef.current);
      setElapsedSeconds(Math.floor(elapsed));
      setLoopProgress(Math.floor((elapsed % LOOP_SECONDS) / LOOP_SECONDS * 100));
    }, 250);
    return () => window.clearInterval(timerId);
  }, [playing]);

  useEffect(() => {
    if (gainRef.current && contextRef.current) {
      gainRef.current.gain.setTargetAtTime(volume, contextRef.current.currentTime, 0.04);
    }
  }, [volume]);

  useEffect(() => {
    const source = sourceRef.current;
    if (source) source.loop = loop;
  }, [loop]);

  useEffect(() => () => {
    const source = sourceRef.current;
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    filterRef.current?.disconnect();
    gainRef.current?.disconnect();
    void contextRef.current?.close();
  }, []);

  function changeTrack(nextTrack: SoundTrack) {
    stopSound();
    setTrack(nextTrack);
    setElapsedSeconds(0);
    setError("");
  }

  const selectedTrack = TRACKS.find((item) => item.id === track) ?? TRACKS[0];

  return (
    <section aria-labelledby="study-audio-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-teal">Focus sounds</p>
          <h2 id="study-audio-heading" className="mt-1 text-2xl font-extrabold">Settle into your study flow</h2>
          <p className="mt-2 text-sm text-slate-600">Generated on this device. No recordings, downloads, or copyrighted tracks.</p>
        </div>
        <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-50 text-2xl">♫</span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label className="text-sm font-semibold text-slate-600">
          Sound
          <select value={track} onChange={(event) => {
            if (event.target.value === "white-noise" || event.target.value === "pink-noise" || event.target.value === "ambient-tone") {
              changeTrack(event.target.value);
            }
          }} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
            {TRACKS.map((item) => <option key={item.id} value={item.id}>{item.label} — {item.description}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void togglePlayback()}
            className="rounded-lg bg-ink px-5 py-3 font-semibold text-white transition hover:bg-slate-800">
            {playing ? "Pause sound" : sourceRef.current ? "Resume sound" : "Play sound"}
          </button>
          {sourceRef.current && (
            <button type="button" onClick={stopSound}
              className="rounded-lg border border-slate-300 px-4 py-3 font-semibold hover:bg-slate-50">
              Stop
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 sm:items-center">
        <label className="text-sm font-semibold text-slate-600">
          Volume <span className="font-normal">({Math.round(volume * 100)}%)</span>
          <input type="range" min="0" max="0.5" step="0.01" value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            className="mt-2 block w-full accent-teal" />
        </label>
        <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
          <input type="checkbox" checked={loop} onChange={(event) => setLoop(event.target.checked)} className="h-4 w-4 accent-teal" />
          Loop sound
        </label>
      </div>

      <div className="mt-4">
        <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar"
          aria-label="Sound loop progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={loopProgress}>
          <div className="h-full rounded-full bg-gradient-to-r from-teal to-cyan-400 transition-[width]"
            style={{ width: `${loopProgress}%` }} />
        </div>
        <p className="mt-2 flex justify-between text-xs text-slate-500">
          <span>{playing ? "Playing" : sourceRef.current ? "Paused" : "Ready"} · {formatClock(elapsedSeconds)} elapsed</span>
          <span>{loop ? "Looping 8-second generated sound" : "Single 8-second sound"}</span>
        </p>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </section>
  );
}
