"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileDown,
  GitMerge,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Phone,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import CameraCaptureModal from "@/components/CameraCaptureModal";
import ContactDispatchCard from "@/components/ContactDispatchCard";
import EmailComposerModal from "@/components/EmailComposerModal";
import ManualPgModal from "@/components/ManualPgModal";
import PgComplaintModal from "@/components/PgComplaintModal";
import {
  downloadEvidencePackPdf,
  fetchBackendHealth,
  fetchPgs,
  geolocateCurrentDevice,
  resolvePlace,
  submitIssue,
  type BoundingBoxDetection,
  type IssueCreateResponse,
  type PgDirectoryEntry,
  type PlaceCandidate,
  type PlaceResolveResponse,
} from "@/lib/api";

export default function PhotoTriageForm() {
  const { user } = useAuth();
  const [placeQuery, setPlaceQuery] = useState("");
  const [resolvedPlace, setResolvedPlace] = useState<PlaceResolveResponse | null>(null);
  const [placeLive, setPlaceLive] = useState(true);
  const [resolvingPlace, setResolvingPlace] = useState(false);
  const [mapsConfigured, setMapsConfigured] = useState<boolean | null>(null);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);

  const [description, setDescription] = useState("");
  const [reporterName, setReporterName] = useState("Student / Citizen Reporter");
  const [voiceTranscript, setVoiceTranscript] = useState("");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [boundingBoxes, setBoundingBoxes] = useState<BoundingBoxDetection[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [pgModalOpen, setPgModalOpen] = useState(false);
  const [manualPgOpen, setManualPgOpen] = useState(false);
  const [savedPgs, setSavedPgs] = useState<PgDirectoryEntry[]>([]);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<IssueCreateResponse | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (user?.name) {
      setReporterName(user.name);
    }
  }, [user?.name]);

  useEffect(() => {
    void fetchPgs().then((res) => setSavedPgs(res.data.pgs));
    void fetchBackendHealth().then((h) => {
      if (h.ok) {
        setMapsConfigured(h.google_maps_configured);
      }
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !photoPreviewUrl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      canvas.width = 640;
      canvas.height = 360;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      for (const box of boundingBoxes) {
        if (box.box_2d && box.box_2d.length === 4) {
          const [ymin, xmin, ymax, xmax] = box.box_2d;
          const x = (xmin / 1000) * canvas.width;
          const y = (ymin / 1000) * canvas.height;
          const w = ((xmax - xmin) / 1000) * canvas.width;
          const h = ((ymax - ymin) / 1000) * canvas.height;

          ctx.strokeStyle = "#10b981";
          ctx.lineWidth = 3;
          ctx.strokeRect(x, y, w, h);

          const labelText = `${box.label} (${Math.round((box.confidence || 0.9) * 100)}%)`;
          ctx.font = "bold 12px sans-serif";
          const tw = ctx.measureText(labelText).width + 12;
          ctx.fillStyle = "rgba(16, 185, 129, 0.92)";
          ctx.fillRect(x, Math.max(0, y - 22), tw, 20);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(labelText, x + 6, Math.max(14, y - 8));
        }
      }
    };
    img.src = photoPreviewUrl;
  }, [photoPreviewUrl, boundingBoxes]);

  const handlePhotoSelect = (file: File | null) => {
    if (!file) return;
    setPhotoFile(file);
    setBoundingBoxes([]);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const handleLookupPlace = async (
    overrideQuery?: string,
    lat?: number,
    lng?: number,
    options?: { placeId?: string; forceUpdateQuery?: boolean; bypassCache?: boolean }
  ) => {
    const q = (overrideQuery !== undefined ? overrideQuery : placeQuery).trim();
    if (!q && !options?.placeId && (lat === undefined || lng === undefined)) return;
    setResolvingPlace(true);
    setSubmitError(null);
    try {
      const res = await resolvePlace({
        query: q || undefined,
        lat,
        lng,
        place_id: options?.placeId,
        bypass_cache: options?.bypassCache,
      });
      setResolvedPlace((prev) => {
        if (options?.placeId && prev?.candidates?.length && !res.data.candidates?.length) {
          return { ...res.data, candidates: prev.candidates };
        }
        return res.data;
      });
      setPlaceLive(res.isLive);
      if (res.data.maps_api_active !== undefined) {
        setMapsConfigured(res.data.maps_api_active);
      }
      if ((options?.forceUpdateQuery || !placeQuery.trim()) && res.data.venue_name) {
        setPlaceQuery(res.data.venue_name);
      }
      if (lat !== undefined && lng !== undefined) {
        setLocationStatus(
          `Location found: ${res.data.venue_name} (${res.data.lat.toFixed(4)}, ${res.data.lng.toFixed(4)})`
        );
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not find this location");
    } finally {
      setResolvingPlace(false);
    }
  };

  const handleSelectCandidate = (cand: PlaceCandidate) => {
    setPlaceQuery(cand.venue_name);
    setLocationStatus(`Selected nearby place: ${cand.venue_name}`);
    void handleLookupPlace(cand.venue_name, cand.lat, cand.lng, {
      placeId: cand.place_id || undefined,
      forceUpdateQuery: true,
    });
  };

  const handleUseGps = () => {
    setSubmitError(null);
    setLocationStatus("Detecting your current location...");
    setResolvingPlace(true);

    const runNetworkGeolocateFallback = async (gpsReason: string) => {
      try {
        setLocationStatus(`${gpsReason} Checking Google Maps / network location...`);
        const geo = await geolocateCurrentDevice();
        const label =
          geo.source === "google_geolocation_api"
            ? "Location found via Google Maps Geolocation API"
            : `Approximate network location${geo.city ? ` (${geo.city})` : ""} — allow device GPS for exact street accuracy`;
        setLocationStatus(label);
        await handleLookupPlace("", geo.lat, geo.lng, {
          forceUpdateQuery: true,
          bypassCache: true,
        });
      } catch (err) {
        setLocationStatus(null);
        setSubmitError(
          err instanceof Error
            ? `${gpsReason} ${err.message}`
            : `${gpsReason} Enable browser location access or type your venue name above.`
        );
        setResolvingPlace(false);
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      let settled = false;
      const safetyTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          void runNetworkGeolocateFallback("Device GPS took too long.");
        }
      }, 9500);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimer);
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          setLocationStatus(`Device GPS detected (${lat.toFixed(4)}, ${lng.toFixed(4)}) — looking up address...`);
          void handleLookupPlace("", lat, lng, {
            forceUpdateQuery: true,
            bypassCache: true,
          });
        },
        (geoErr) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimer);
          const reason =
            geoErr.code === 1
              ? "Browser location permission was blocked."
              : geoErr.code === 3
              ? "Device GPS timed out."
              : "Device GPS is unavailable.";
          void runNetworkGeolocateFallback(reason);
        },
        { enableHighAccuracy: true, timeout: 8500, maximumAge: 60000 }
      );
    } else {
      void runNetworkGeolocateFallback("Device geolocation is not supported in this browser.");
    }
  };

  const startRecording = async () => {
    setVoiceNotice(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setVoiceNotice("Microphone not available in this browser — you can type your note below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        setVoiceBlob(blob);
        setVoiceAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 14) {
            stopRecording();
            return 15;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setVoiceNotice("Microphone permission was denied — you can type your message below.");
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() && !voiceTranscript.trim() && !photoFile) {
      setSubmitError("Please upload a photo, record a voice note, or write a short note.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const formData = new FormData();
      formData.append("description", description.trim() || voiceTranscript.trim());
      formData.append("reporter_name", reporterName.trim() || "Anonymous Reporter");
      if (user?.email) {
        formData.append("reporter_email", user.email);
      }
      formData.append("auto_dispatch", "true");

      if (voiceTranscript.trim()) {
        formData.append("voice_transcript", voiceTranscript.trim());
      }
      if (placeQuery.trim()) {
        formData.append("query", placeQuery.trim());
      }
      if (resolvedPlace) {
        formData.append("place_id", resolvedPlace.place_id);
        formData.append("venue_name", resolvedPlace.venue_name);
        formData.append("formatted_address", resolvedPlace.formatted_address);
        formData.append("lat", String(resolvedPlace.lat));
        formData.append("lng", String(resolvedPlace.lng));
        formData.append("service_sector", resolvedPlace.service_sector);
      }
      if (photoFile) {
        formData.append("photo", photoFile);
      }
      if (voiceBlob) {
        formData.append(
          "voice",
          new File([voiceBlob], "voice_note.webm", { type: voiceBlob.type || "audio/webm" })
        );
      }

      const result = await submitIssue(formData);
      setSubmissionResult(result);
      setBoundingBoxes(result.ai_triage.bounding_boxes || []);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Could not reach the server. Please make sure the backend service is running."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols */}
        <div className="space-y-5 lg:col-span-7">
          {/* Step 1: Place Search / GPS */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  1. Find the Place or Use Your Location
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualPgOpen(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>+ Add PG / Hostel Manually</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={resolvingPlace}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:text-blue-300"
                >
                  <Compass className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Use My Location</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={placeQuery}
                  onChange={(e) => setPlaceQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleLookupPlace();
                    }
                  }}
                  placeholder="Type a campus block, hostel, restaurant, mall, street, or subway..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>
              <button
                type="button"
                disabled={resolvingPlace || !placeQuery.trim()}
                onClick={() => void handleLookupPlace()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {resolvingPlace ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>Find Contact</span>
              </button>
            </div>

            {savedPgs.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Saved PGs:</span>
                {savedPgs.slice(0, 5).map((pg) => (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => {
                      setPlaceQuery(pg.pg_name);
                      void handleLookupPlace(pg.pg_name);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
                  >
                    {pg.pg_name}
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Search any place via Google Maps / civic directory, tap &ldquo;Use My Location&rdquo;, or click &ldquo;+ Add PG / Hostel Manually&rdquo; to save owner numbers &amp; email.
              </p>
            )}

            {locationStatus && (
              <p className="mt-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-[11px] font-medium text-blue-800 dark:border-blue-500/30 dark:bg-blue-950/35 dark:text-blue-200">
                {locationStatus}
              </p>
            )}

            {mapsConfigured === false && (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                <strong>Google Maps API key not set in backend .env yet:</strong> add{" "}
                <code>GOOGLE_MAPS_API_KEY</code> (with Places API (New), Geocoding &amp; Geolocation APIs enabled) to{" "}
                <code>D:\Ecoresolve\.env</code> so &ldquo;Use My Location&rdquo; pulls live nearby venues, verified phone numbers &amp; websites.
              </p>
            )}

            {resolvedPlace?.maps_error && (
              <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300">
                Google Maps API notice: {resolvedPlace.maps_error}
              </p>
            )}

            {resolvedPlace?.candidates && resolvedPlace.candidates.length > 1 && (
              <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <p className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Nearby Google Maps places ({resolvedPlace.candidates.length}) — pick the exact spot:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {resolvedPlace.candidates.map((cand) => {
                    const active = cand.place_id === resolvedPlace.place_id;
                    return (
                      <button
                        key={cand.place_id || cand.venue_name}
                        type="button"
                        onClick={() => handleSelectCandidate(cand)}
                        className={`rounded-xl border px-2.5 py-1 text-left text-[11px] font-medium transition ${
                          active
                            ? "border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                        }`}
                      >
                        {cand.venue_name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Photo Upload */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  2. Upload or Snap a Photo
                </h2>
              </div>
              {photoFile && (
                <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  {photoFile.name}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="flex flex-col items-center justify-center rounded-2xl border-2 border-blue-200 bg-blue-50/70 px-4 py-5 text-center transition hover:border-blue-400 hover:bg-blue-100/60 dark:border-blue-500/35 dark:bg-blue-950/30 dark:hover:border-blue-400"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                  <Camera className="h-5 w-5" />
                </div>
                <span className="mt-2 text-xs font-bold text-blue-900 dark:text-blue-200">
                  Open Live Camera
                </span>
                <span className="mt-0.5 text-[11px] text-blue-700/80 dark:text-blue-300/80">
                  Snap a photo directly using webcam or phone camera
                </span>
              </button>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center transition hover:border-emerald-400 hover:bg-emerald-50/30 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-emerald-500/60 dark:hover:bg-slate-950">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Upload className="h-5 w-5" />
                </div>
                <span className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                  Upload Image File
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  Choose JPG, PNG, or WebP from your device
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoSelect(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            {photoPreviewUrl && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
                <canvas
                  ref={canvasRef}
                  className="h-auto w-full rounded-xl object-contain"
                />
              </div>
            )}
          </div>

          {/* Step 3: Voice & Short Note */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  3. Add a Quick Voice Note or Description
                </h2>
              </div>

              <div>
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>Record Voice</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex animate-pulse items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-500/50 dark:bg-rose-600/25 dark:text-rose-200"
                  >
                    <MicOff className="h-3.5 w-3.5" />
                    <span>Stop ({recordSeconds}s)</span>
                  </button>
                )}
              </div>
            </div>

            {voiceNotice && (
              <p className="mb-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                {voiceNotice}
              </p>
            )}
            {voiceAudioUrl && (
              <audio controls src={voiceAudioUrl} className="mb-3 h-9 w-full" />
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  What You Said (Voice Summary)
                </label>
                <input
                  type="text"
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  placeholder="Optional summary of your voice message..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Short Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the leak, broken light, pothole, or food hygiene problem..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Your Name
                </label>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            {submitError && (
              <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Checking Photo, Grouping Reports &amp; Sending Notice...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Submit Issue &amp; Notify Authority</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right 5 Cols */}
        <div className="space-y-5 lg:col-span-5">
          {resolvedPlace ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1 text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Official Contact &amp; Helpdesk Found
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    resolvedPlace.venue_contact.contact_source ===
                    "not_found_manual_entry_required"
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {resolvedPlace.venue_contact.contact_source ===
                  "not_found_manual_entry_required"
                    ? "Add PG / Owner Contact"
                    : placeLive
                    ? "Verified Contact"
                    : "Directory Match"}
                </span>
              </div>
              <ContactDispatchCard
                sector={resolvedPlace.service_sector}
                venueName={resolvedPlace.venue_name}
                formattedAddress={resolvedPlace.formatted_address}
                venueType={resolvedPlace.venue_type}
                placeId={resolvedPlace.place_id}
                lat={resolvedPlace.lat}
                lng={resolvedPlace.lng}
                assignedAuthority={resolvedPlace.assigned_authority}
                venueContact={resolvedPlace.venue_contact}
                escalationPortal={resolvedPlace.escalation_portal}
                escalationUrl={resolvedPlace.escalation_url}
                escalationHelpline={resolvedPlace.escalation_helpline}
                fromCache={resolvedPlace.from_cache}
              />
            </div>
          ) : (
            <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/45">
              <MapPin className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-600" />
              <h3 className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-200">
                No Place Selected Yet
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Search any venue, PG/hostel, campus building, or street above, or tap
                &ldquo;Use My Location&rdquo; to look up its phone number, official email,
                and government helpdesk.
              </p>
            </div>
          )}

          {/* Post-Submission Result Card */}
          {submissionResult && (
            <div className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-5 shadow-md dark:border-emerald-500/40 dark:bg-slate-900/85">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {submissionResult.is_duplicate_merged
                      ? "Combined with Existing Report"
                      : "Report Created & Notice Sent"}
                  </span>
                  <h3 className="mt-2 font-mono text-lg font-bold text-slate-900 dark:text-white">
                    #{submissionResult.ticket.ticket_id}
                  </h3>
                </div>
                <span className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-bold text-amber-700 dark:border-slate-700 dark:bg-slate-950 dark:text-amber-300">
                  {submissionResult.ai_triage.priority} ({submissionResult.ai_triage.priority_score}/100)
                </span>
              </div>

              {submissionResult.is_duplicate_merged && submissionResult.merge_reason && (
                <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200">
                  <GitMerge className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                  <div>
                    <p className="font-bold">Same Problem Already Reported Nearby</p>
                    <p className="mt-0.5 opacity-90">
                      Your report was added to #{submissionResult.ticket.ticket_id} so the
                      team sees higher urgency without duplicate spam.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Problem Type
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                    {submissionResult.ai_triage.category}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Estimated Waste
                  </p>
                  <p className="mt-0.5 font-mono font-bold text-cyan-700 dark:text-cyan-300">
                    {submissionResult.ai_triage.estimated_waste_per_hour}{" "}
                    {submissionResult.ai_triage.eco_unit}/hr
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPgModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Send to Owner (Email / WhatsApp / Call)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Send Email with Attachment</span>
                </button>
                {submissionResult.dispatch_links.whatsapp_link && (
                  <a
                    href={submissionResult.dispatch_links.whatsapp_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Send on WhatsApp</span>
                  </a>
                )}
                {submissionResult.dispatch_links.tel_link && (
                  <a
                    href={submissionResult.dispatch_links.tel_link}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>Call to Raise Dispute</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void downloadEvidencePackPdf(submissionResult.ticket.ticket_id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Evidence Pack PDF</span>
                </button>
                <a
                  href={submissionResult.dispatch_links.escalation_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                >
                  <span>Higher Authority Backup</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <Link
                href={`/tickets/${submissionResult.ticket.ticket_id}`}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-600 dark:bg-slate-800"
              >
                <span>Track Progress &amp; Updates</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </form>

      <CameraCaptureModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => handlePhotoSelect(file)}
        title="Snap Complaint Photo"
      />

      <EmailComposerModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        ticket={submissionResult?.ticket || null}
      />

      <PgComplaintModal
        isOpen={pgModalOpen}
        onClose={() => setPgModalOpen(false)}
        ticket={submissionResult?.ticket || null}
      />

      <ManualPgModal
        isOpen={manualPgOpen}
        onClose={() => setManualPgOpen(false)}
        initialName={placeQuery}
        onSaved={(pg) => {
          setSavedPgs((prev) => [pg, ...prev.filter((x) => x.id !== pg.id)]);
          setPlaceQuery(pg.pg_name);
          setResolvedPlace({
            place_id: pg.id,
            venue_name: pg.pg_name,
            formatted_address: pg.address,
            primary_type: "hostel",
            service_sector: "private",
            venue_type: "private_hostel_pg",
            lat: 12.9012,
            lng: 80.2279,
            venue_contact: {
              official_phone: pg.primary_phone,
              additional_phones: pg.additional_phones,
              official_email: pg.owner_email,
              website_uri: pg.website_or_blog_url || pg.google_maps_url,
              contact_source: "pg_directory",
            },
            assigned_authority: `${pg.pg_name} Management`,
            escalation_portal: "National Consumer Helpline (1915)",
            escalation_url: "https://consumerhelpline.gov.in/",
            escalation_helpline: "1915",
            from_cache: false,
            candidates: [],
          });
        }}
      />
    </div>
  );
}
