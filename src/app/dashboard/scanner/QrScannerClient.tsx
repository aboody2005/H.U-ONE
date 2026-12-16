'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ScanLine,
  RefreshCw,
  Calendar,
  MapPin,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { attendanceCodeMessages } from '@/lib/i18n/dictionaries';
import { formatDate, formatDateTime } from '@/lib/utils';
import { PageHeader } from '@/components/ui/primitives';
import type { AttendanceRegistrationResult } from '@/types/database';

export function QrScannerClient() {
  const { dict, locale } = useLocale();
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [result, setResult] = useState<AttendanceRegistrationResult | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scannerRef = useRef<any>(null);
  const busyRef = useRef(false);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        const state = scannerRef.current.getState?.();
        if (state === 2) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear?.();
      } catch {
        // ignore stop errors on unmount
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  const submitToken = async (rawPayload: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    setResult(null);
    await stopCamera();

    try {
      const res = await fetch('/api/attendance/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawPayload, method: 'qr_internal' }),
      });
      const data = (await res.json()) as AttendanceRegistrationResult;
      setResult(data);
    } catch {
      setResult({ code: 'SERVER_ERROR' });
    } finally {
      setSubmitting(false);
      busyRef.current = false;
    }
  };

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    setResult(null);
    await stopCamera();

    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const instance = new Html5Qrcode('hu-qr-reader', { verbose: false });
      scannerRef.current = instance;

      await instance.start(
        { facingMode: mode },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
        },
        (decodedText: string) => {
          if (!busyRef.current) {
            submitToken(decodedText);
          }
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
      setScanning(true);
    } catch {
      // Retry with default camera list if facingMode constraint failed on desktop
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          setCameraError(dict.attendance.cameraError);
          return;
        }
        const instance = new Html5Qrcode('hu-qr-reader', { verbose: false });
        scannerRef.current = instance;
        await instance.start(
          cameras[0].id,
          { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
          (decodedText: string) => {
            if (!busyRef.current) {
              submitToken(decodedText);
            }
          },
          () => {}
        );
        setScanning(true);
      } catch {
        setCameraError(dict.attendance.cameraError);
        setScanning(false);
      }
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    submitToken(manualInput.trim());
    setManualInput('');
  };

  const msg = result ? attendanceCodeMessages[locale][result.code] : null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={dict.attendance.scannerTitle}
        subtitle={dict.attendance.scannerSubtitle}
      />

      <div className="card overflow-hidden p-5 sm:p-6">
        {/* Result Banner */}
        {submitting && (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Loader2 className="h-10 w-10 animate-spin text-brand-600" />
            <p className="mt-4 text-sm font-medium text-slate-700">
              {dict.attendance.verifying}
            </p>
          </div>
        )}

        {!submitting && result && msg && (
          <div className="py-6 text-center">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
                result.code === 'REGISTERED'
                  ? 'bg-emerald-50 text-emerald-600'
                  : result.code === 'ALREADY_REGISTERED'
                    ? 'bg-brand-50 text-brand-600'
                    : 'bg-red-50 text-red-600'
              }`}
            >
              {result.code === 'REGISTERED' ? (
                <CheckCircle2 className="h-9 w-9" />
              ) : result.code === 'ALREADY_REGISTERED' ? (
                <AlertTriangle className="h-9 w-9" />
              ) : (
                <XCircle className="h-9 w-9" />
              )}
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">{msg.title}</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
              {msg.description}
            </p>

            {result.session && (
              <div className="mx-auto mt-6 max-w-md rounded-xl border border-slate-200 bg-slate-50 p-4 text-start text-sm">
                <p className="font-bold text-slate-900">{result.session.title}</p>
                <p className="text-xs text-brand-700">{result.session.activity_name}</p>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(result.session.session_date, locale)}
                  </span>
                  {result.session.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {result.session.location}
                    </span>
                  )}
                </div>
                {result.record?.attended_at && (
                  <p className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-500 tabular-nums">
                    {dict.attendance.attendedAt}:{' '}
                    {formatDateTime(result.record.attended_at, locale)}
                  </p>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  startCamera();
                }}
                className="btn-primary"
              >
                <ScanLine className="h-4 w-4" />
                {dict.attendance.scanAnother}
              </button>
              <Link href="/dashboard/my-attendance" className="btn-secondary">
                {dict.nav.myAttendance}
              </Link>
            </div>
          </div>
        )}

        {/* Camera Viewport (always mounted when not showing result) */}
        <div className={result || submitting ? 'hidden' : 'block'}>
          <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-950/5">
            <div id="hu-qr-reader" className="min-h-[300px] w-full" />
            {!scanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                  <Camera className="h-8 w-8" />
                </div>
                <p className="mt-4 text-sm font-medium text-slate-700">
                  {dict.attendance.scannerSubtitle}
                </p>
                <button
                  type="button"
                  onClick={() => startCamera()}
                  className="btn-primary mt-5"
                >
                  <Camera className="h-4 w-4" />
                  {dict.attendance.startCamera}
                </button>
              </div>
            )}
          </div>

          {scanning && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  startCamera(next);
                }}
                className="btn-secondary btn-sm"
              >
                <RefreshCw className="h-4 w-4" />
                {dict.attendance.switchCamera}
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="btn-danger-outline btn-sm"
              >
                <CameraOff className="h-4 w-4" />
                {dict.attendance.stopCamera}
              </button>
            </div>
          )}

          {cameraError && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              {cameraError}
            </div>
          )}

          {/* Fallback manual URL/token input */}
          <form
            onSubmit={handleManualSubmit}
            className="mt-6 border-t border-slate-200 pt-5"
          >
            <label className="input-label text-xs text-slate-600">
              {dict.attendance.manualTokenFallback}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                dir="ltr"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={dict.attendance.manualTokenPlaceholder}
                className="input-field flex-1 font-mono text-xs"
              />
              <button type="submit" className="btn-navy shrink-0">
                {dict.attendance.submitToken}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
