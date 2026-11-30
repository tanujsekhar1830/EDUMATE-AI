import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface AudioLecturePlayerProps {
  text: string;
  title?: string;
  language?: string;
  onClose?: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

const LANG_PREFIX_MAP: Record<string, string> = {
  English: 'en',
  Hindi: 'hi',
  Telugu: 'te',
  Tamil: 'ta',
  Kannada: 'kn',
  Malayalam: 'ml',
  Spanish: 'es',
  French: 'fr',
  German: 'de',
  Arabic: 'ar',
  Japanese: 'ja',
  'Mandarin Chinese': 'zh',
  Portuguese: 'pt',
  Korean: 'ko',
};

function prepareSpeechSegments(rawText: string): string[] {
  const cleaned = rawText
    .replace(/```mermaid[\s\S]*?```/gi, ' Visual diagram shown on screen. ')
    .replace(/```[\s\S]*?```/g, ' Code snippet shown on screen. ')
    .replace(/:::callout\[[^\]]*\](?:\{[^}]*\})?/g, '')
    .replace(/:::/g, '')
    .replace(/\$\$[\s\S]*?\$\$/g, ' Equation shown on screen. ')
    .replace(/\$[^$\n]+\$/g, ' math expression ')
    .replace(/[*`#|>_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];
  const rawParts = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);

  return rawParts.length > 0 ? rawParts : [cleaned];
}

export const AudioLecturePlayer: React.FC<AudioLecturePlayerProps> = ({
  text,
  title = 'Auditory Lecture Player',
  language = 'Auto-detect',
  onClose,
}) => {
  const speechAvailable =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const segments = useMemo(() => prepareSpeechSegments(text), [text]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [speed, setSpeed] = useState<number>(1);
  const [volume, setVolume] = useState<number>(0.9);
  const [muted, setMuted] = useState<boolean>(false);
  const [playing, setPlaying] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);
  const [currentIdx, setCurrentIdx] = useState<number>(0);

  const activeRunRef = useRef<number>(0);
  const speedRef = useRef(speed);
  const volumeRef = useRef(muted ? 0 : volume);
  const voiceRef = useRef<SpeechSynthesisVoice | undefined>(undefined);

  speedRef.current = speed;
  volumeRef.current = muted ? 0 : volume;

  useEffect(() => {
    if (!speechAvailable) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (list.length > 0 && !selectedVoiceURI) {
        const prefix = LANG_PREFIX_MAP[language];
        const preferred =
          (prefix &&
            list.find((v) => v.lang.toLowerCase().startsWith(prefix))) ||
          list.find((v) => v.default) ||
          list[0];
        if (preferred) setSelectedVoiceURI(preferred.voiceURI);
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
      activeRunRef.current++;
      window.speechSynthesis.cancel();
    };
  }, [speechAvailable, language]);

  voiceRef.current = voices.find((v) => v.voiceURI === selectedVoiceURI);

  const speakFromIndex = (startIndex: number) => {
    if (!speechAvailable || segments.length === 0) return;
    const runId = ++activeRunRef.current;
    window.speechSynthesis.cancel();
    setPaused(false);
    setPlaying(true);

    const speakNext = (idx: number) => {
      if (runId !== activeRunRef.current) return;
      if (idx >= segments.length) {
        setPlaying(false);
        setPaused(false);
        setCurrentIdx(0);
        return;
      }
      setCurrentIdx(idx);
      const utt = new SpeechSynthesisUtterance(segments[idx]);
      utt.rate = speedRef.current;
      utt.volume = volumeRef.current;
      if (voiceRef.current) {
        utt.voice = voiceRef.current;
        utt.lang = voiceRef.current.lang;
      }
      utt.onend = () => {
        if (runId === activeRunRef.current) {
          speakNext(idx + 1);
        }
      };
      utt.onerror = () => {
        if (runId === activeRunRef.current) {
          setPlaying(false);
          setPaused(false);
        }
      };
      window.speechSynthesis.speak(utt);
    };

    speakNext(startIndex);
  };

  const handlePlayPause = () => {
    if (!speechAvailable) return;
    if (playing && !paused) {
      window.speechSynthesis.pause();
      setPaused(true);
      return;
    }
    if (playing && paused) {
      window.speechSynthesis.resume();
      setPaused(false);
      return;
    }
    speakFromIndex(currentIdx);
  };

  const handleReplay = () => {
    setCurrentIdx(0);
    speakFromIndex(0);
  };

  const handleStop = () => {
    activeRunRef.current++;
    if (speechAvailable) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
    setPaused(false);
    setCurrentIdx(0);
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    speedRef.current = nextSpeed;
    if (playing && !paused) {
      speakFromIndex(currentIdx);
    }
  };

  if (!speechAvailable) {
    return (
      <div className="rounded-xl border border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.07] p-3 text-xs text-slate-600 dark:text-slate-300">
        Browser Text-to-Speech is not supported in this browser environment.
      </div>
    );
  }

  const progressPct =
    segments.length > 0
      ? Math.round(((currentIdx + (playing ? 1 : 0)) / segments.length) * 100)
      : 0;

  return (
    <div className="rounded-xl border border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.06] dark:bg-[#130E24] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Headphones className="w-4 h-4 text-[#8B5CF6] dark:text-[#A78BFA] shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {title}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {segments.length > 0
              ? `Segment ${Math.min(currentIdx + 1, segments.length)}/${segments.length}`
              : 'Ready'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {voices.length > 0 && (
            <select
              aria-label="Voice selection"
              value={selectedVoiceURI}
              onChange={(e) => {
                setSelectedVoiceURI(e.target.value);
                if (playing) {
                  setTimeout(() => speakFromIndex(currentIdx), 20);
                }
              }}
              className="max-w-[180px] rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200"
            >
              {voices.slice(0, 20).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}
          {onClose && (
            <button
              type="button"
              onClick={() => {
                handleStop();
                onClose();
              }}
              className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white px-1.5 py-0.5 cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#241E3A] overflow-hidden">
        <div
          className="h-full bg-[#8B5CF6] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {segments[currentIdx] && (
        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 italic">
          “{segments[currentIdx]}”
        </p>
      )}

      {/* Playback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePlayPause}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-medium transition-colors cursor-pointer"
          >
            {playing && !paused ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                {paused ? 'Resume' : 'Listen'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReplay}
            title="Replay from start"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs text-slate-700 dark:text-slate-200 hover:border-[#8B5CF6] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay
          </button>

          {playing && (
            <button
              type="button"
              onClick={handleStop}
              title="Stop audio"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs text-slate-700 dark:text-slate-200 hover:border-red-500 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              Stop
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Speed selector */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white dark:bg-[#0E0C17] border border-slate-200 dark:border-[#2B2347]">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => handleSpeedChange(sp)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums cursor-pointer ${
                  speed === sp
                    ? 'bg-[#8B5CF6] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>

          {/* Volume Slider */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              onClick={() => setMuted((m) => !m)}
              className="p-1 rounded text-slate-600 dark:text-slate-300 hover:text-[#8B5CF6] cursor-pointer"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <input
              type="range"
              aria-label="Audio volume"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setMuted(false);
                setVolume(Number(e.target.value));
              }}
              className="w-20 accent-[#8B5CF6] cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
