import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Check,
  Maximize2,
  RotateCw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { sanitizeImageSrc } from '../lib/security';

export const PASSPORT_OUT_WIDTH = 360; // Standard 3:4 (35x45mm equivalent ratio 3:4)
export const PASSPORT_OUT_HEIGHT = 480;
export const MAX_RAW_PASSPORT_BYTES = 12 * 1024 * 1024; // Accept phone photos up to 12MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

interface PassportPhotoModalProps {
  file?: File | null;
  initialSrc?: string;
  memberName: string;
  onSave: (passportDataUrl: string) => void;
  onRemove?: () => void;
  onClose: () => void;
  onError: (msg: string) => void;
}

const FRAME_W = 240;
const FRAME_H = 320; // exact 3:4 aspect ratio matching 360x480 output

function getRotatedDimensions(natW: number, natH: number, rotationDeg: number) {
  const normalized = ((rotationDeg % 360) + 360) % 360;
  const swapped = normalized === 90 || normalized === 270;
  return {
    effW: swapped ? natH : natW,
    effH: swapped ? natW : natH,
  };
}

function clampOffsets(
  offsetX: number,
  offsetY: number,
  natW: number,
  natH: number,
  rotationDeg: number,
  zoom: number,
  frameW: number,
  frameH: number
) {
  if (!natW || !natH) return { x: 0, y: 0 };
  const { effW, effH } = getRotatedDimensions(natW, natH, rotationDeg);
  const coverScale = Math.max(frameW / effW, frameH / effH);
  const totalScale = coverScale * zoom;
  const drawnW = effW * totalScale;
  const drawnH = effH * totalScale;
  const maxX = Math.max(0, (drawnW - frameW) / 2);
  const maxY = Math.max(0, (drawnH - frameH) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, offsetX)),
    y: Math.max(-maxY, Math.min(maxY, offsetY)),
  };
}

function computeAutoOffsetY(
  natW: number,
  natH: number,
  rotationDeg: number,
  zoom: number
): number {
  const { effW, effH } = getRotatedDimensions(natW, natH, rotationDeg);
  const coverScale = Math.max(FRAME_W / effW, FRAME_H / effH);
  const drawnH = effH * coverScale * zoom;
  const maxY = Math.max(0, (drawnH - FRAME_H) / 2);
  // Nudge tall portrait photos slightly upward so head/face sits naturally in the oval
  return Math.round(maxY * 0.35);
}

export function PassportPhotoModal({
  file,
  initialSrc,
  memberName,
  onSave,
  onRemove,
  onClose,
  onError,
}: PassportPhotoModalProps) {
  const [sourceUrl, setSourceUrl] = useState('');
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');

  const imgRef = useRef<HTMLImageElement | null>(null);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, originX: 0, originY: 0 });

  const loadFromFile = useCallback(
    (selectedFile: File) => {
      if (!ALLOWED_MIME_TYPES.has(selectedFile.type)) {
        const msg = 'Tafadhali chagua picha ya JPG, PNG, WebP au GIF.';
        setLoadError(msg);
        onError(msg);
        return;
      }
      if (selectedFile.size > MAX_RAW_PASSPORT_BYTES) {
        const msg = 'Picha ni kubwa mno (upeo 12MB). Chagua picha nyingine.';
        setLoadError(msg);
        onError(msg);
        return;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(selectedFile);
      objectUrlRef.current = nextUrl;
      setLoadError('');
      setRotation(0);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setImgSize({ w: 0, h: 0 });
      setSourceUrl(nextUrl);
    },
    [onError]
  );

  // Initialize image source
  useEffect(() => {
    if (file) {
      loadFromFile(file);
    } else if (initialSrc) {
      const safe = sanitizeImageSrc(initialSrc);
      if (safe) {
        setLoadError('');
        setRotation(0);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        setSourceUrl(safe);
      }
    }
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [file, initialSrc, loadFromFile]);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const drawCroppedToCanvas = useCallback(
    (outW: number, outH: number): HTMLCanvasElement | null => {
      const img = imgRef.current;
      if (!img || !imgSize.w || !imgSize.h) return null;

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // Official clean light background so transparent PNGs never turn black
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);

      const { effW, effH } = getRotatedDimensions(imgSize.w, imgSize.h, rotation);
      const coverScale = Math.max(outW / effW, outH / effH);
      const totalScale = coverScale * zoom;
      const ratio = outW / FRAME_W;

      ctx.save();
      ctx.translate(outW / 2 + offset.x * ratio, outH / 2 + offset.y * ratio);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(totalScale, totalScale);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, -imgSize.w / 2, -imgSize.h / 2, imgSize.w, imgSize.h);
      ctx.restore();

      return canvas;
    },
    [imgSize.h, imgSize.w, offset.x, offset.y, rotation, zoom]
  );

  // Keep live miniature preview synced cleanly
  useEffect(() => {
    if (!imgSize.w || !imgSize.h) {
      setPreviewUrl('');
      return;
    }
    const canvas = drawCroppedToCanvas(180, 240);
    if (!canvas) return;
    try {
      setPreviewUrl(canvas.toDataURL('image/jpeg', 0.8));
    } catch {
      setPreviewUrl('');
    }
  }, [drawCroppedToCanvas, imgSize.h, imgSize.w]);

  const handleImageLoad = () => {
    const img = imgRef.current;
    if (!img) return;
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    setImgSize({ w: natW, h: natH });
    const autoY = computeAutoOffsetY(natW, natH, 0, 1);
    setOffset(clampOffsets(0, autoY, natW, natH, 0, 1, FRAME_W, FRAME_H));
  };

  const handleImageError = () => {
    setLoadError('Picha hii imeshindwa kufunguka. Tafadhali jaribu picha nyingine.');
  };

  const handleZoomChange = (nextZoom: number) => {
    if (!imgSize.w || !imgSize.h) return;
    const clampedZoom = Math.max(1, Math.min(3, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    setOffset((prev) =>
      clampOffsets(prev.x, prev.y, imgSize.w, imgSize.h, rotation, clampedZoom, FRAME_W, FRAME_H)
    );
  };

  const handleRotate = () => {
    if (!imgSize.w || !imgSize.h) return;
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    const autoY = computeAutoOffsetY(imgSize.w, imgSize.h, nextRot, zoom);
    setOffset(clampOffsets(0, autoY, imgSize.w, imgSize.h, nextRot, zoom, FRAME_W, FRAME_H));
  };

  const handleReset = () => {
    if (!imgSize.w || !imgSize.h) return;
    setZoom(1);
    setRotation(0);
    const autoY = computeAutoOffsetY(imgSize.w, imgSize.h, 0, 1);
    setOffset(clampOffsets(0, autoY, imgSize.w, imgSize.h, 0, 1, FRAME_W, FRAME_H));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!imgSize.w || !imgSize.h) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(
      clampOffsets(
        dragRef.current.originX + dx,
        dragRef.current.originY + dy,
        imgSize.w,
        imgSize.h,
        rotation,
        zoom,
        FRAME_W,
        FRAME_H
      )
    );
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    dragRef.current.pointerId = -1;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleSave = () => {
    if (saving || !imgSize.w || !imgSize.h) return;
    setSaving(true);
    try {
      const canvas = drawCroppedToCanvas(PASSPORT_OUT_WIDTH, PASSPORT_OUT_HEIGHT);
      if (!canvas) {
        onError('Imeshindikana kupanga picha. Jaribu tena.');
        return;
      }
      // Compress iteratively to keep localStorage lightweight and crisp
      let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      if (dataUrl.length > 140_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      }
      if (dataUrl.length > 140_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.58);
      }
      const safe = sanitizeImageSrc(dataUrl);
      if (!safe) {
        onError('Picha haijaweza kuhifadhiwa kwa usalama.');
        return;
      }
      onSave(safe);
      onClose();
    } catch {
      onError('Imeshindikana kuchakata picha hii.');
    } finally {
      setSaving(false);
    }
  };

  // Visual CSS transform matching canvas math 1:1
  const { effW, effH } = getRotatedDimensions(imgSize.w, imgSize.h, rotation);
  const coverScale = imgSize.w && imgSize.h ? Math.max(FRAME_W / effW, FRAME_H / effH) : 1;
  const visualScale = coverScale * zoom;

  return (
    <div
      className="fixed inset-0 z-[60] bg-navy-950/75 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passport-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <input
        ref={filePickerRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) loadFromFile(picked);
          e.target.value = '';
        }}
      />

      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3
              id="passport-modal-title"
              className="font-display text-base font-bold text-navy-900 truncate"
            >
              Panga Picha ya Passport (35×45mm)
            </h3>
            <p className="text-xs text-slate-500 truncate">
              {memberName} · Sogeza na kuza picha kichwa kikae ndani ya fremu ya duara-refu
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Funga"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loadError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-center space-y-3">
              <p className="text-xs text-rose-800 font-medium">{loadError}</p>
              <button
                type="button"
                onClick={() => filePickerRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                Chagua Picha Nyingine
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center sm:items-start justify-center gap-6">
              {/* Interactive Crop Stage */}
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div
                  className="relative rounded-xl overflow-hidden border-2 border-navy-900 bg-white shadow-inner select-none touch-none cursor-grab active:cursor-grabbing"
                  style={{ width: FRAME_W, height: FRAME_H }}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                >
                  {sourceUrl && (
                    <img
                      ref={imgRef}
                      src={sourceUrl}
                      alt="Hakiki picha ya passport"
                      onLoad={handleImageLoad}
                      onError={handleImageError}
                      draggable={false}
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        width: imgSize.w || 'auto',
                        height: imgSize.h || 'auto',
                        maxWidth: 'none',
                        maxHeight: 'none',
                        transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${visualScale})`,
                        transformOrigin: 'center center',
                        opacity: imgSize.w ? 1 : 0,
                      }}
                    />
                  )}

                  {/* Official Passport Alignment Guide (NOT baked into output) */}
                  <svg
                    viewBox={`0 0 ${FRAME_W} ${FRAME_H}`}
                    className="pointer-events-none absolute inset-0 w-full h-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <mask id="passport-guide-mask">
                        <rect width={FRAME_W} height={FRAME_H} fill="white" />
                        <ellipse cx={FRAME_W / 2} cy={FRAME_H * 0.43} rx={68} ry={88} fill="black" />
                      </mask>
                    </defs>
                    <rect
                      width={FRAME_W}
                      height={FRAME_H}
                      fill="rgba(6, 17, 33, 0.22)"
                      mask="url(#passport-guide-mask)"
                    />
                    <ellipse
                      cx={FRAME_W / 2}
                      cy={FRAME_H * 0.43}
                      rx={68}
                      ry={88}
                      fill="none"
                      stroke="#e6b830"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                    />
                    {/* Eye-level horizontal guide */}
                    <line
                      x1={FRAME_W * 0.24}
                      y1={FRAME_H * 0.39}
                      x2={FRAME_W * 0.76}
                      y2={FRAME_H * 0.39}
                      stroke="rgba(255,255,255,0.65)"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    {/* Vertical centerline */}
                    <line
                      x1={FRAME_W / 2}
                      y1={FRAME_H * 0.14}
                      x2={FRAME_W / 2}
                      y2={FRAME_H * 0.72}
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="1"
                      strokeDasharray="3 4"
                    />
                    {/* Shoulder line guide */}
                    <path
                      d={`M ${FRAME_W * 0.12} ${FRAME_H * 0.94} Q ${FRAME_W / 2} ${FRAME_H * 0.68} ${FRAME_W * 0.88} ${FRAME_H * 0.94}`}
                      fill="none"
                      stroke="rgba(255,255,255,0.55)"
                      strokeWidth="1.2"
                      strokeDasharray="5 4"
                    />
                  </svg>
                </div>
                <p className="text-[11px] text-slate-500">
                  Buruta picha juu/chini/kushoto/kulia kuipanga
                </p>
              </div>

              {/* Side Previews & Tips */}
              <div className="flex-1 w-full space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                  <p className="text-xs font-bold text-navy-900">Mwonekano wa Mwisho</p>
                  <div className="flex items-end gap-4">
                    <div className="text-center space-y-1">
                      <div className="w-[66px] h-[88px] rounded-md overflow-hidden border border-slate-300 bg-white shadow-xs">
                        {previewUrl && (
                          <img
                            src={previewUrl}
                            alt="Hakiki Passport 35x45mm"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 block">
                        35×45mm
                      </span>
                    </div>
                    <div className="text-center space-y-1">
                      <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-gold-500 bg-white shadow-xs">
                        {previewUrl && (
                          <img
                            src={previewUrl}
                            alt="Hakiki Akaunti"
                            className="w-full h-full object-cover object-top"
                          />
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 block">Akaunti</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-[11px] text-slate-600 leading-relaxed">
                  <p className="font-semibold text-slate-800">Kiwango Sahihi cha Passport:</p>
                  <ul className="space-y-1 list-disc pl-4">
                    <li>Weka macho kwenye mstari wa katikati.</li>
                    <li>Kichwa na mabega vionekane vizuri ndani ya fremu.</li>
                    <li>Picha itahifadhiwa kiotomatiki kwa uwiano rasmi (360×480px, JPEG nyepesi).</li>
                  </ul>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => filePickerRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Chagua Nyingine
                  </button>
                  {onRemove && initialSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        onRemove();
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors"
                    >
                      Ondoa Picha
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Controls */}
          {!loadError && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={!imgSize.w}
                  onClick={() => handleZoomChange(zoom - 0.15)}
                  aria-label="Punguza ukubwa"
                  className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  disabled={!imgSize.w}
                  value={zoom}
                  onChange={(e) => handleZoomChange(Number(e.target.value))}
                  aria-label="Kuza picha"
                  className="flex-1 accent-navy-900 cursor-pointer disabled:opacity-40"
                />
                <button
                  type="button"
                  disabled={!imgSize.w}
                  onClick={() => handleZoomChange(zoom + 0.15)}
                  aria-label="Ongeza ukubwa"
                  className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <span className="font-mono text-xs font-semibold text-navy-900 w-11 text-right tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={!imgSize.w}
                  onClick={handleRotate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-800 text-xs font-semibold transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Zungusha 90°
                </button>
                <button
                  type="button"
                  disabled={!imgSize.w}
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-800 text-xs font-semibold transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Weka Katikati
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
          >
            Ghairi
          </button>
          <button
            type="button"
            disabled={saving || Boolean(loadError) || !imgSize.w}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'Inahifadhi...' : 'Hifadhi Passport'}
          </button>
        </div>
      </div>
    </div>
  );
}
