import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SwitchCamera, X } from 'lucide-react';
import { cn } from '../../utils/cn';

type Mode = 'photo' | 'video';

/** Bevorzugtes Videoformat (Safari: mp4, sonst webm) */
function pickVideoMime(): string {
  const options = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return options.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? '';
}

const formatDuration = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Vollbild-Kamera: Foto oder Video direkt in der App aufnehmen.
 * Liefert die Aufnahme als Blob über `onCapture` (mehrere Aufnahmen nacheinander möglich).
 */
export function CameraCapture({ open, onClose, onCapture }: { open: boolean; onClose: () => void; onCapture: (blob: Blob, kind: 'image' | 'video') => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const [mode, setMode] = useState<Mode>('photo');
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [flash, setFlash] = useState(false);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Kamera starten (Ton nur im Video-Modus anfragen)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Die Kamera ist hier nicht verfügbar (nur über HTTPS oder localhost). Nutze stattdessen „Hochladen“.');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: mode === 'video' })
      .then((stream) => {
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        stopStream();
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      })
      .catch(() => !cancelled && setError('Kein Zugriff auf die Kamera. Bitte erlaube den Zugriff in den Browser-Einstellungen.'));
    return () => {
      cancelled = true;
    };
  }, [open, facing, mode, stopStream]);

  // Beim Schließen alles beenden
  useEffect(() => {
    if (open) return;
    recorderRef.current?.state === 'recording' && recorderRef.current.stop();
    stopStream();
    setRecording(false);
  }, [open, stopStream]);
  useEffect(() => stopStream, [stopStream]);

  // Aufnahmedauer
  useEffect(() => {
    if (!recording) return;
    const start = performance.now();
    const id = setInterval(() => setElapsed((performance.now() - start) / 1000), 250);
    return () => clearInterval(id);
  }, [recording]);

  const mirrored = facing === 'user';

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d')!;
    // Selfie wie in der Vorschau gespiegelt speichern
    if (mirrored) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => blob && onCapture(blob, 'image'), 'image/jpeg', 0.9);
    setFlash(true);
    setTimeout(() => setFlash(false), 140);
  };

  const toggleRecording = () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickVideoMime();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    recorder.onstop = () => {
      setRecording(false);
      if (chunks.length) onCapture(new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' }), 'video');
    };
    recorderRef.current = recorder;
    recorder.start(1000);
    setElapsed(0);
    setRecording(true);
  };

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Kamera">
      <div className="pt-safe flex items-center justify-between px-3 py-2">
        <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10" aria-label="Kamera schließen">
          <X size={24} />
        </button>
        {recording && (
          <div className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 font-mono text-[0.875rem]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> {formatDuration(elapsed)}
          </div>
        )}
        <button
          type="button"
          onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
          disabled={recording}
          className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40"
          aria-label="Kamera wechseln"
        >
          <SwitchCamera size={22} />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        {error ? (
          <div className="flex h-full items-center justify-center px-8 text-center text-[0.9375rem] text-white/80">{error}</div>
        ) : (
          <video ref={videoRef} playsInline muted className={cn('h-full w-full object-contain', mirrored && '-scale-x-100')} />
        )}
        <div className={cn('pointer-events-none absolute inset-0 bg-white transition-opacity duration-150', flash ? 'opacity-70' : 'opacity-0')} />
      </div>

      <div className="pb-safe flex flex-col items-center gap-4 px-4 pb-6 pt-4">
        <div className="flex gap-1 rounded-full bg-white/10 p-1 text-[0.8125rem] font-medium">
          {(['photo', 'video'] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={recording}
              onClick={() => setMode(m)}
              className={cn('rounded-full px-4 py-1.5 transition-colors', mode === m ? 'bg-white text-black' : 'text-white/80 hover:text-white')}
            >
              {m === 'photo' ? 'Foto' : 'Video'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={mode === 'photo' ? takePhoto : toggleRecording}
          disabled={!!error}
          className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full border-4 border-white disabled:opacity-40"
          aria-label={mode === 'photo' ? 'Foto aufnehmen' : recording ? 'Aufnahme beenden' : 'Aufnahme starten'}
        >
          <span
            className={cn(
              'block transition-all duration-200',
              mode === 'photo' ? 'h-14 w-14 rounded-full bg-white active:scale-90' : recording ? 'h-7 w-7 rounded-md bg-red-500' : 'h-14 w-14 rounded-full bg-red-500',
            )}
          />
        </button>
      </div>
    </div>,
    document.body,
  );
}
