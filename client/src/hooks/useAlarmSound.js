import { useCallback, useEffect, useMemo, useRef } from 'react';

// Looping beep built with the Web Audio API (no audio files, works offline).
export default function useAlarmSound(enabled) {
  const ctxRef = useRef(null);
  const timerRef = useRef(null);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const unlock = useCallback(() => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctxRef.current) ctxRef.current = new AC();
    if (ctxRef.current.state === 'suspended') ctxRef.current.resume();
  }, []);

  const beep = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    [880, 1100].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + i * 0.22 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.22 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.22);
      osc.stop(ctx.currentTime + i * 0.22 + 0.22);
    });
  }, []);

  const stop = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = null;
    navigator.vibrate?.(0);
  }, []);

  const start = useCallback(() => {
    stop();
    if (!enabledRef.current) return;
    unlock();
    beep();
    navigator.vibrate?.([300, 150, 300]);
    timerRef.current = setInterval(() => {
      beep();
      navigator.vibrate?.([300, 150, 300]);
    }, 1400);
  }, [beep, stop, unlock]);

  useEffect(() => {
    // Browsers only allow audio after a user gesture.
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stop();
    };
  }, [unlock, stop]);

  return useMemo(() => ({ start, stop, unlock }), [start, stop, unlock]);
}
