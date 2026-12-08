'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  InvitationTemplate,
  TextElementConfig,
  ImageElementConfig,
  TextAlign,
  ImageFit,
} from '../types/template';
import {
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  SkipForward,
  Plus,
  Trash2,
  Save,
  Film,
  Type,
  Image as ImageIcon,
  Sparkles,
  ArrowLeft,
  Eye,
  Sliders,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize2,
  CheckCircle2,
  Clock,
  Layers,
  Volume2,
  VolumeX,
  FileVideo,
  Crosshair,
  Move,
  ChevronRight,
  Filter,
  Upload,
  Video,
  Music,
  AlertCircle,
  Loader2,
  Edit3,
  FolderInput,
  X,
} from 'lucide-react';
import { uploadDirectToSupabase } from '../lib/supabaseClient';

interface VisualTimelineEditorProps {
  template: InvitationTemplate;
  categories?: string[];
  onBack: () => void;
  onSave: (updatedTemplate: InvitationTemplate) => void;
}

/** Pack non-overlapping timeline clips into the minimum number of horizontal rows (lanes). */
function packElementsIntoLanes<T extends { startTime: number; endTime: number }>(items: T[]): T[][] {
  if (!items || items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.startTime - b.startTime);
  const lanes: { end: number; items: T[] }[] = [];
  for (const item of sorted) {
    const start = Number(item.startTime) || 0;
    const end = Math.max(start + 0.5, Number(item.endTime) || start + 0.5);
    let placed = false;
    for (const lane of lanes) {
      if (lane.end <= start + 0.05) {
        lane.items.push(item);
        lane.end = end;
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push({ end, items: [item] });
    }
  }
  return lanes.map((l) => l.items);
}

export default function VisualTimelineEditor({
  template: initialTemplate,
  categories,
  onBack,
  onSave,
}: VisualTimelineEditorProps) {
  const [template, setTemplate] = useState<InvitationTemplate>(() => ({
    ...initialTemplate,
    textElements: initialTemplate?.textElements || [],
    imageElements: initialTemplate?.imageElements || [],
  }));
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<'text' | 'image' | 'video' | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Inactive Elements toggle (defaults to false so only elements active at current second are shown)
  const [showInactiveElements, setShowInactiveElements] = useState(false);

  // Inspector tab: 'inspector' | 'layers' | 'video'
  const [inspectorTab, setInspectorTab] = useState<'inspector' | 'layers' | 'video'>('inspector');
  const [canvasBackdropColor, setCanvasBackdropColor] = useState('#0A0A10');
  const videoCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  // Video & Audio Upload & Status states
  const [videoLoadError, setVideoLoadError] = useState<string | null>(null);
  const [isVideoUploading, setIsVideoUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);

  const [isAudioUploading, setIsAudioUploading] = useState(false);
  const [audioUploadProgress, setAudioUploadProgress] = useState(0);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

  // Timeline track filter: 'all' | 'video' | 'text' | 'image'
  const [trackFilter, setTrackFilter] = useState<'all' | 'video' | 'text' | 'image'>('all');
  // Same-line compact horizontal packing toggle (defaults to true)
  const [compactTimeline, setCompactTimeline] = useState<boolean>(true);
  // Rename & Relocate modal inside editor
  const [showMetaModal, setShowMetaModal] = useState<boolean>(false);
  const [metaTitle, setMetaTitle] = useState<string>(initialTemplate?.title || '');
  const [metaCategory, setMetaCategory] = useState<string>(initialTemplate?.category || 'Wedding');
  const [metaReligion, setMetaReligion] = useState<string>(initialTemplate?.religion || 'Hindu');
  const [metaBadgeText, setMetaBadgeText] = useState<string>(initialTemplate?.badgeText || '');
  const [metaDescription, setMetaDescription] = useState<string>(initialTemplate?.description || '');

  // Fetch full template configuration if missing elements
  useEffect(() => {
    let isMounted = true;
    if (initialTemplate?.id) {
      fetch(`/api/templates/${initialTemplate.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((fullData) => {
          if (isMounted && fullData && fullData.id) {
            setTemplate((prev) => ({
              ...prev,
              ...fullData,
              textElements: (fullData.textElements && fullData.textElements.length > 0) ? fullData.textElements : (prev.textElements || []),
              imageElements: (fullData.imageElements && fullData.imageElements.length > 0) ? fullData.imageElements : (prev.imageElements || []),
            }));
            setMetaTitle(fullData.title || '');
            setMetaCategory(fullData.category || 'Wedding');
            setMetaReligion(fullData.religion || 'Hindu');
            setMetaBadgeText(fullData.badgeText || '');
            setMetaDescription(fullData.description || '');
          }
        })
        .catch((err) => console.warn('Could not fetch full template details in editor:', err));
    }
    return () => {
      isMounted = false;
    };
  }, [initialTemplate.id]);

  // Timeline Track Dragging & Trimming State (mode: 'start' trims startTime, 'end' trims endTime, 'move' shifts block)
  const [timelineDrag, setTimelineDrag] = useState<{
    id: string;
    type: 'text' | 'image';
    mode: 'start' | 'end' | 'move';
    startX: number;
    initialStart: number;
    initialEnd: number;
  } | null>(null);

  // Test data injection for live preview (text + photos)
  const [previewUserData, setPreviewUserData] = useState({
    groomName: 'Sai Krishna',
    brideName: 'Deepika',
    ceremonyTitle: 'శుభ వివాహం / Subha Vivaham',
    eventDate: 'Sunday, 15 December 2026',
    muhurthamTime: 'Sumuhurtham: 10:24 AM',
    venue: 'Sri Venkateswara Kalyana Mandapam, Hyderabad',
    rsvp: 'With Best Compliments from Family & Friends',
    parentsNames: 'Smt. Sarojini & Sri. Rama Rao',
  });
  const [showTestDataPanel, setShowTestDataPanel] = useState(false);

  // Live real photo previews mapped by slotKey (photo_1, photo_2...) or elementId
  const [previewUserPhotos, setPreviewUserPhotos] = useState<Record<string, string>>({
    photo_1: '/samples/groom.jpg',
    photo_2: '/samples/bride.jpg',
    photo_3: '/samples/couple.jpg',
    photo_4: '/samples/groom.jpg',
    photo_5: '/samples/bride.jpg',
    photo_6: '/samples/chroma_sample.png',
    womanPhoto: '/samples/bride.jpg',
    manPhoto: '/samples/groom.jpg',
  });
  const [processedChromaPhotos, setProcessedChromaPhotos] = useState<Record<string, string>>({});
  const [previewUserVideos, setPreviewUserVideos] = useState<Record<string, string>>({});
  const [customUploadedFonts, setCustomUploadedFonts] = useState<string[]>([]);
  const [previewingAnimId, setPreviewingAnimId] = useState<string | null>(null);
  const [previewingAnimProgress, setPreviewingAnimProgress] = useState<number>(1);
  const fontFileInputRef = useRef<HTMLInputElement>(null);
  const userVideoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const userVideoCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});

  // Restore previously uploaded custom fonts from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('custom_uploaded_fonts');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setCustomUploadedFonts(parsed);
        }
      }
    } catch (_) {}
  }, []);

  // Real-time canvas Chroma Key loop for Custom Uploaded Videos (< 6s)
  useEffect(() => {
    let animId: number;
    let isCancelled = false;

    const renderKeyedUserVideos = () => {
      if (isCancelled) return;

      (template.imageElements || []).forEach((imgEl) => {
        const videoSrc = previewUserVideos[imgEl.id] || previewUserVideos[imgEl.field];
        if (!videoSrc) return;

        const v = userVideoRefs.current[imgEl.id];
        const c = userVideoCanvasRefs.current[imgEl.id];
        if (!v) return;

        const isVisible = currentTime >= imgEl.startTime && currentTime <= (imgEl.endTime || template.durationSeconds || 60);
        if (isPlaying && isVisible) {
          if (v.paused) v.play().catch(() => {});
        } else {
          if (!v.paused) v.pause();
          if (v.duration) {
            const relTime = Math.max(0, (currentTime - imgEl.startTime) % v.duration);
            if (Math.abs(v.currentTime - relTime) > 0.15) {
              v.currentTime = relTime;
            }
          }
        }

        if (c && imgEl.chromaKey && v.readyState >= 2) {
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            if (c.width !== v.videoWidth && v.videoWidth > 0) {
              c.width = v.videoWidth;
              c.height = v.videoHeight;
            }
            ctx.drawImage(v, 0, 0, c.width, c.height);
            try {
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const d = imgData.data;
              const cleanHex = (imgEl.chromaKeyColor || '#00FF00').replace('#', '');
              const kr = parseInt(cleanHex.substring(0, 2), 16) || 0;
              const kg = parseInt(cleanHex.substring(2, 4), 16) || 255;
              const kb = parseInt(cleanHex.substring(4, 6), 16) || 0;
              const threshold = (imgEl.chromaKeySimilarity || 0.25) * 440;

              for (let i = 0; i < d.length; i += 4) {
                const r = d[i], g = d[i + 1], b = d[i + 2];
                const dist = Math.sqrt((r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2);
                if (dist < threshold) {
                  d[i + 3] = 0;
                }
              }
              ctx.putImageData(imgData, 0, 0);
            } catch (_) {}
          }
        }
      });

      animId = requestAnimationFrame(renderKeyedUserVideos);
    };

    renderKeyedUserVideos();
    return () => {
      isCancelled = true;
      cancelAnimationFrame(animId);
    };
  }, [previewUserVideos, template.imageElements, isPlaying, currentTime, template.durationSeconds]);

  // Client-side Chroma Key Processor using offscreen canvas
  const processChromaKey = useCallback((sourceUrl: string, keyColorHex: string = '#00FF00', similarity: number = 0.25): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(sourceUrl);
        ctx.drawImage(img, 0, 0);
        try {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;
          const cleanHex = (keyColorHex || '#00FF00').replace('#', '');
          const kr = parseInt(cleanHex.substring(0, 2), 16) || 0;
          const kg = parseInt(cleanHex.substring(2, 4), 16) || 255;
          const kb = parseInt(cleanHex.substring(4, 6), 16) || 0;
          const threshold = (similarity || 0.25) * 440;

          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const dist = Math.sqrt((r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2);
            if (dist < threshold) {
              d[i + 3] = 0; // Transparent
            }
          }
          ctx.putImageData(imgData, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (_) {
          resolve(sourceUrl);
        }
      };
      img.onerror = () => resolve(sourceUrl);
      img.src = sourceUrl;
    });
  }, []);

  // Sync Chroma Key processing on any photo or chroma setting change
  useEffect(() => {
    (template.imageElements || []).forEach((imgEl, idx) => {
      const isChroma = imgEl.chromaKey || imgEl.animationType === 'chroma_key';
      if (isChroma) {
        const defaultSrc = idx === 0 ? '/samples/groom.jpg' : idx === 1 ? '/samples/bride.jpg' : idx === 2 ? '/samples/couple.jpg' : '/samples/chroma_sample.png';
        const src =
          previewUserPhotos[imgEl.field] ||
          previewUserPhotos[imgEl.id] ||
          imgEl.placeholderUrl ||
          defaultSrc;
        processChromaKey(src, imgEl.chromaKeyColor || '#00FF00', imgEl.chromaKeySimilarity || 0.25).then((keyed) => {
          setProcessedChromaPhotos((prev) => ({ ...prev, [imgEl.id]: keyed }));
        });
      }
    });
  }, [template.imageElements, previewUserPhotos, processChromaKey]);

  // Real-time canvas Chroma Key loop for Master Background Video
  useEffect(() => {
    if (!template.masterVideoChromaKey) return;
    const v = videoRef.current;
    const c = videoCanvasRef.current;
    if (!v || !c) return;

    let animId: number;
    let isCancelled = false;

    const renderKeyedVideoFrame = () => {
      if (isCancelled) return;
      if (v.readyState >= 2 && c) {
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          if (c.width !== v.videoWidth && v.videoWidth > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
          }
          ctx.drawImage(v, 0, 0, c.width, c.height);
          try {
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const d = imgData.data;
            const cleanHex = (template.masterVideoChromaKeyColor || '#00FF00').replace('#', '');
            const kr = parseInt(cleanHex.substring(0, 2), 16) || 0;
            const kg = parseInt(cleanHex.substring(2, 4), 16) || 255;
            const kb = parseInt(cleanHex.substring(4, 6), 16) || 0;
            const threshold = (template.masterVideoChromaKeySimilarity || 0.25) * 440;

            for (let i = 0; i < d.length; i += 4) {
              const r = d[i], g = d[i + 1], b = d[i + 2];
              const dist = Math.sqrt((r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2);
              if (dist < threshold) {
                d[i + 3] = 0;
              }
            }
            ctx.putImageData(imgData, 0, 0);
          } catch (_) {}
        }
      }
      animId = requestAnimationFrame(renderKeyedVideoFrame);
    };

    renderKeyedVideoFrame();
    return () => {
      isCancelled = true;
      cancelAnimationFrame(animId);
    };
  }, [
    template.masterVideoChromaKey,
    template.masterVideoChromaKeyColor,
    template.masterVideoChromaKeySimilarity,
    template.videoUrl,
    template.masterVideoPath,
    isPlaying,
    currentTime,
  ]);

  // Full Video Render Preview Modal State
  const [isRenderingPreview, setIsRenderingPreview] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderStep, setRenderStep] = useState('');
  const [renderedVideoUrl, setRenderedVideoUrl] = useState<string | null>(null);
  const [showRenderModal, setShowRenderModal] = useState(false);

  // Video and Canvas Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  // Dragging and resizing state
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [resizeHandle, setResizeHandle] = useState<string | null>(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [elementStartPos, setElementStartPos] = useState({ x: 0, y: 0, width: 0, height: 0 });

  const canvasWidth = template.canvasWidth || 1920;
  const canvasHeight = template.canvasHeight || 1080;
  const duration = template.durationSeconds || 60;

  // Selected element lookup
  const selectedTextElement = (template.textElements || []).find((t) => t.id === selectedElementId);
  const selectedImageElement = (template.imageElements || []).find((i) => i.id === selectedElementId);

  // Master Background Video Direct Upload in Editor
  const handleMasterVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      alert('Please upload a valid MP4/MOV/WebM video file');
      return;
    }

    // Immediately create local object URL so video starts playing instantly in editor
    const localBlob = URL.createObjectURL(file);
    setTemplate((prev) => ({
      ...prev,
      videoUrl: localBlob,
      masterVideoPath: localBlob,
    }));
    setVideoLoadError(null);
    setIsVideoUploading(true);
    setVideoUploadProgress(5);

    try {
      const result = await uploadDirectToSupabase(
        file,
        'template-assets',
        'videos',
        (pct) => setVideoUploadProgress(pct)
      );

      setVideoUploadProgress(100);
      setTemplate((prev) => ({
        ...prev,
        videoUrl: result.publicUrl,
        masterVideoPath: result.publicUrl,
      }));
      setSaveToast('Master video uploaded and connected to Supabase!');
      setTimeout(() => setSaveToast(null), 3500);
    } catch (err: any) {
      console.error('Video upload error:', err);
      alert(`Local preview is active, but Supabase upload failed: ${err.message}`);
    } finally {
      setIsVideoUploading(false);
      setVideoUploadProgress(0);
    }
  };

  // Background Audio / Music Track Direct Upload in Editor (Bypasses Vercel 4.5MB limit)
  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/') && !file.name.match(/\.(mp3|wav|m4a|aac|ogg)$/i)) {
      alert('Please upload a valid MP3/WAV/M4A/AAC audio file');
      return;
    }

    const localBlob = URL.createObjectURL(file);
    setTemplate((prev) => ({
      ...prev,
      audioUrl: localBlob,
      audioPath: localBlob,
    }));
    setIsAudioUploading(true);
    setAudioUploadProgress(5);

    try {
      const result = await uploadDirectToSupabase(
        file,
        'template-assets',
        'audio',
        (pct) => setAudioUploadProgress(pct)
      );

      setAudioUploadProgress(100);
      setTemplate((prev) => ({
        ...prev,
        audioUrl: result.publicUrl,
        audioPath: result.publicUrl,
      }));
      setSaveToast('Audio track uploaded and connected to Supabase!');
      setTimeout(() => setSaveToast(null), 3500);
    } catch (err: any) {
      console.error('Audio upload error:', err);
      alert(`Local audio preview is active, but Supabase upload failed: ${err.message}`);
    } finally {
      setIsAudioUploading(false);
      setAudioUploadProgress(0);
    }
  };

  const handleRemoveAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setTemplate((prev) => ({
      ...prev,
      audioUrl: '',
      audioPath: '',
    }));
    setSaveToast('Audio track removed');
    setTimeout(() => setSaveToast(null), 3000);
  };

  // Video playback sync with high-precision 60 FPS requestAnimationFrame loop
  const togglePlay = async () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      if (audioRef.current) audioRef.current.pause();
      setIsPlaying(false);
    } else {
      try {
        setVideoLoadError(null);
        await videoRef.current.play();
        if (audioRef.current && (template.audioUrl || template.audioPath)) {
          audioRef.current.currentTime = videoRef.current.currentTime;
          audioRef.current.play().catch(() => {});
        }
        setIsPlaying(true);
      } catch (err: any) {
        console.warn('Playback error, retrying muted:', err);
        if (!isMuted && videoRef.current) {
          setIsMuted(true);
          videoRef.current.muted = true;
          try {
            await videoRef.current.play();
            setIsPlaying(true);
          } catch (e2) {
            setVideoLoadError('Could not start video playback. Click "Upload / Change Video" to re-upload.');
          }
        } else {
          setVideoLoadError('Could not start video playback. Please verify master video source.');
        }
      }
    }
  };

  useEffect(() => {
    let animId: number;
    const syncFrame = () => {
      if (videoRef.current && !videoRef.current.paused) {
        const vTime = videoRef.current.currentTime;
        setCurrentTime(vTime);
        if (audioRef.current && (template.audioUrl || template.audioPath)) {
          if (Math.abs(audioRef.current.currentTime - vTime) > 0.3) {
            audioRef.current.currentTime = vTime;
          }
        }
        animId = requestAnimationFrame(syncFrame);
      }
    };
    if (isPlaying) {
      animId = requestAnimationFrame(syncFrame);
    }
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isPlaying, template.audioUrl, template.audioPath]);

  const handleTimeUpdate = () => {
    if (videoRef.current && !isPlaying) {
      const vTime = videoRef.current.currentTime;
      setCurrentTime(vTime);
      if (audioRef.current && (template.audioUrl || template.audioPath)) {
        if (Math.abs(audioRef.current.currentTime - vTime) > 0.3) {
          audioRef.current.currentTime = vTime;
        }
      }
    }
  };

  const seekTo = (timeInSec: number) => {
    const clamped = Math.max(0, Math.min(timeInSec, duration));
    setCurrentTime(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
    if (audioRef.current && (template.audioUrl || template.audioPath)) {
      audioRef.current.currentTime = clamped;
    }
  };

  const stepFrame = (forward: boolean) => {
    const step = 1 / 30; // 30 fps
    seekTo(currentTime + (forward ? step : -step));
  };

  // Timeline track dragging & handle trimming start
  const handleTimelineDragStart = (
    e: React.MouseEvent,
    id: string,
    type: 'text' | 'image',
    mode: 'start' | 'end' | 'move',
    startTime: number,
    endTime: number
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedElementId(id);
    setSelectedType(type);
    setInspectorTab('inspector');
    // Automatically seek playhead to element start time if outside its active window
    if (currentTime < startTime || currentTime > endTime) {
      seekTo(startTime);
    }
    setTimelineDrag({
      id,
      type,
      mode,
      startX: e.clientX,
      initialStart: startTime,
      initialEnd: endTime,
    });
  };

  // Convert canvas coordinates to preview overlay scale
  const getScale = useCallback(() => {
    if (!containerRef.current) return 1;
    const rect = containerRef.current.getBoundingClientRect();
    return rect.width / canvasWidth;
  }, [canvasWidth]);

  // Add new elements
  const addTextElement = () => {
    const currentTexts = template.textElements || [];
    const num = currentTexts.length + 1;
    const newId = `txt_${Date.now()}`;
    const newEl: TextElementConfig = {
      id: newId,
      field: `text_${num}`,
      label: `Text ${num}`,
      defaultText: `Custom Field ${num}`,
      x: Math.round(canvasWidth / 2),
      y: Math.round(canvasHeight / 2),
      fontSize: 46,
      fontFamily: 'Ponnala',
      fontColor: '#FFE082',
      fontWeight: 'normal',
      strokeEnabled: false,
      strokeWidth: 2,
      strokeColor: '#000000',
      animationType: 'fade',
      animationDuration: 0.8,
      textAlign: 'center',
      startTime: Math.floor(currentTime),
      endTime: Math.min(duration, Math.floor(currentTime) + 10),
      fadeIn: 0.6,
      fadeOut: 0.6,
    };
    setTemplate((prev) => ({
      ...prev,
      textElements: [...(prev.textElements || []), newEl],
    }));
    setSelectedElementId(newId);
    setSelectedType('text');
    setInspectorTab('inspector');
  };

  const addImageElement = () => {
    const currentImages = template.imageElements || [];
    const nextSlotNum = currentImages.length + 1;
    const newId = `img_${Date.now()}`;
    const newEl: ImageElementConfig = {
      id: newId,
      field: `photo_${nextSlotNum}`,
      label: `Photo ${nextSlotNum}: Portrait ${nextSlotNum}`,
      x: template.orientation === '9:16' ? 240 : 680,
      y: template.orientation === '9:16' ? 420 : 120,
      width: template.orientation === '9:16' ? 600 : 560,
      height: template.orientation === '9:16' ? 780 : 700,
      fit: 'cover',
      startTime: Math.floor(currentTime),
      endTime: Math.min(duration, Math.floor(currentTime) + 8),
      animationType: nextSlotNum % 2 === 1 ? 'ink_reveal' : 'brush_stroke',
      animationDuration: 1.2,
      placeholderUrl: `/assets/candidate_logo${(nextSlotNum % 4) + 1}.png`,
    };
    setTemplate((prev) => {
      const updatedImages = [...(prev.imageElements || []), newEl];
      return {
        ...prev,
        imageElements: updatedImages,
        photoSlotsCount: updatedImages.length,
        hasPhoto: true,
      };
    });
    setSelectedElementId(newId);
    setSelectedType('image');
    setInspectorTab('inspector');
  };

  const deleteElement = (id: string, type: 'text' | 'image') => {
    if (type === 'text') {
      setTemplate((prev) => ({
        ...prev,
        textElements: (prev.textElements || []).filter((t) => t.id !== id),
      }));
    } else {
      setTemplate((prev) => {
        const remainingImages = (prev.imageElements || []).filter((i) => i.id !== id);
        return {
          ...prev,
          imageElements: remainingImages,
          photoSlotsCount: remainingImages.length,
          hasPhoto: remainingImages.length > 0,
        };
      });
    }
    if (selectedElementId === id) {
      setSelectedElementId(null);
      setSelectedType(null);
    }
  };

  const updateTextElement = (id: string, updates: Partial<TextElementConfig>) => {
    setTemplate((prev) => ({
      ...prev,
      textElements: (prev.textElements || []).map((t) => (t.id === id ? { ...t, ...updates } : t)),
    }));
  };

  const updateImageElement = (id: string, updates: Partial<ImageElementConfig>) => {
    setTemplate((prev) => ({
      ...prev,
      imageElements: (prev.imageElements || []).map((i) => (i.id === id ? { ...i, ...updates } : i)),
    }));
  };

  // Dragging and canvas interaction
  const handleMouseDown = (
    e: React.MouseEvent,
    id: string,
    type: 'text' | 'image',
    handle: string | null = null
  ) => {
    e.stopPropagation();
    e.preventDefault(); // Prevents native text selection when dragging
    setSelectedElementId(id);
    setSelectedType(type);
    setInspectorTab('inspector');

    const el =
      type === 'text'
        ? (template.textElements || []).find((t) => t.id === id)
        : (template.imageElements || []).find((i) => i.id === id);

    if (!el) return;

    if (handle) {
      setIsResizing(true);
      setResizeHandle(handle);
    } else {
      setIsDragging(true);
    }

    setDragStart({ x: e.clientX, y: e.clientY });
    setElementStartPos({
      x: el.x,
      y: el.y,
      width: 'width' in el ? el.width : 300,
      height: 'height' in el ? el.height : 100,
    });
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      // Timeline dragging and trimming
      if (timelineDrag && timelineRef.current) {
        const rect = timelineRef.current.getBoundingClientRect();
        const deltaPx = e.clientX - timelineDrag.startX;
        const deltaSec = (deltaPx / rect.width) * duration;

        if (timelineDrag.mode === 'start') {
          const rawNewStart = timelineDrag.initialStart + deltaSec;
          const clampedStart = Math.max(0, Math.min(timelineDrag.initialEnd - 0.5, rawNewStart));
          const finalStart = Math.round(clampedStart * 10) / 10;
          if (timelineDrag.type === 'text') {
            updateTextElement(timelineDrag.id, { startTime: finalStart });
          } else {
            updateImageElement(timelineDrag.id, { startTime: finalStart });
          }
          seekTo(finalStart);
        } else if (timelineDrag.mode === 'end') {
          const rawNewEnd = timelineDrag.initialEnd + deltaSec;
          const clampedEnd = Math.max(timelineDrag.initialStart + 0.5, Math.min(duration, rawNewEnd));
          const finalEnd = Math.round(clampedEnd * 10) / 10;
          if (timelineDrag.type === 'text') {
            updateTextElement(timelineDrag.id, { endTime: finalEnd });
          } else {
            updateImageElement(timelineDrag.id, { endTime: finalEnd });
          }
          seekTo(finalEnd);
        } else if (timelineDrag.mode === 'move') {
          const blockDuration = timelineDrag.initialEnd - timelineDrag.initialStart;
          const rawNewStart = timelineDrag.initialStart + deltaSec;
          const clampedStart = Math.max(0, Math.min(duration - blockDuration, rawNewStart));
          const finalStart = Math.round(clampedStart * 10) / 10;
          const finalEnd = Math.round((finalStart + blockDuration) * 10) / 10;
          if (timelineDrag.type === 'text') {
            updateTextElement(timelineDrag.id, { startTime: finalStart, endTime: finalEnd });
          } else {
            updateImageElement(timelineDrag.id, { startTime: finalStart, endTime: finalEnd });
          }
          seekTo(finalStart);
        }
        return;
      }

      if (!isDragging && !isResizing) return;
      const scale = getScale();
      const deltaX = (e.clientX - dragStart.x) / scale;
      const deltaY = (e.clientY - dragStart.y) / scale;

      if (isDragging && selectedElementId && selectedType) {
        const rawX = Math.round(elementStartPos.x + deltaX);
        const rawY = Math.round(elementStartPos.y + deltaY);

        if (selectedType === 'text') {
          // Clamp inside canvas bounds
          const clampedX = Math.max(30, Math.min(canvasWidth - 30, rawX));
          const clampedY = Math.max(30, Math.min(canvasHeight - 30, rawY));
          updateTextElement(selectedElementId, { x: clampedX, y: clampedY });
        } else {
          const clampedX = Math.max(0, Math.min(canvasWidth - 50, rawX));
          const clampedY = Math.max(0, Math.min(canvasHeight - 50, rawY));
          updateImageElement(selectedElementId, { x: clampedX, y: clampedY });
        }
      } else if (isResizing && selectedElementId && selectedType === 'image') {
        let newW = elementStartPos.width;
        let newH = elementStartPos.height;
        let newX = elementStartPos.x;
        let newY = elementStartPos.y;

        if (resizeHandle?.includes('e')) newW = Math.max(100, elementStartPos.width + deltaX);
        if (resizeHandle?.includes('s')) newH = Math.max(100, elementStartPos.height + deltaY);
        if (resizeHandle?.includes('w')) {
          const possibleW = elementStartPos.width - deltaX;
          if (possibleW > 100) {
            newW = possibleW;
            newX = elementStartPos.x + deltaX;
          }
        }
        if (resizeHandle?.includes('n')) {
          const possibleH = elementStartPos.height - deltaY;
          if (possibleH > 100) {
            newH = possibleH;
            newY = elementStartPos.y + deltaY;
          }
        }

        updateImageElement(selectedElementId, {
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newW),
          height: Math.round(newH),
        });
      }
    },
    [isDragging, isResizing, selectedElementId, selectedType, dragStart, elementStartPos, resizeHandle, getScale, canvasWidth, canvasHeight, timelineDrag, duration]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setIsResizing(false);
    setResizeHandle(null);
    setTimelineDrag(null);
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  // Timeline scrubbing click/drag
  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    seekTo(ratio * duration);
  };

  // Save / Publish Template
  const handleSaveTemplate = async () => {
    setIsSaving(true);
    try {
      const payload: InvitationTemplate = {
        ...template,
        isPublished: true,
        textElements: template.textElements || [],
        imageElements: template.imageElements || [],
        photoSlotsCount: (template.imageElements || []).length > 0
          ? (template.imageElements || []).length
          : (template.photoSlotsCount || 0),
        hasPhoto: (template.imageElements || []).length > 0 ? true : template.hasPhoto,
      };
      const res = await fetch(`/api/templates/${template.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveToast('Template configuration published successfully!');
        onSave(payload);
        setTimeout(() => setSaveToast(null), 3500);
      } else {
        alert(`Error saving template: ${data.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Save error: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Full Video Render Preview
  const handleTriggerRenderPreview = async () => {
    setIsRenderingPreview(true);
    setShowRenderModal(true);
    setRenderProgress(0.05);
    setRenderStep('Initializing rendering engine...');
    setRenderedVideoUrl(null);

    try {
      const formData = new FormData();
      formData.append('templateId', template.id);
      formData.append('previewMode', 'true');
      formData.append('templateConfig', JSON.stringify(template));
      Object.entries(previewUserData).forEach(([k, v]) => formData.append(k, v));

      const res = await fetch('/api/render?async=true', {
        method: 'POST',
        headers: { 'x-async-render': 'true' },
        body: formData,
      });

      const data = await res.json();
      if (res.ok && data.jobId) {
        const jobId = data.jobId;
        const interval = setInterval(async () => {
          try {
            const statusRes = await fetch(`/api/render/status/${jobId}`);
            if (statusRes.ok) {
              const statusData = await statusRes.json();
              setRenderProgress(statusData.progress || 0.1);
              setRenderStep(statusData.step || 'Processing...');

              if (statusData.status === 'completed') {
                clearInterval(interval);
                setIsRenderingPreview(false);
                setRenderedVideoUrl(statusData.videoUrl);
              } else if (statusData.status === 'failed') {
                clearInterval(interval);
                setIsRenderingPreview(false);
                alert(`Render failed: ${statusData.error}`);
              }
            }
          } catch (_) {}
        }, 1200);
      } else {
        setIsRenderingPreview(false);
        alert(data.error || 'Failed to start render');
      }
    } catch (err: any) {
      setIsRenderingPreview(false);
      alert(`Render preview error: ${err.message}`);
    }
  };

  // Resolve dynamic display text
  const resolveDisplayText = (txtEl: TextElementConfig) => {
    // When editing in studio, defaultText takes precedence so admins can customize text and see results immediately
    if (txtEl.defaultText && txtEl.defaultText.trim() !== '') {
      return txtEl.defaultText;
    }
    const key = txtEl.field as keyof typeof previewUserData;
    if (previewUserData[key] && previewUserData[key].trim() !== '') {
      return previewUserData[key];
    }
    if (txtEl.field === 'coupleNames') {
      return `${previewUserData.groomName || 'Groom'} & ${previewUserData.brideName || 'Bride'}`;
    }
    return txtEl.label || 'Text Element';
  };

  // Formatting duration helper
  const formatSec = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    const ms = Math.floor((s % 1) * 10);
    return `${mins}:${secs.toString().padStart(2, '0')}.${ms}`;
  };

  return (
    <div className="flex flex-col h-screen bg-[#0A0A10] text-slate-100 overflow-hidden select-none">
      {/* Top Header Bar */}
      <header className="h-14 bg-[#12121C] border-b border-[#232332] px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 pr-1 border-r border-[#26263A]">
            <img src="/logo.png" alt="My Invitation" className="w-8 h-8 object-contain drop-shadow" />
            <span className="font-playfair text-sm font-bold tracking-wide text-white hidden sm:inline">
              My Invitation
            </span>
          </div>

          <button
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1A28] hover:bg-[#252538] text-slate-300 hover:text-white text-xs font-semibold transition-all border border-[#2A2A3E]"
          >
            <ArrowLeft className="w-4 h-4" />
            Catalog
          </button>

          <div className="h-5 w-[1px] bg-[#26263A]" />

          <div>
            <div className="flex items-center gap-2">
              <span className="font-playfair text-sm font-bold text-white truncate max-w-xs sm:max-w-md">
                {template.title}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                {template.category} • {template.religion || 'Hindu'}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                {template.orientation}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMetaTitle(template.title || '');
                  setMetaCategory(template.category || 'Wedding');
                  setMetaReligion(template.religion || 'Hindu');
                  setMetaBadgeText(template.badgeText || '');
                  setMetaDescription(template.description || '');
                  setShowMetaModal(true);
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E1E2E] hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-[#2E2E44] text-[10px] font-semibold transition-colors"
                title="Rename template or move to another category"
              >
                <Edit3 className="w-3 h-3" />
                <span>Rename / Move</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-400">
              Canvas: {canvasWidth} × {canvasHeight}px • Duration: {duration}s
            </p>
          </div>
        </div>

        {/* Center element add buttons & Ghost toggle */}
        <div className="hidden md:flex items-center gap-2">
          <button
            onClick={addTextElement}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181826] hover:bg-amber-500/15 border border-amber-500/30 hover:border-amber-500/60 text-amber-300 text-xs font-semibold transition-all shadow-sm"
          >
            <Type className="w-3.5 h-3.5" />
            + Add Text
          </button>

          <button
            onClick={addImageElement}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181826] hover:bg-purple-500/15 border border-purple-500/30 hover:border-purple-500/60 text-purple-300 text-xs font-semibold transition-all shadow-sm"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            + Add Photo Placeholder
          </button>

          {/* Show All Inactive Elements (Ghost Mode) */}
          <button
            onClick={() => setShowInactiveElements(!showInactiveElements)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
              showInactiveElements
                ? 'bg-amber-500/20 border-amber-500 text-amber-300 shadow-sm shadow-amber-500/20'
                : 'bg-[#181826] border-[#2A2A3E] text-slate-400 hover:text-white'
            }`}
            title="When active, all text & photo elements remain visible as outlines at all timestamps so you can easily edit them"
          >
            <Eye className="w-3.5 h-3.5" />
            {showInactiveElements ? 'Showing All Timings' : 'Active Time Only'}
          </button>

          <button
            onClick={() => setShowTestDataPanel(!showTestDataPanel)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
              showTestDataPanel
                ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                : 'bg-[#181826] border-[#2A2A3E] text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Test Data
          </button>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleTriggerRenderPreview}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-md shadow-purple-500/20 transition-all active:scale-95"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Full Video Preview
          </button>

          <button
            onClick={handleSaveTemplate}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-bold text-xs shadow-lg shadow-amber-500/20 transition-all active:scale-95 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Saving...' : 'Publish Template'}
          </button>
        </div>
      </header>

      {/* Save Notification Toast */}
      {saveToast && (
        <div className="fixed top-16 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/90 text-black font-bold text-xs shadow-2xl backdrop-blur-md animate-bounce">
          <CheckCircle2 className="w-4 h-4" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Main Workspace (Preview + Configuration Panel) */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left/Center: Video Canvas Overlay Player */}
        <div className="flex-1 flex flex-col bg-[#07070C] p-4 overflow-hidden items-center justify-center relative">
          {/* Aspect-constrained Preview Container: strictly keeps aspect ratio without height clipping */}
          <div
            ref={containerRef}
            className="relative bg-black rounded-xl border border-[#2A2A3E] shadow-2xl overflow-hidden flex items-center justify-center select-none"
            style={{
              aspectRatio: template.orientation === '9:16' ? '9 / 16' : '16 / 9',
              height: template.orientation === '9:16' ? 'min(58vh, 580px)' : 'auto',
              width: template.orientation === '9:16' ? 'auto' : 'min(100%, calc(min(58vh, 580px) * 16 / 9))',
              maxHeight: 'min(58vh, 580px)',
              maxWidth: '100%',
            }}
          >
            {/* Background Master Video / Keyed Canvas */}
            {template.masterVideoChromaKey ? (
              <>
                <canvas
                  ref={videoCanvasRef}
                  className="w-full h-full object-cover pointer-events-none z-20"
                />
                <video
                  ref={videoRef}
                  src={template.videoUrl || template.masterVideoPath || (template as any).master_video_url || ''}
                  className="hidden"
                  muted={isMuted}
                  playsInline
                  crossOrigin="anonymous"
                  preload="auto"
                  onError={() => setVideoLoadError('Master background video could not be loaded from URL. Click "Video & Audio" to re-upload.')}
                  onLoadedData={() => setVideoLoadError(null)}
                  onLoadedMetadata={(e) => {
                    const vidDur = Math.round(e.currentTarget.duration);
                    if (vidDur && vidDur > 0 && Math.abs(vidDur - duration) > 1) {
                      setTemplate((p) => ({ ...p, durationSeconds: vidDur }));
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => {
                    setIsPlaying(false);
                    if (audioRef.current) {
                      audioRef.current.pause();
                      audioRef.current.currentTime = 0;
                    }
                  }}
                  onSeeked={() => {
                    if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
                  }}
                  onTimeUpdate={handleTimeUpdate}
                />
              </>
            ) : (
              <video
                ref={videoRef}
                src={template.videoUrl || template.masterVideoPath || (template as any).master_video_url || ''}
                className="w-full h-full object-cover pointer-events-none"
                muted={isMuted}
                playsInline
                crossOrigin="anonymous"
                preload="auto"
                onError={() => setVideoLoadError('Master background video could not be loaded from URL. Click "Video & Audio" to re-upload.')}
                onLoadedData={() => setVideoLoadError(null)}
                onLoadedMetadata={(e) => {
                  const vidDur = Math.round(e.currentTarget.duration);
                  if (vidDur && vidDur > 0 && Math.abs(vidDur - duration) > 1) {
                    setTemplate((p) => ({ ...p, durationSeconds: vidDur }));
                  }
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                  setIsPlaying(false);
                  if (audioRef.current) {
                    audioRef.current.pause();
                    audioRef.current.currentTime = 0;
                  }
                }}
                onSeeked={() => {
                  if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
                }}
                onTimeUpdate={handleTimeUpdate}
              />
            )}

            {/* Background Audio (Music Track) synchronized with video */}
            {(template.audioUrl || template.audioPath) && (
              <audio
                ref={audioRef}
                src={template.audioUrl || template.audioPath}
                preload="auto"
                muted={isMuted}
                onPlay={() => setIsAudioPlaying(true)}
                onPause={() => setIsAudioPlaying(false)}
                onEnded={() => setIsAudioPlaying(false)}
              />
            )}

            {/* Video Load Warning Banner */}
            {videoLoadError && (
              <div className="absolute inset-x-4 top-4 z-40 p-3 rounded-xl bg-amber-500/20 border border-amber-500/40 backdrop-blur-md text-amber-200 text-xs flex items-center justify-between shadow-2xl">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{videoLoadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('video');
                    videoFileInputRef.current?.click();
                  }}
                  className="px-2.5 py-1 rounded bg-amber-500 text-black font-bold text-[11px] hover:bg-amber-400 shrink-0"
                >
                  Upload Video
                </button>
              </div>
            )}

            {/* Canvas Interactive Overlay Layer */}
            <div className="absolute inset-0 pointer-events-auto overflow-hidden">
              {/* Image Placeholders */}
              {(template.imageElements || []).map((imgEl, idx) => {
                const isVisible = currentTime >= imgEl.startTime && currentTime <= imgEl.endTime;
                const isSelected = selectedElementId === imgEl.id;

                // Strict timeframe visibility: only elements active at this second are shown
                if (!isVisible && !showInactiveElements) {
                  return null;
                }

                const scale = getScale();
                const left = imgEl.x * scale;
                const top = imgEl.y * scale;
                const width = imgEl.width * scale;
                const height = imgEl.height * scale;

                // Procedural brush/ink animation synced to playhead scrubbing
                const animDur = imgEl.animationDuration || 1.2;
                const elapsed = Math.max(0, currentTime - imgEl.startTime);
                const progress = isVisible ? Math.min(1, elapsed / animDur) : (showInactiveElements ? 1 : 0);

                let clipPath = 'none';
                let animOpacity = 1;
                let animTransform = 'none';

                if (imgEl.animationType === 'ink_reveal') {
                  const radius = progress >= 1 ? 140 : progress * 140;
                  clipPath = progress >= 1 ? 'none' : `circle(${radius}% at 50% 50%)`;
                  animTransform = `scale(${0.92 + 0.08 * progress})`;
                  animOpacity = progress < 0.1 ? progress * 10 : 1;
                } else if (imgEl.animationType === 'brush_stroke') {
                  const p = progress * 100;
                  clipPath = progress >= 1 ? 'none' : `polygon(0% 0%, ${Math.min(100, p * 1.15)}% 0%, ${p}% 100%, 0% 100%)`;
                  animOpacity = Math.min(1, progress * 2.5);
                } else if (imgEl.animationType === 'fade') {
                  animOpacity = progress;
                }

                return (
                  <div
                    key={imgEl.id}
                    onMouseDown={(e) => handleMouseDown(e, imgEl.id, 'image')}
                    style={{
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${width}px`,
                      height: `${height}px`,
                      transform: `rotate(${imgEl.rotation || 0}deg)`,
                      opacity: !isVisible ? 0.35 : 1,
                      borderRadius: imgEl.shape === 'circle' ? '50%' : imgEl.shape === 'oval' ? '50% / 35%' : imgEl.shape === 'rounded' ? '20px' : undefined,
                    }}
                    className={`absolute cursor-move transition-shadow z-10 ${
                      isSelected
                        ? 'ring-2 ring-purple-500 shadow-xl shadow-purple-500/40 z-30'
                        : isVisible
                        ? 'border border-purple-400/60 hover:border-purple-300 z-10'
                        : 'border border-dashed border-purple-500/50 hover:border-purple-300 z-10'
                    }`}
                  >
                    {/* Inner image representation with procedural reveal animation */}
                    <div
                      style={{
                        clipPath,
                        opacity: animOpacity,
                        transform: animTransform,
                        borderRadius: imgEl.shape === 'circle' ? '50%' : imgEl.shape === 'oval' ? '50% / 35%' : imgEl.shape === 'rounded' ? '20px' : undefined,
                        transition: isPlaying ? 'none' : 'clip-path 0.05s ease-out, transform 0.05s ease-out',
                      }}
                      className="w-full h-full relative overflow-hidden bg-purple-950/20 backdrop-blur-xs"
                    >
                      {(() => {
                        const isChroma = imgEl.chromaKey || imgEl.animationType === 'chroma_key';
                        const customVideo = previewUserVideos[imgEl.id] || previewUserVideos[imgEl.field];
                        const customPhoto = previewUserPhotos[imgEl.field] || previewUserPhotos[imgEl.id];
                        const defaultPhoto =
                          idx === 0
                            ? '/samples/groom.jpg'
                            : idx === 1
                            ? '/samples/bride.jpg'
                            : idx === 2
                            ? '/samples/couple.jpg'
                            : isChroma
                            ? '/samples/chroma_sample.png'
                            : idx % 2 === 0
                            ? '/samples/groom.jpg'
                            : '/samples/bride.jpg';

                        const rawPhotoSrc = customPhoto || imgEl.placeholderUrl || defaultPhoto;
                        const activePhotoSrc =
                          isChroma && processedChromaPhotos[imgEl.id]
                            ? processedChromaPhotos[imgEl.id]
                            : rawPhotoSrc;

                        return (
                          <>
                            {customVideo ? (
                              isChroma ? (
                                <>
                                  <canvas
                                    ref={(el) => {
                                      userVideoCanvasRefs.current[imgEl.id] = el;
                                    }}
                                    className={`w-full h-full ${imgEl.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                                  />
                                  <video
                                    ref={(el) => {
                                      userVideoRefs.current[imgEl.id] = el;
                                    }}
                                    src={customVideo}
                                    loop
                                    muted
                                    playsInline
                                    className="hidden"
                                  />
                                </>
                              ) : (
                                <video
                                  ref={(el) => {
                                    userVideoRefs.current[imgEl.id] = el;
                                  }}
                                  src={customVideo}
                                  loop
                                  muted
                                  playsInline
                                  className={`w-full h-full ${imgEl.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                                />
                              )
                            ) : (
                              <img
                                src={activePhotoSrc}
                                alt={imgEl.label || imgEl.field}
                                className={`w-full h-full ${imgEl.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = '/samples/groom.jpg';
                                }}
                              />
                            )}
                            {/* Photo / Video slot tag */}
                            <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-purple-200 border border-purple-400/40 pointer-events-none flex items-center gap-1 shadow">
                              <span>{imgEl.field}</span>
                              {customVideo && (
                                <span className="px-1 rounded bg-blue-500 text-white text-[8px] font-bold">
                                  VIDEO
                                </span>
                              )}
                              {isChroma && (
                                <span className="px-1 rounded bg-emerald-500 text-white text-[8px] font-bold">
                                  CHROMA
                                </span>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    {/* Resize Handles (Only when selected) */}
                    {isSelected && (
                      <>
                        <div
                          onMouseDown={(e) => handleMouseDown(e, imgEl.id, 'image', 'nw')}
                          className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-white border border-purple-500 rounded-full cursor-nw-resize z-40 shadow-sm"
                        />
                        <div
                          onMouseDown={(e) => handleMouseDown(e, imgEl.id, 'image', 'ne')}
                          className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-white border border-purple-500 rounded-full cursor-ne-resize z-40 shadow-sm"
                        />
                        <div
                          onMouseDown={(e) => handleMouseDown(e, imgEl.id, 'image', 'sw')}
                          className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-white border border-purple-500 rounded-full cursor-sw-resize z-40 shadow-sm"
                        />
                        <div
                          onMouseDown={(e) => handleMouseDown(e, imgEl.id, 'image', 'se')}
                          className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white border border-purple-500 rounded-full cursor-se-resize z-40 shadow-sm"
                        />
                      </>
                    )}
                  </div>
                );
              })}

              {/* Text Elements - Clean Typography Only, NO CSS Black Box or Debug Metadata */}
              {(template.textElements || []).map((txtEl) => {
                const isVisible = currentTime >= txtEl.startTime && currentTime <= txtEl.endTime;
                const isSelected = selectedElementId === txtEl.id;

                // Strict timeframe visibility: only elements active at this second are shown
                if (!isVisible && !showInactiveElements) {
                  return null;
                }

                const scale = getScale();
                const left = txtEl.x * scale;
                const top = txtEl.y * scale;
                const fontSize = Math.max(4, (txtEl.fontSize || 36) * scale);
                let displayText = resolveDisplayText(txtEl);

                // Text animation and timing calculations
                let textOpacity = 1;
                let animTranslateY = 0;
                let animClipPath: string | undefined = undefined;

                const isPreviewingThis = previewingAnimId === txtEl.id;
                const shouldAnimate = isPlaying || isPreviewingThis || (!isSelected && isVisible);

                if (shouldAnimate) {
                  const animDur = txtEl.animationDuration || 0.8;
                  const elapsed = isPreviewingThis
                    ? previewingAnimProgress * animDur
                    : (currentTime - txtEl.startTime);
                  const remaining = txtEl.endTime - currentTime;
                  const animType = txtEl.animationType || 'fade';
                  const fadeOut = txtEl.fadeOut || 0.5;

                  // 1. Fade calculation
                  if (animType === 'fade') {
                    if (elapsed < animDur && animDur > 0) {
                      textOpacity = Math.max(0, Math.min(1, elapsed / animDur));
                    } else if (!isPreviewingThis && remaining < fadeOut && fadeOut > 0) {
                      textOpacity = Math.max(0, Math.min(1, remaining / fadeOut));
                    }
                  }

                  // 2. Slide animation (slide up smoothly)
                  if (animType === 'slide') {
                    if (elapsed < animDur && animDur > 0) {
                      const slideProg = Math.min(1, Math.max(0, elapsed / animDur));
                      animTranslateY = (1 - slideProg) * 24 * scale;
                      textOpacity = slideProg;
                    } else if (!isPreviewingThis && remaining < fadeOut && fadeOut > 0) {
                      textOpacity = Math.max(0, Math.min(1, remaining / fadeOut));
                    }
                  }

                  // 3. Typewriter animation (reveal letters incrementally)
                  if (animType === 'typewriter') {
                    if (elapsed < animDur && animDur > 0) {
                      const typeProg = Math.min(1, Math.max(0, elapsed / animDur));
                      const visibleChars = Math.max(0, Math.ceil(displayText.length * typeProg));
                      displayText = displayText.substring(0, visibleChars);
                    } else if (!isPreviewingThis && remaining < fadeOut && fadeOut > 0) {
                      textOpacity = Math.max(0, Math.min(1, remaining / fadeOut));
                    }
                  }

                  // 4. Circle crop reveal (circular aperture expanding)
                  if (animType === 'circle_crop') {
                    if (elapsed < animDur && animDur > 0) {
                      const circProg = Math.min(1, Math.max(0, elapsed / animDur));
                      animClipPath = `circle(${Math.round(circProg * 100)}% at 50% 50%)`;
                    } else if (!isPreviewingThis && remaining < fadeOut && fadeOut > 0) {
                      textOpacity = Math.max(0, Math.min(1, remaining / fadeOut));
                    }
                  }
                } else if (!isVisible && !isSelected) {
                  textOpacity = 0.5; // Clear ghosting when inactive so editor can see and drag
                }

                const fontWeightCss =
                  txtEl.fontWeight === 'light' || txtEl.fontWeight === '300'
                    ? 300
                    : txtEl.fontWeight === 'bold' || txtEl.fontWeight === '700'
                    ? 700
                    : 400;

                const strokeCss =
                  txtEl.strokeEnabled && (txtEl.strokeWidth || 0) > 0
                    ? `${(txtEl.strokeWidth || 2) * scale}px ${txtEl.strokeColor || '#000000'}`
                    : 'none';

                return (
                  <div
                    key={txtEl.id}
                    onMouseDown={(e) => handleMouseDown(e, txtEl.id, 'text')}
                    style={{
                      left: `${left}px`,
                      top: `${top}px`,
                      transform:
                        txtEl.textAlign === 'center'
                          ? `translate(-50%, calc(-50% + ${animTranslateY}px)) rotate(${txtEl.rotation || 0}deg)`
                          : txtEl.textAlign === 'right'
                          ? `translate(-100%, calc(-50% + ${animTranslateY}px)) rotate(${txtEl.rotation || 0}deg)`
                          : `translate(0, calc(-50% + ${animTranslateY}px)) rotate(${txtEl.rotation || 0}deg)`,
                      opacity: textOpacity,
                    }}
                    className={`absolute cursor-move select-none transition-all ${
                      isSelected
                        ? 'z-50 ring-2 ring-amber-400 ring-offset-2 ring-offset-black/60 bg-black/50 backdrop-blur-xs rounded px-2.5 py-1 shadow-2xl'
                        : isVisible
                        ? 'z-40 hover:ring-1 hover:ring-amber-300/80 rounded px-1.5 py-0.5'
                        : 'z-30 ring-1 ring-dashed ring-amber-400/60 bg-amber-950/30 rounded px-1.5 py-0.5'
                    }`}
                  >
                    {/* Element identifier badge shown only when selected */}
                    {isSelected && (
                      <div className="absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-black/90 text-[10px] font-mono font-medium text-amber-300 border border-amber-500/50 pointer-events-none whitespace-nowrap z-50 shadow-md">
                        {txtEl.label || txtEl.field} ({txtEl.startTime}s - {txtEl.endTime}s)
                      </div>
                    )}

                    {/* Raw, pristine styled text only */}
                    <span
                      style={{
                        fontFamily: txtEl.fontFamily || 'Ponnala',
                        fontSize: `${fontSize}px`,
                        color: txtEl.fontColor || '#FFD700',
                        fontWeight: fontWeightCss,
                        WebkitTextStroke: strokeCss,
                        textAlign: txtEl.textAlign,
                        clipPath: animClipPath,
                        textShadow: txtEl.strokeEnabled ? undefined : '0 1px 3px rgba(0,0,0,0.6)',
                      }}
                      className="block leading-tight whitespace-nowrap pointer-events-none"
                    >
                      {displayText}
                    </span>

                    {/* Small anchor handle dots on corners when selected to indicate draggable object */}
                    {isSelected && (
                      <>
                        <div className="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full bg-amber-400 shadow-sm pointer-events-none" />
                        <div className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 shadow-sm pointer-events-none" />
                        <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 rounded-full bg-amber-400 shadow-sm pointer-events-none" />
                        <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 shadow-sm pointer-events-none" />
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Video Player Floating Scrub / Transport Controls */}
          <div className="w-full max-w-xl mt-3 flex items-center justify-between px-4 py-2 bg-[#12121C]/90 backdrop-blur-md rounded-xl border border-[#232334] shadow-lg">
            <div className="flex items-center gap-2">
              <button
                onClick={() => seekTo(0)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
                title="Restart"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => stepFrame(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
                title="Previous Frame"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlay}
                className="p-2 rounded-xl bg-amber-500 text-black hover:bg-amber-400 font-bold shadow-md transition-all active:scale-95"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                onClick={() => stepFrame(true)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
                title="Next Frame"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="font-mono text-xs text-amber-300 font-bold bg-[#1A1A28] px-3 py-1 rounded-lg border border-[#2B2B3E]">
              {formatSec(currentTime)} <span className="text-slate-500">/</span> {formatSec(duration)}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsMuted(!isMuted)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Right Configuration Inspector & Layers Panel */}
        <aside className="w-80 md:w-96 bg-[#11111A] border-l border-[#222232] flex flex-col shrink-0 overflow-y-auto">
          {/* Header Tab Switcher: Inspector vs Layers vs Master Video */}
          <div className="p-3 border-b border-[#20202E] flex items-center justify-between">
            <div className="flex items-center gap-1 bg-[#181826] p-1 rounded-lg border border-[#28283C]">
              <button
                onClick={() => setInspectorTab('inspector')}
                className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 transition-all ${
                  inspectorTab === 'inspector'
                    ? 'bg-amber-500 text-black shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Inspector {selectedElementId ? `(${selectedType})` : ''}
              </button>
              <button
                onClick={() => setInspectorTab('layers')}
                className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 transition-all ${
                  inspectorTab === 'layers'
                    ? 'bg-amber-500 text-black shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Layers ({((template.textElements || []).length + (template.imageElements || []).length)})
              </button>
              <button
                onClick={() => {
                  setInspectorTab('video');
                  setSelectedElementId(null);
                  setSelectedType('video');
                }}
                className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  inspectorTab === 'video'
                    ? 'bg-amber-500 text-black shadow-sm font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Master Video Track</span>
                {template.masterVideoChromaKey && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-0.5" title="Chroma Key Enabled" />
                )}
              </button>
            </div>

            {selectedElementId && (
              <button
                onClick={() => {
                  setSelectedElementId(null);
                  setSelectedType(null);
                }}
                className="text-[11px] text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-white/5"
              >
                Deselect
              </button>
            )}
          </div>

          {/* Test Data Drawer if toggled */}
          {showTestDataPanel && (
            <div className="p-4 border-b border-[#232336] bg-[#161622] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300">Live Customer Test Data</span>
                <span className="text-[10px] text-slate-400">Previews text injection</span>
              </div>
              <div>
                <label className="text-[10px] text-slate-400">Groom Name</label>
                <input
                  type="text"
                  value={previewUserData.groomName}
                  onChange={(e) => setPreviewUserData({ ...previewUserData, groomName: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#28283C] text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">Bride Name</label>
                <input
                  type="text"
                  value={previewUserData.brideName}
                  onChange={(e) => setPreviewUserData({ ...previewUserData, brideName: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#28283C] text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">Ceremony Title</label>
                <input
                  type="text"
                  value={previewUserData.ceremonyTitle}
                  onChange={(e) => setPreviewUserData({ ...previewUserData, ceremonyTitle: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#28283C] text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">Venue</label>
                <input
                  type="text"
                  value={previewUserData.venue}
                  onChange={(e) => setPreviewUserData({ ...previewUserData, venue: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#28283C] text-xs text-white"
                />
              </div>

              {/* Photo Testing Section */}
              <div className="pt-2 border-t border-[#28283C] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-purple-300">Test Photos for Slots</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewUserPhotos({
                        photo_1: '/samples/groom.jpg',
                        photo_2: '/samples/bride.jpg',
                        photo_3: '/samples/couple.jpg',
                        photo_4: '/samples/groom.jpg',
                        photo_5: '/samples/bride.jpg',
                        photo_6: '/samples/chroma_sample.png',
                        womanPhoto: '/samples/bride.jpg',
                        manPhoto: '/samples/groom.jpg',
                      });
                    }}
                    className="text-[10px] px-2 py-0.5 rounded bg-purple-600/30 text-purple-300 border border-purple-500/40 hover:bg-purple-600 hover:text-white transition-colors"
                  >
                    ✨ Fill All Sample Photos
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                  {(template.imageElements || []).map((imgEl, idx) => {
                    const thumb =
                      previewUserPhotos[imgEl.field] ||
                      previewUserPhotos[imgEl.id] ||
                      (idx === 0 ? '/samples/groom.jpg' : idx === 1 ? '/samples/bride.jpg' : idx === 2 ? '/samples/couple.jpg' : '/samples/chroma_sample.png');
                    return (
                      <div key={imgEl.id} className="p-1.5 rounded bg-[#101018] border border-[#26263A] flex flex-col items-center gap-1">
                        <span className="text-[9px] text-slate-400 font-mono truncate max-w-full">{imgEl.field}</span>
                        <div className="w-10 h-10 rounded bg-black/50 overflow-hidden border border-purple-500/30">
                          <img
                            src={thumb}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* INSPECTOR VIEW: Text Element Selected */}
          {inspectorTab === 'inspector' && selectedType === 'text' && selectedTextElement && (
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#20202E]">
                <div className="flex items-center gap-2 text-amber-300 font-semibold text-xs">
                  <Type className="w-4 h-4" />
                  Text Element: {selectedTextElement.field}
                </div>
                <button
                  onClick={() => deleteElement(selectedTextElement.id, 'text')}
                  className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                  title="Delete element"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Jump to Time & Active Banner */}
              <div className="flex items-center justify-between p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                <span>Active: {selectedTextElement.startTime}s - {selectedTextElement.endTime}s</span>
                <button
                  type="button"
                  onClick={() => seekTo(selectedTextElement.startTime)}
                  className="px-2 py-0.5 rounded bg-amber-500 text-black font-bold text-[10px] hover:bg-amber-400 transition-colors"
                >
                  Jump Playhead
                </button>
              </div>

              {/* Dynamic Field Mapping & Editable Mobile Label */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Field Label (Displayed to User in Mobile App) *
                  </label>
                  <input
                    type="text"
                    value={selectedTextElement.label || ''}
                    onChange={(e) => updateTextElement(selectedTextElement.id, { label: e.target.value })}
                    placeholder="e.g. Groom Name, Bride's Mother, Sumuhurtham"
                    className="w-full px-3 py-2 rounded-xl bg-[#171724] border border-[#2A2A3E] focus:border-amber-500 text-xs text-white outline-none"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    This exact name appears as the input field title in the mobile app.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Field Identifier (Data Key)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={selectedTextElement.field || ''}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { field: e.target.value })}
                      placeholder="e.g. groomName, brideName"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#171724] border border-[#2A2A3E] focus:border-amber-500 text-xs text-amber-300 font-mono outline-none"
                    />
                    <select
                      onChange={(e) => {
                        if (e.target.value) {
                          const optLabel = e.target.options[e.target.selectedIndex].text;
                          updateTextElement(selectedTextElement.id, {
                            field: e.target.value,
                            label: selectedTextElement.label && !selectedTextElement.label.startsWith('Text ')
                              ? selectedTextElement.label
                              : optLabel,
                          });
                        }
                      }}
                      defaultValue=""
                      className="px-2 py-2 rounded-xl bg-[#202030] border border-[#2A2A3E] text-[11px] text-slate-300 outline-none"
                    >
                      <option value="" disabled>Presets...</option>
                      <option value="groomName">Groom Name</option>
                      <option value="brideName">Bride Name</option>
                      <option value="coupleNames">Couple Names</option>
                      <option value="ceremonyTitle">Ceremony Title</option>
                      <option value="eventDate">Event Date</option>
                      <option value="muhurthamTime">Muhurtham Time</option>
                      <option value="venue">Venue Location</option>
                      <option value="rsvp">RSVP / Cordial Welcome</option>
                      <option value="parentsNames">Parents Names</option>
                      <option value="contactPhone">Contact Phone</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Default Preview Text */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Default / Fallback Text</label>
                <input
                  type="text"
                  value={selectedTextElement.defaultText}
                  onChange={(e) => updateTextElement(selectedTextElement.id, { defaultText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#171724] border border-[#2A2A3E] text-xs text-white outline-none"
                />
              </div>

              {/* Character Length Limits (Min & Max Letters in App) */}
              <div className="p-3 bg-[#161622] rounded-xl border border-[#26263A] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-300">
                    Character Limits (Alignment Guard)
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {selectedTextElement.minLength || 0} - {selectedTextElement.maxLength ? `${selectedTextElement.maxLength} chars` : '∞'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Min Letters</label>
                    <input
                      type="number"
                      min="0"
                      max="200"
                      value={selectedTextElement.minLength ?? ''}
                      placeholder="0 (None)"
                      onChange={(e) => {
                        const val = e.target.value === '' ? undefined : Math.max(0, Number(e.target.value));
                        updateTextElement(selectedTextElement.id, { minLength: val });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#101018] border border-[#2A2A3E] text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Max Letters</label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={selectedTextElement.maxLength ?? ''}
                      placeholder="Unlimited"
                      onChange={(e) => {
                        const val = e.target.value === '' ? undefined : Math.max(1, Number(e.target.value));
                        updateTextElement(selectedTextElement.id, { maxLength: val });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#101018] border border-[#2A2A3E] text-xs text-amber-300 font-mono"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  Prevents overly long customer names from breaking alignment and shows live e.g. 7/15 counter in the app.
                </p>
              </div>

              {/* Coordinates (X, Y) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Position X (px)</label>
                  <input
                    type="number"
                    value={selectedTextElement.x}
                    onChange={(e) => updateTextElement(selectedTextElement.id, { x: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#171724] border border-[#2A2A3E] text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Position Y (px)</label>
                  <input
                    type="number"
                    value={selectedTextElement.y}
                    onChange={(e) => updateTextElement(selectedTextElement.id, { y: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#171724] border border-[#2A2A3E] text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Quick Alignment Helpers */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Quick Alignment Snap</label>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateTextElement(selectedTextElement.id, { x: Math.round(canvasWidth / 2) })}
                    className="px-2 py-1 rounded bg-[#1A1A28] hover:bg-[#252538] border border-[#2B2B3E] text-[10px] text-amber-300 font-semibold"
                  >
                    Center X
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTextElement(selectedTextElement.id, { y: 120 })}
                    className="px-2 py-1 rounded bg-[#1A1A28] hover:bg-[#252538] border border-[#2B2B3E] text-[10px] text-slate-300 font-semibold"
                  >
                    Top
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTextElement(selectedTextElement.id, { y: Math.round(canvasHeight / 2) })}
                    className="px-2 py-1 rounded bg-[#1A1A28] hover:bg-[#252538] border border-[#2B2B3E] text-[10px] text-slate-300 font-semibold"
                  >
                    Middle
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTextElement(selectedTextElement.id, { y: canvasHeight - 200 })}
                    className="px-2 py-1 rounded bg-[#1A1A28] hover:bg-[#252538] border border-[#2B2B3E] text-[10px] text-slate-300 font-semibold"
                  >
                    Bottom
                  </button>
                </div>
              </div>

              {/* Font Family & Weight Selection */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-300">Font Family</label>
                      <button
                        type="button"
                        onClick={() => fontFileInputRef.current?.click()}
                        className="text-[10px] text-purple-400 hover:text-purple-300 font-bold flex items-center gap-1 cursor-pointer"
                        title="Upload a custom .ttf, .otf or .woff font file from your PC"
                      >
                        <Upload className="w-3 h-3" />
                        <span>+ Custom Font</span>
                      </button>
                    </div>
                    <input
                      ref={fontFileInputRef}
                      type="file"
                      accept=".ttf,.otf,.woff,.woff2"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const fontName = file.name.replace(/\.[^/.]+$/, '').trim();
                        try {
                          const buffer = await file.arrayBuffer();
                          const fontFace = new FontFace(fontName, buffer);
                          await fontFace.load();
                          document.fonts.add(fontFace);
                          setCustomUploadedFonts((prev) => {
                            const next = Array.from(new Set([...prev, fontName]));
                            try {
                              localStorage.setItem('custom_uploaded_fonts', JSON.stringify(next));
                            } catch (_) {}
                            return next;
                          });
                          updateTextElement(selectedTextElement.id, { fontFamily: fontName });
                          alert(`Custom Font "${fontName}" loaded and applied to layer!`);
                        } catch (err: any) {
                          alert(`Failed to load font: ${err.message}`);
                        }
                      }}
                    />
                    <select
                      value={selectedTextElement.fontFamily}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { fontFamily: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#171724] border border-[#2A2A3E] text-xs text-white"
                    >
                      {customUploadedFonts.length > 0 && (
                        <optgroup label="Uploaded Custom Fonts (మీ ఫాంట్లు)">
                          {customUploadedFonts.map((f) => (
                            <option key={f} value={f}>★ {f}</option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Telugu Fonts (తెలుగు ఫాంట్లు)">
                        <option value="Potti Sreeramulu">Potti Sreeramulu (పొట్టి శ్రీరాములు)</option>
                        <option value="Ponnala">Ponnala Regular (పొన్నాల - వేద మంత్రాలు)</option>
                        <option value="NTR">NTR (బాపు శైలి అక్షరాలు / Bapu-lettering)</option>
                        <option value="Ramabhadra">Ramabhadra (రామభద్ర - హెడ్డింగ్)</option>
                        <option value="Suranna">Suranna (సూరన్న - సాంప్రదాయక)</option>
                        <option value="Gidugu">Gidugu (గిడుగు - ఆధునిక శైలి)</option>
                        <option value="Peddana">Peddana (పెద్దన - రాయల్ స్టైల్)</option>
                        <option value="Dhurjati">Dhurjati (ధూర్జటి - శుభకార్యం)</option>
                        <option value="Noto Sans Telugu">Noto Sans Telugu (స్పష్టమైన శైలి)</option>
                      </optgroup>
                      <optgroup label="English Fonts">
                        <option value="Neuton">Neuton (Classic Editorial)</option>
                        <option value="Tinos">Times New Roman (Tinos Serif)</option>
                        <option value="Cinzel">Cinzel (Royal Header)</option>
                        <option value="Playfair Display">Playfair (Classic Luxury)</option>
                        <option value="Great Vibes">Great Vibes (Cursive Calligraphy)</option>
                        <option value="Montserrat">Montserrat (Clean Modern)</option>
                        <option value="Georgia">Georgia (Editorial Serif)</option>
                        <option value="Roboto">Roboto (Simple Sans)</option>
                      </optgroup>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Font Weight</label>
                    <div className="grid grid-cols-3 gap-1 bg-[#171724] p-1 rounded-lg border border-[#2A2A3E]">
                      {[
                        { label: 'Light', val: 'light' },
                        { label: 'Regular', val: 'normal' },
                        { label: 'Bold', val: 'bold' },
                      ].map((w) => (
                        <button
                          key={w.val}
                          type="button"
                          onClick={() => updateTextElement(selectedTextElement.id, { fontWeight: w.val as any })}
                          className={`py-1 rounded text-[11px] font-semibold transition-all ${
                            (selectedTextElement.fontWeight || 'normal') === w.val
                              ? 'bg-amber-500 text-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Stroke / Outline Toggle & Width Controls */}
                <div className="p-3 bg-[#161622] rounded-xl border border-[#26263A] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300 flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${selectedTextElement.strokeEnabled ? 'bg-amber-400' : 'bg-slate-600'}`} />
                      Enable Text Stroke / Outline
                    </span>
                    <input
                      type="checkbox"
                      checked={!!selectedTextElement.strokeEnabled}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { strokeEnabled: e.target.checked })}
                      className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                    />
                  </div>

                  {selectedTextElement.strokeEnabled && (
                    <div className="pt-2 border-t border-[#222234] grid grid-cols-2 gap-3 animate-fadeIn">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Stroke Width ({selectedTextElement.strokeWidth || 2}px)
                        </label>
                        <input
                          type="range"
                          min="1"
                          max="10"
                          step="0.5"
                          value={selectedTextElement.strokeWidth || 2}
                          onChange={(e) => updateTextElement(selectedTextElement.id, { strokeWidth: Number(e.target.value) })}
                          className="w-full accent-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Stroke Color</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={selectedTextElement.strokeColor || '#000000'}
                            onChange={(e) => updateTextElement(selectedTextElement.id, { strokeColor: e.target.value })}
                            className="w-7 h-7 rounded border border-white/20 bg-transparent cursor-pointer"
                          />
                          <input
                            type="text"
                            value={selectedTextElement.strokeColor || '#000000'}
                            onChange={(e) => updateTextElement(selectedTextElement.id, { strokeColor: e.target.value })}
                            className="flex-1 px-2 py-1 rounded bg-[#101018] border border-[#2A2A3C] text-[11px] text-white font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Text Animation FX */}
                <div className="p-3 bg-[#161622] rounded-xl border border-[#26263A] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-purple-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Text Animation FX
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewingAnimId(selectedTextElement.id);
                          setPreviewingAnimProgress(0);
                          const start = performance.now();
                          const durMs = (selectedTextElement.animationDuration || 0.8) * 1000;
                          const animate = (time: number) => {
                            const p = Math.min(1, (time - start) / durMs);
                            setPreviewingAnimProgress(p);
                            if (p < 1) {
                              requestAnimationFrame(animate);
                            } else {
                              setTimeout(() => setPreviewingAnimId(null), 500);
                            }
                          };
                          requestAnimationFrame(animate);
                        }}
                        className="flex items-center gap-1 px-2 py-0.5 rounded bg-purple-600/40 hover:bg-purple-600 text-[10px] font-bold text-white border border-purple-500/50 shadow transition-colors"
                        title="Preview this text animation on canvas right now"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Play Preview</span>
                      </button>
                      <span className="text-[10px] text-slate-400 font-mono capitalize">
                        {selectedTextElement.animationType || 'fade'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Animation Type</label>
                      <select
                        value={selectedTextElement.animationType || 'fade'}
                        onChange={(e) => {
                          const anim = e.target.value as any;
                          updateTextElement(selectedTextElement.id, { animationType: anim });
                          // Auto trigger animation preview when changed
                          setPreviewingAnimId(selectedTextElement.id);
                          setPreviewingAnimProgress(0);
                          const start = performance.now();
                          const durMs = (selectedTextElement.animationDuration || 0.8) * 1000;
                          const animate = (time: number) => {
                            const p = Math.min(1, (time - start) / durMs);
                            setPreviewingAnimProgress(p);
                            if (p < 1) {
                              requestAnimationFrame(animate);
                            } else {
                              setTimeout(() => setPreviewingAnimId(null), 500);
                            }
                          };
                          requestAnimationFrame(animate);
                        }}
                        className="w-full px-2 py-1.5 rounded bg-[#101018] border border-[#2A2A3C] text-xs text-white"
                      >
                        <option value="fade">1. Fade</option>
                        <option value="slide">2. Slide (Bottom Up)</option>
                        <option value="typewriter">3. Typewriter</option>
                        <option value="circle_crop">4. Circle Crop Reveal</option>
                        <option value="none">5. None</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        FX Duration ({selectedTextElement.animationDuration || 0.8}s)
                      </label>
                      <input
                        type="range"
                        min="0.2"
                        max="3.0"
                        step="0.1"
                        value={selectedTextElement.animationDuration || 0.8}
                        onChange={(e) => updateTextElement(selectedTextElement.id, { animationDuration: Number(e.target.value) })}
                        className="w-full accent-purple-400"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Font Size - with Direct Number Input + Slider */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-300">
                    Font Size ({selectedTextElement.fontSize || 46}px)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="12"
                      max="240"
                      value={selectedTextElement.fontSize || 46}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { fontSize: Math.max(12, Number(e.target.value)) })}
                      className="w-16 px-1.5 py-0.5 rounded bg-[#171724] border border-[#2A2A3E] text-xs font-mono font-bold text-amber-400 text-center"
                    />
                    <span className="text-[10px] text-slate-400">px</span>
                  </div>
                </div>
                <input
                  type="range"
                  min="12"
                  max="180"
                  value={selectedTextElement.fontSize || 46}
                  onChange={(e) => updateTextElement(selectedTextElement.id, { fontSize: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              {/* Font Color & Text Align */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Font Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={selectedTextElement.fontColor}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { fontColor: e.target.value })}
                      className="w-8 h-8 rounded border border-white/20 bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={selectedTextElement.fontColor}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { fontColor: e.target.value })}
                      className="w-20 px-2 py-1 rounded bg-[#171724] border border-[#2A2A3E] text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Alignment</label>
                  <div className="flex items-center gap-1 bg-[#171724] p-1 rounded-lg border border-[#2A2A3E]">
                    {(['left', 'center', 'right'] as TextAlign[]).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => updateTextElement(selectedTextElement.id, { textAlign: al })}
                        className={`flex-1 py-1 rounded flex items-center justify-center ${
                          selectedTextElement.textAlign === al
                            ? 'bg-amber-500 text-black'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {al === 'left' && <AlignLeft className="w-3.5 h-3.5" />}
                        {al === 'center' && <AlignCenter className="w-3.5 h-3.5" />}
                        {al === 'right' && <AlignRight className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Timing Controls */}
              <div className="p-3 bg-[#161622] rounded-xl border border-[#26263A] space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Independent Timing Controls</span>
                  </div>
                  <button
                    onClick={() =>
                      updateTextElement(selectedTextElement.id, {
                        startTime: currentTime,
                        endTime: Math.min(duration, currentTime + 10),
                      })
                    }
                    className="text-[10px] text-amber-400 hover:underline"
                  >
                    Set at Playhead
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400">Start Time (sec)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={duration}
                      value={selectedTextElement.startTime}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { startTime: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#2A2A3C] text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400">End Time (sec)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={duration}
                      value={selectedTextElement.endTime}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { endTime: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#2A2A3C] text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400">Fade In ({selectedTextElement.fadeIn}s)</label>
                    <input
                      type="range"
                      min="0"
                      max="3"
                      step="0.1"
                      value={selectedTextElement.fadeIn}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { fadeIn: Number(e.target.value) })}
                      className="w-full accent-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400">Fade Out ({selectedTextElement.fadeOut}s)</label>
                    <input
                      type="range"
                      min="0"
                      max="3"
                      step="0.1"
                      value={selectedTextElement.fadeOut}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { fadeOut: Number(e.target.value) })}
                      className="w-full accent-amber-500"
                    />
                  </div>
                </div>

                {/* Text Rotation Control */}
                <div className="pt-2 border-t border-[#222234]">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Rotation Angle</span>
                    <span className="font-mono text-amber-300">{selectedTextElement.rotation || 0}°</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      step="1"
                      value={selectedTextElement.rotation || 0}
                      onChange={(e) => updateTextElement(selectedTextElement.id, { rotation: Number(e.target.value) })}
                      className="w-full accent-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => updateTextElement(selectedTextElement.id, { rotation: 0 })}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#202030] text-slate-400 hover:text-white"
                      title="Reset rotation to 0°"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* INSPECTOR VIEW: Image Element Selected */}
          {inspectorTab === 'inspector' && selectedType === 'image' && selectedImageElement && (
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#20202E]">
                <div className="flex items-center gap-2 text-purple-300 font-semibold text-xs">
                  <ImageIcon className="w-4 h-4" />
                  Image Placeholder: {selectedImageElement.field}
                </div>
                <button
                  onClick={() => deleteElement(selectedImageElement.id, 'image')}
                  className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                  title="Delete image placeholder"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Jump to Time Banner */}
              <div className="flex items-center justify-between p-2 rounded-lg bg-purple-500/10 border border-purple-500/20 text-xs text-purple-300">
                <span>Active: {selectedImageElement.startTime}s - {selectedImageElement.endTime}s</span>
                <button
                  type="button"
                  onClick={() => seekTo(selectedImageElement.startTime)}
                  className="px-2 py-0.5 rounded bg-purple-500 text-white font-bold text-[10px] hover:bg-purple-400 transition-colors"
                >
                  Jump Playhead
                </button>
              </div>

              {/* User upload field mapping */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  User Upload Field Mapping
                </label>
                <select
                  value={selectedImageElement.field}
                  onChange={(e) => updateImageElement(selectedImageElement.id, { field: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#171724] border border-[#2A2A3E] text-xs text-purple-300 font-mono outline-none"
                >
                  <option value="photo_1">photo_1 (Photo 1 Slot)</option>
                  <option value="photo_2">photo_2 (Photo 2 Slot)</option>
                  <option value="photo_3">photo_3 (Photo 3 Slot)</option>
                  <option value="photo_4">photo_4 (Photo 4 Slot)</option>
                  <option value="photo_5">photo_5 (Photo 5 Slot)</option>
                  <option value="womanPhoto">womanPhoto (Bride Portrait)</option>
                  <option value="manPhoto">manPhoto (Groom Portrait)</option>
                </select>
              </div>

              {/* Admin Slot Label */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Admin Slot Label</label>
                <input
                  type="text"
                  value={selectedImageElement.label}
                  onChange={(e) => updateImageElement(selectedImageElement.id, { label: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#171724] border border-[#2A2A3E] text-xs text-white outline-none"
                />
              </div>

              {/* Actual Photo / Video for Layout Preview & Chroma Testing */}
              <div className="p-3 bg-[#181828] rounded-xl border border-purple-500/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-purple-400" />
                    <span>Actual Photo / Video for Layout Preview</span>
                  </label>
                  {(previewUserPhotos[selectedImageElement.field] || previewUserPhotos[selectedImageElement.id] || previewUserVideos[selectedImageElement.field] || previewUserVideos[selectedImageElement.id]) && (
                    <button
                      type="button"
                      onClick={() => {
                        const updatedP = { ...previewUserPhotos };
                        delete updatedP[selectedImageElement.field];
                        delete updatedP[selectedImageElement.id];
                        setPreviewUserPhotos(updatedP);
                        const updatedV = { ...previewUserVideos };
                        delete updatedV[selectedImageElement.field];
                        delete updatedV[selectedImageElement.id];
                        setPreviewUserVideos(updatedV);
                      }}
                      className="text-[10px] text-rose-400 hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {/* Current Thumbnail with Video & Chroma Badge */}
                  <div className="w-16 h-16 rounded-lg bg-black/60 border border-purple-500/40 overflow-hidden shrink-0 flex items-center justify-center relative">
                    {(previewUserVideos[selectedImageElement.field] || previewUserVideos[selectedImageElement.id]) ? (
                      <video
                        src={previewUserVideos[selectedImageElement.field] || previewUserVideos[selectedImageElement.id]}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={
                          (selectedImageElement.chromaKey || selectedImageElement.animationType === 'chroma_key') && processedChromaPhotos[selectedImageElement.id]
                            ? processedChromaPhotos[selectedImageElement.id]
                            : (previewUserPhotos[selectedImageElement.field] || previewUserPhotos[selectedImageElement.id] || '/samples/groom.jpg')
                        }
                        alt="Preview thumbnail"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute bottom-0 inset-x-0 flex items-center justify-center gap-0.5 bg-black/80 py-0.5">
                      {(previewUserVideos[selectedImageElement.field] || previewUserVideos[selectedImageElement.id]) && (
                        <span className="bg-blue-600 text-[7px] font-bold text-white uppercase px-1 rounded">
                          VID
                        </span>
                      )}
                      {(selectedImageElement.chromaKey || selectedImageElement.animationType === 'chroma_key') && (
                        <span className="bg-emerald-600 text-[7px] font-bold text-white uppercase px-1 rounded">
                          KEY
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Upload file buttons */}
                  <div className="flex-1 space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-semibold cursor-pointer transition-colors shadow text-center">
                        <Upload className="w-3 h-3" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = (ev) => {
                                if (ev.target?.result) {
                                  const url = ev.target.result as string;
                                  setPreviewUserPhotos((prev) => ({
                                    ...prev,
                                    [selectedImageElement.field]: url,
                                    [selectedImageElement.id]: url,
                                  }));
                                  setPreviewUserVideos((prev) => {
                                    const next = { ...prev };
                                    delete next[selectedImageElement.field];
                                    delete next[selectedImageElement.id];
                                    return next;
                                  });
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>

                      <label className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer transition-colors shadow text-center">
                        <Video className="w-3 h-3" />
                        <span>Upload Video</span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const url = URL.createObjectURL(file);
                              setPreviewUserVideos((prev) => ({
                                ...prev,
                                [selectedImageElement.field]: url,
                                [selectedImageElement.id]: url,
                              }));
                              updateImageElement(selectedImageElement.id, {
                                chromaKey: true,
                                chromaKeyColor: selectedImageElement.chromaKeyColor || '#00FF00',
                              });
                            }
                          }}
                        />
                      </label>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      Upload photo or video (&lt; 6s) with green screen to preview live chroma keying.
                    </p>
                  </div>
                </div>

                {/* Quick Sample Presets */}
                <div>
                  <span className="block text-[10px] text-slate-400 mb-1 font-semibold uppercase tracking-wider">
                    Quick Sample Presets:
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewUserPhotos((prev) => ({
                          ...prev,
                          [selectedImageElement.field]: '/samples/groom.jpg',
                          [selectedImageElement.id]: '/samples/groom.jpg',
                        }))
                      }
                      className="p-1 rounded bg-[#12121C] border border-[#2A2A3E] hover:border-purple-400 text-slate-200 text-center"
                    >
                      🤵 Groom
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewUserPhotos((prev) => ({
                          ...prev,
                          [selectedImageElement.field]: '/samples/bride.jpg',
                          [selectedImageElement.id]: '/samples/bride.jpg',
                        }))
                      }
                      className="p-1 rounded bg-[#12121C] border border-[#2A2A3E] hover:border-purple-400 text-slate-200 text-center"
                    >
                      👰 Bride
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewUserPhotos((prev) => ({
                          ...prev,
                          [selectedImageElement.field]: '/samples/couple.jpg',
                          [selectedImageElement.id]: '/samples/couple.jpg',
                        }))
                      }
                      className="p-1 rounded bg-[#12121C] border border-[#2A2A3E] hover:border-purple-400 text-slate-200 text-center"
                    >
                      💑 Couple
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewUserPhotos((prev) => ({
                          ...prev,
                          [selectedImageElement.field]: '/samples/chroma_sample.png',
                          [selectedImageElement.id]: '/samples/chroma_sample.png',
                        }));
                        updateImageElement(selectedImageElement.id, {
                          chromaKey: true,
                          chromaKeyColor: '#00FF00',
                          animationType: 'chroma_key',
                        });
                      }}
                      className="p-1 rounded bg-emerald-950/40 border border-emerald-500/40 hover:border-emerald-400 text-emerald-300 text-center font-bold"
                    >
                      🟩 Chroma
                    </button>
                  </div>
                </div>
              </div>

              {/* Position and Dimensions */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">X Position (px)</label>
                  <input
                    type="number"
                    value={selectedImageElement.x}
                    onChange={(e) => updateImageElement(selectedImageElement.id, { x: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#171724] border border-[#2A2A3E] text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Y Position (px)</label>
                  <input
                    type="number"
                    value={selectedImageElement.y}
                    onChange={(e) => updateImageElement(selectedImageElement.id, { y: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#171724] border border-[#2A2A3E] text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Width (px)</label>
                  <input
                    type="number"
                    value={selectedImageElement.width}
                    onChange={(e) => updateImageElement(selectedImageElement.id, { width: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#171724] border border-[#2A2A3E] text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Height (px)</label>
                  <input
                    type="number"
                    value={selectedImageElement.height}
                    onChange={(e) => updateImageElement(selectedImageElement.id, { height: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#171724] border border-[#2A2A3E] text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Image Fit Mode */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Image Fit Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['cover', 'contain'] as ImageFit[]).map((fit) => (
                    <button
                      key={fit}
                      type="button"
                      onClick={() => updateImageElement(selectedImageElement.id, { fit })}
                      className={`py-1.5 rounded-lg text-xs font-semibold uppercase ${
                        selectedImageElement.fit === fit
                          ? 'bg-purple-600 text-white shadow-md'
                          : 'bg-[#171724] text-slate-400 hover:text-white border border-[#28283C]'
                      }`}
                    >
                      {fit}
                    </button>
                  ))}
                </div>
              </div>

              {/* Photo Frame Shape */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Frame Shape</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { val: 'rectangle', label: 'Rect' },
                    { val: 'circle', label: 'Circle' },
                    { val: 'oval', label: 'Oval' },
                    { val: 'rounded', label: 'Rounded' },
                  ].map((s) => (
                    <button
                      key={s.val}
                      type="button"
                      onClick={() => updateImageElement(selectedImageElement.id, { shape: s.val as any })}
                      className={`py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                        (selectedImageElement.shape || 'rectangle') === s.val
                          ? 'bg-purple-600 text-white shadow-md'
                          : 'bg-[#171724] text-slate-400 hover:text-white border border-[#28283C]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reveal Animation FX */}
              <div className="p-3 bg-[#161622] rounded-xl border border-[#26263A] space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Reveal Animation FX</span>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Animation Type</label>
                  <select
                    value={selectedImageElement.animationType}
                    onChange={(e) =>
                      updateImageElement(selectedImageElement.id, {
                        animationType: e.target.value as any,
                        chromaKey: e.target.value === 'chroma_key' || selectedImageElement.chromaKey,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#2A2A3C] text-xs text-white"
                  >
                    <option value="ink_reveal">1. Ink Reveal (Organic Bleed)</option>
                    <option value="brush_stroke">2. Brush Stroke Reveal</option>
                    <option value="fade">3. Simple Fade In</option>
                    <option value="chroma_key">4. Chroma Key Pro (Green Screen)</option>
                    <option value="none">5. No Animation (Cut)</option>
                  </select>
                </div>

                {/* Chroma Key Controls */}
                <div className="pt-2 border-t border-[#222234] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-300 font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      Chroma Key (Green Screen)
                    </span>
                    <input
                      type="checkbox"
                      checked={!!selectedImageElement.chromaKey || selectedImageElement.animationType === 'chroma_key'}
                      onChange={(e) =>
                        updateImageElement(selectedImageElement.id, {
                          chromaKey: e.target.checked,
                          chromaKeyColor: selectedImageElement.chromaKeyColor || '#00FF00',
                          animationType: e.target.checked ? 'chroma_key' : 'fade',
                        })
                      }
                      className="accent-emerald-500 rounded cursor-pointer"
                    />
                  </div>

                  {(selectedImageElement.chromaKey || selectedImageElement.animationType === 'chroma_key') && (
                    <div className="space-y-2 p-2 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Key Color</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={selectedImageElement.chromaKeyColor || '#00FF00'}
                            onChange={(e) => updateImageElement(selectedImageElement.id, { chromaKeyColor: e.target.value })}
                            className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                          />
                          <span className="font-mono text-emerald-300">{selectedImageElement.chromaKeyColor || '#00FF00'}</span>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-slate-400 mb-1">
                          <span>Similarity Tolerance</span>
                          <span className="font-mono text-emerald-300">{selectedImageElement.chromaKeySimilarity || 0.25}</span>
                        </div>
                        <input
                          type="range"
                          min="0.05"
                          max="0.50"
                          step="0.01"
                          value={selectedImageElement.chromaKeySimilarity || 0.25}
                          onChange={(e) => updateImageElement(selectedImageElement.id, { chromaKeySimilarity: Number(e.target.value) })}
                          className="w-full accent-emerald-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Animation Duration</span>
                    <span className="font-mono text-purple-300">{selectedImageElement.animationDuration || 1.2}s</span>
                  </div>
                  <input
                    type="range"
                    min="0.3"
                    max="3.0"
                    step="0.1"
                    value={selectedImageElement.animationDuration || 1.2}
                    onChange={(e) =>
                      updateImageElement(selectedImageElement.id, { animationDuration: Number(e.target.value) })
                    }
                    className="w-full accent-purple-500"
                  />
                </div>
              </div>

              {/* Timing Controls */}
              <div className="p-3 bg-[#161622] rounded-xl border border-[#26263A] space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Independent Timing Controls</span>
                  </div>
                  <button
                    onClick={() =>
                      updateImageElement(selectedImageElement.id, {
                        startTime: currentTime,
                        endTime: Math.min(duration, currentTime + 8),
                      })
                    }
                    className="text-[10px] text-amber-400 hover:underline"
                  >
                    Set at Playhead
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400">Start Time (sec)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={duration}
                      value={selectedImageElement.startTime}
                      onChange={(e) =>
                        updateImageElement(selectedImageElement.id, { startTime: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#2A2A3C] text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400">End Time (sec)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={duration}
                      value={selectedImageElement.endTime}
                      onChange={(e) =>
                        updateImageElement(selectedImageElement.id, { endTime: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-[#101018] border border-[#2A2A3C] text-xs text-white font-mono"
                    />
                  </div>
                </div>

                {/* Image Rotation Control */}
                <div className="pt-2 border-t border-[#222234]">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Rotation Angle</span>
                    <span className="font-mono text-purple-300">{selectedImageElement.rotation || 0}°</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      step="1"
                      value={selectedImageElement.rotation || 0}
                      onChange={(e) => updateImageElement(selectedImageElement.id, { rotation: Number(e.target.value) })}
                      className="w-full accent-purple-500"
                    />
                    <button
                      type="button"
                      onClick={() => updateImageElement(selectedImageElement.id, { rotation: 0 })}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#202030] text-slate-400 hover:text-white"
                      title="Reset rotation to 0°"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MASTER VIDEO & AUDIO SETTINGS TAB */}
          {inspectorTab === 'video' && (
            <div className="p-4 space-y-5">
              {/* Hidden file inputs for direct uploads */}
              <input
                ref={videoFileInputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm"
                onChange={handleMasterVideoUpload}
                className="hidden"
              />
              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/mp3,audio/wav,audio/m4a,audio/aac,audio/mpeg"
                onChange={handleAudioUpload}
                className="hidden"
              />

              {/* Master Background Video Card */}
              <div className="space-y-3 p-3.5 bg-[#161622] rounded-2xl border border-[#26263A]">
                <div className="flex items-center justify-between pb-2 border-b border-[#20202E]">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold text-xs">
                    <Film className="w-4 h-4 text-amber-400" />
                    Master Background Video
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {duration}s Duration
                  </span>
                </div>

                {/* Direct Upload Button */}
                <button
                  type="button"
                  onClick={() => !isVideoUploading && videoFileInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500/20 to-amber-600/20 hover:from-amber-500/30 hover:to-amber-600/30 border border-amber-500/40 text-amber-300 font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow"
                >
                  {isVideoUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Uploading to Supabase ({videoUploadProgress}%)...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 text-amber-400" />
                      <span>Upload / Replace Background Video</span>
                    </>
                  )}
                </button>

                {/* Video URL Display */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Video Source URL / Path</label>
                  <input
                    type="text"
                    value={template.videoUrl || template.masterVideoPath}
                    onChange={(e) => setTemplate((prev) => ({ ...prev, videoUrl: e.target.value, masterVideoPath: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#12121C] border border-[#2A2A3E] text-[11px] text-white outline-none font-mono"
                  />
                </div>

                {/* Master Video Chroma Key (Green Screen Removal) */}
                <div className="p-3 bg-[#12121C] rounded-xl border border-[#232334] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${template.masterVideoChromaKey ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                      Chroma Key (Green Screen)
                    </span>
                    <input
                      type="checkbox"
                      checked={!!template.masterVideoChromaKey}
                      onChange={(e) => setTemplate((prev) => ({ ...prev, masterVideoChromaKey: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    Removes green screen colors directly from the master background video in real-time.
                  </p>

                  {template.masterVideoChromaKey && (
                    <div className="pt-2 border-t border-[#1E1E2C] space-y-2.5 animate-fadeIn">
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-slate-300 mb-1">
                          <span>Chroma Key Color</span>
                          <span className="font-mono text-emerald-400">{template.masterVideoChromaKeyColor || '#00FF00'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={template.masterVideoChromaKeyColor || '#00FF00'}
                            onChange={(e) => setTemplate((prev) => ({ ...prev, masterVideoChromaKeyColor: e.target.value }))}
                            className="w-7 h-7 rounded border border-white/20 bg-transparent cursor-pointer"
                          />
                          <input
                            type="text"
                            value={template.masterVideoChromaKeyColor || '#00FF00'}
                            onChange={(e) => setTemplate((prev) => ({ ...prev, masterVideoChromaKeyColor: e.target.value }))}
                            className="flex-1 px-2.5 py-1 rounded bg-[#0D0D14] border border-[#2A2A3C] text-[11px] text-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setTemplate((prev) => ({ ...prev, masterVideoChromaKeyColor: '#00FF00' }))}
                            className="px-2 py-1 rounded bg-[#181824] text-[10px] text-emerald-400 border border-emerald-500/30"
                          >
                            Green
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[10px] text-slate-300 mb-1">
                          <span>Sensitivity</span>
                          <span className="font-mono text-emerald-400">{template.masterVideoChromaKeySimilarity || 0.25}</span>
                        </div>
                        <input
                          type="range"
                          min="0.05"
                          max="0.55"
                          step="0.01"
                          value={template.masterVideoChromaKeySimilarity || 0.25}
                          onChange={(e) => setTemplate((prev) => ({ ...prev, masterVideoChromaKeySimilarity: Number(e.target.value) }))}
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[10px] text-slate-300 mb-1">
                          <span>Edge Blend</span>
                          <span className="font-mono text-emerald-400">{template.masterVideoChromaKeyBlend || 0.05}</span>
                        </div>
                        <input
                          type="range"
                          min="0.00"
                          max="0.20"
                          step="0.01"
                          value={template.masterVideoChromaKeyBlend || 0.05}
                          onChange={(e) => setTemplate((prev) => ({ ...prev, masterVideoChromaKeyBlend: Number(e.target.value) }))}
                          className="w-full accent-emerald-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Background Audio / Music Track Card */}
              <div className="space-y-3 p-3.5 bg-[#161622] rounded-2xl border border-[#26263A]">
                <div className="flex items-center justify-between pb-2 border-b border-[#20202E]">
                  <div className="flex items-center gap-2 text-purple-300 font-semibold text-xs">
                    <Music className="w-4 h-4 text-purple-400" />
                    Background Music / Audio Track
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Attach custom background music (BGM) to your template. Audio plays in perfect synchronization with timeline playback and video generation.
                </p>

                {(template.audioUrl || template.audioPath) ? (
                  <div className="p-3 bg-[#12121C] rounded-xl border border-purple-500/30 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        Audio Track Attached
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveAudio}
                        className="text-[10px] text-rose-400 hover:text-rose-300 flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                    <div className="text-[11px] font-mono text-slate-300 bg-black/40 px-2.5 py-1.5 rounded-lg truncate border border-white/5">
                      {template.audioUrl || template.audioPath}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (audioRef.current) {
                            if (audioRef.current.paused) {
                              audioRef.current.play().catch(() => {});
                              setIsAudioPlaying(true);
                            } else {
                              audioRef.current.pause();
                              setIsAudioPlaying(false);
                            }
                          }
                        }}
                        className="flex-1 py-1.5 px-3 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                      >
                        {isAudioPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isAudioPlaying ? 'Pause Audio' : 'Preview Audio'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => !isAudioUploading && audioFileInputRef.current?.click()}
                        className="py-1.5 px-3 rounded-lg bg-[#202030] hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all"
                      >
                        Replace File
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-[#12121C] rounded-xl border border-[#232334] space-y-2.5">
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      No custom audio track attached. The master video's native audio stream will be used.
                    </p>
                    <button
                      type="button"
                      onClick={() => !isAudioUploading && audioFileInputRef.current?.click()}
                      className="w-full py-2.5 px-3 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-300 text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow"
                    >
                      {isAudioUploading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-400" />
                          <span>Uploading Audio ({audioUploadProgress}%)...</span>
                        </>
                      ) : (
                        <>
                          <Music className="w-3.5 h-3.5 text-purple-400" />
                          <span>Upload Audio Track (.mp3, .wav)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LAYERS VIEW: Always accessible or shown when nothing is selected */}
          {((inspectorTab === 'layers' || !selectedElementId) && inspectorTab !== 'video') && (
            <div className="p-4 space-y-4">
              {/* Master Video Track Layer (Background Base Layer) */}
              <div className="space-y-2 pb-3 border-b border-[#20202E]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Film className="w-3.5 h-3.5 text-amber-400" />
                    <span>Master Video Track</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold flex items-center gap-1 ${
                      template.masterVideoChromaKey
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${template.masterVideoChromaKey ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                    {template.masterVideoChromaKey ? 'CHROMA ON' : 'BASE LAYER'}
                  </span>
                </div>

                <div
                  onClick={() => {
                    setInspectorTab('video');
                    setSelectedElementId(null);
                    setSelectedType('video');
                  }}
                  className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                    selectedType === 'video'
                      ? 'bg-amber-500/20 border-amber-500 shadow-md ring-1 ring-amber-400'
                      : 'bg-[#151522] border-[#252538] hover:border-amber-500/50 hover:bg-[#1a1a2b]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 text-xs font-bold flex items-center justify-center">
                        <Film className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-white truncate max-w-[150px]">
                          {template.title || 'Master Video'}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate max-w-[160px]">
                          {template.masterVideoChromaKey ? `Chroma: ${template.masterVideoChromaKeyColor || '#00FF00'}` : 'Base Video'} • {duration}s
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTemplate((p) => ({ ...p, masterVideoChromaKey: !p.masterVideoChromaKey }));
                          setInspectorTab('video');
                        }}
                        className={`px-2 py-1 rounded text-[9px] font-bold transition-all ${
                          template.masterVideoChromaKey
                            ? 'bg-emerald-500 text-black shadow-sm'
                            : 'bg-[#222234] text-slate-300 hover:text-white border border-[#333348]'
                        }`}
                      >
                        {template.masterVideoChromaKey ? 'Chroma Active' : 'Enable Chroma'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Text Layers Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Type className="w-3.5 h-3.5" />
                    <span>Text Layers ({(template.textElements || []).length})</span>
                  </div>
                  <button
                    onClick={addTextElement}
                    className="text-[10px] font-semibold text-amber-300 hover:text-white px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30"
                  >
                    + Add Text
                  </button>
                </div>

                <div className="space-y-1.5">
                  {(template.textElements || []).map((txtEl) => {
                    const isVisible = currentTime >= txtEl.startTime && currentTime <= txtEl.endTime;
                    const isSelected = selectedElementId === txtEl.id;

                    return (
                      <div
                        key={txtEl.id}
                        onClick={() => {
                          setSelectedElementId(txtEl.id);
                          setSelectedType('text');
                          setInspectorTab('inspector');
                          seekTo(txtEl.startTime);
                        }}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-500 shadow-md ring-1 ring-amber-400'
                            : 'bg-[#151522] border-[#252538] hover:border-amber-500/50 hover:bg-[#1a1a2b]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold flex items-center justify-center">
                              T
                            </span>
                            <div>
                              <p className="text-xs font-semibold text-white truncate max-w-[150px]">
                                {txtEl.label || txtEl.field}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate max-w-[160px]">
                                {txtEl.label && txtEl.label !== txtEl.field ? `[${txtEl.field}] ` : ''}&ldquo;{txtEl.defaultText}&rdquo;
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                isVisible
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {isVisible ? 'Active' : `${txtEl.startTime}s`}
                            </span>
                            <p className="text-[9px] font-mono text-slate-500 mt-0.5">
                              {txtEl.startTime}s - {txtEl.endTime}s
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Photo Placeholders Section */}
              <div className="space-y-2 pt-2 border-t border-[#20202E]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-300">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Photo Slots ({(template.imageElements || []).length})</span>
                  </div>
                  <button
                    onClick={addImageElement}
                    className="text-[10px] font-semibold text-purple-300 hover:text-white px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/30"
                  >
                    + Add Photo
                  </button>
                </div>

                <div className="space-y-1.5">
                  {(template.imageElements || []).map((imgEl) => {
                    const isVisible = currentTime >= imgEl.startTime && currentTime <= imgEl.endTime;
                    const isSelected = selectedElementId === imgEl.id;

                    return (
                      <div
                        key={imgEl.id}
                        onClick={() => {
                          setSelectedElementId(imgEl.id);
                          setSelectedType('image');
                          setInspectorTab('inspector');
                          seekTo(imgEl.startTime);
                        }}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-purple-500/20 border-purple-500 shadow-md ring-1 ring-purple-400'
                            : 'bg-[#151522] border-[#252538] hover:border-purple-500/50 hover:bg-[#1a1a2b]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded bg-purple-500/20 text-purple-300 text-[10px] font-bold flex items-center justify-center">
                              P
                            </span>
                            <div>
                              <p className="text-xs font-semibold text-white truncate max-w-[150px]">
                                {imgEl.field}
                              </p>
                              <p className="text-[10px] text-purple-300/80">
                                {imgEl.animationType} ({imgEl.animationDuration || 1.2}s)
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                isVisible
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {isVisible ? 'Active' : `${imgEl.startTime}s`}
                            </span>
                            <p className="text-[9px] font-mono text-slate-500 mt-0.5">
                              {imgEl.startTime}s - {imgEl.endTime}s
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Visual Multi-Track Timeline Editor */}
      <div className="h-64 bg-[#0E0E16] border-t border-[#232334] flex flex-col shrink-0">
        {/* Timeline Header & Track Filters */}
        <div className="h-9 bg-[#13131F] border-b border-[#20202E] px-4 flex items-center justify-between">
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-400">
            <span className="text-amber-400 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" />
              Timeline Multi-Tracks
            </span>

            {/* Track Filter Tabs */}
            <div className="flex items-center gap-1 bg-[#181826] p-0.5 rounded-lg border border-[#252538]">
              <button
                onClick={() => setTrackFilter('all')}
                className={`px-2.5 py-0.5 rounded text-[10px] font-semibold transition-all ${
                  trackFilter === 'all'
                    ? 'bg-amber-500 text-black shadow-sm font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({((template.textElements || []).length + (template.imageElements || []).length + 1)})
              </button>
              <button
                onClick={() => setTrackFilter('video')}
                className={`px-2.5 py-0.5 rounded text-[10px] font-semibold transition-all ${
                  trackFilter === 'video'
                    ? 'bg-amber-500 text-black shadow-sm font-bold'
                    : 'text-amber-300 hover:text-white'
                }`}
              >
                Master Video
              </button>
              <button
                onClick={() => setTrackFilter('text')}
                className={`px-2.5 py-0.5 rounded text-[10px] font-semibold transition-all ${
                  trackFilter === 'text'
                    ? 'bg-amber-500 text-black shadow-sm font-bold'
                    : 'text-amber-300 hover:text-white'
                }`}
              >
                Text Tracks ({(template.textElements || []).length})
              </button>
              <button
                onClick={() => setTrackFilter('image')}
                className={`px-2.5 py-0.5 rounded text-[10px] font-semibold transition-all ${
                  trackFilter === 'image'
                    ? 'bg-purple-500 text-white shadow-sm font-bold'
                    : 'text-purple-300 hover:text-white'
                }`}
              >
                Photo Tracks ({(template.imageElements || []).length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompactTimeline(!compactTimeline)}
              className={`text-[10px] font-semibold px-2.5 py-0.5 rounded border transition-all ${
                compactTimeline
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-[#181826] text-slate-400 border-[#28283C] hover:text-white'
              }`}
              title="Pack non-overlapping text and photo clips onto the same horizontal track row"
            >
              {compactTimeline ? 'Same-Line Compact: ON' : 'Stacked Rows'}
            </button>
            <button
              onClick={addTextElement}
              className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30"
            >
              + Text
            </button>
            <button
              onClick={addImageElement}
              className="text-[11px] font-semibold text-purple-300 hover:text-purple-200 px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/30"
            >
              + Photo
            </button>
          </div>
        </div>

        {/* Tracks Container with smooth scrollbar */}
        <div
          ref={timelineRef}
          onClick={handleTimelineClick}
          className="flex-1 relative overflow-x-auto overflow-y-auto px-4 py-2 cursor-pointer select-none space-y-1.5"
        >
          {/* Time Ruler Ticks */}
          <div className="relative h-5 border-b border-[#252538] flex items-center text-[9px] font-mono text-slate-500">
            {Array.from({ length: Math.ceil(duration / 5) + 1 }).map((_, i) => {
              const sec = i * 5;
              const leftPct = (sec / duration) * 100;
              return (
                <div
                  key={sec}
                  style={{ left: `${leftPct}%` }}
                  className="absolute transform -translate-x-1/2 flex flex-col items-center"
                >
                  <span className="h-1.5 w-[1px] bg-slate-600 mb-0.5" />
                  <span>{sec}s</span>
                </div>
              );
            })}
          </div>

          {/* Master Video Track */}
          {(trackFilter === 'all' || trackFilter === 'video') && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                setInspectorTab('video');
                setSelectedElementId(null);
                setSelectedType('video');
              }}
              className={`relative h-8 rounded-lg border flex items-center justify-between px-3 text-[11px] font-mono cursor-pointer transition-all shadow-sm ${
                inspectorTab === 'video'
                  ? 'bg-amber-500/15 border-amber-500 ring-2 ring-amber-500/40 text-amber-200'
                  : 'bg-[#161624] border-[#29293C] hover:border-amber-500/60 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-bold text-white truncate max-w-[200px] sm:max-w-xs">
                  Master Video Track: {template.title || 'Template Video'}
                </span>
                <span className="text-[10px] text-slate-400 font-normal shrink-0">
                  ({duration}s)
                </span>
                {template.masterVideoChromaKey ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-bold flex items-center gap-1 shrink-0 animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    CHROMA KEY ON ({template.masterVideoChromaKeyColor || '#00FF00'})
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[9px] shrink-0">
                    CHROMA OFF
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTemplate((p) => ({ ...p, masterVideoChromaKey: !p.masterVideoChromaKey }));
                    setInspectorTab('video');
                  }}
                  className={`px-2.5 py-1 rounded text-[10px] font-bold transition-all ${
                    template.masterVideoChromaKey
                      ? 'bg-emerald-500 text-black hover:bg-emerald-400 shadow-sm'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                  }`}
                >
                  {template.masterVideoChromaKey ? 'Chroma Active' : 'Enable Chroma Key'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectorTab('video');
                  }}
                  className="px-2 py-1 rounded bg-[#202032] text-amber-300 hover:text-white text-[10px] font-semibold border border-[#303046]"
                >
                  Chroma Settings
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectorTab('video');
                    videoFileInputRef.current?.click();
                  }}
                  className="text-[10px] text-slate-400 hover:text-white underline px-1"
                >
                  Change Video
                </button>
              </div>
            </div>
          )}

          {/* Background Audio Track */}
          {(template.audioUrl || template.audioPath) && (
            <div className="relative h-6 rounded bg-purple-950/20 border border-purple-500/30 flex items-center justify-between px-2 text-[10px] text-purple-300 font-mono">
              <div className="flex items-center min-w-0">
                <Music className="w-3 h-3 mr-2 text-purple-400 shrink-0" />
                <span className="truncate max-w-xs sm:max-w-md">Audio Track (BGM): {template.audioUrl || template.audioPath}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold">AUDIO SYNCED</span>
                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('video');
                    audioFileInputRef.current?.click();
                  }}
                  className="text-[9px] text-purple-300 hover:text-white underline"
                >
                  Change Audio
                </button>
              </div>
            </div>
          )}

          {/* Text Overlay Tracks (Same-Line Packed Lanes OR Stacked) */}
          {(trackFilter === 'all' || trackFilter === 'text') &&
            (compactTimeline
              ? packElementsIntoLanes(template.textElements || [])
              : (template.textElements || []).map((t) => [t])
            ).map((laneItems, laneIdx) => (
              <div
                key={`txt_lane_${laneIdx}`}
                className="relative h-8 rounded bg-[#12121C] border border-[#1E1E2C] flex items-center"
              >
                <span className="absolute left-1.5 z-0 text-[9px] font-mono text-amber-500/40 pointer-events-none select-none">
                  T{laneIdx + 1}
                </span>
                {laneItems.map((txtEl) => {
                  const leftPct = (txtEl.startTime / duration) * 100;
                  const widthPct = Math.max(2, ((txtEl.endTime - txtEl.startTime) / duration) * 100);
                  const isSelected = selectedElementId === txtEl.id;
                  const isDraggingThis = timelineDrag && timelineDrag.id === txtEl.id;

                  return (
                    <div
                      key={txtEl.id}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={`absolute top-0.5 bottom-0.5 rounded-lg flex items-center justify-between text-[11px] font-semibold transition-shadow ${
                        isSelected
                          ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/30 ring-2 ring-amber-200 z-20'
                          : 'bg-amber-950/75 hover:bg-amber-900/90 text-amber-200 border border-amber-500/40 z-10'
                      }`}
                    >
                      {/* Left Trim Handle */}
                      <div
                        onMouseDown={(e) => handleTimelineDragStart(e, txtEl.id, 'text', 'start', txtEl.startTime, txtEl.endTime)}
                        className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-amber-300/50 flex items-center justify-center rounded-l z-30 group/handle"
                        title="Drag left/right to trim start time"
                      >
                        <div className="w-0.5 h-3 bg-amber-200/80 group-hover/handle:bg-white rounded-full pointer-events-none" />
                      </div>

                      {/* Middle Draggable Track Body */}
                      <div
                        onMouseDown={(e) => handleTimelineDragStart(e, txtEl.id, 'text', 'move', txtEl.startTime, txtEl.endTime)}
                        className="flex-1 h-full flex items-center justify-between px-2.5 cursor-grab active:cursor-grabbing overflow-hidden select-none"
                      >
                        <div className="flex items-center gap-1 truncate pointer-events-none">
                          <Type className="w-3 h-3 shrink-0" />
                          <span className="truncate">{txtEl.label || txtEl.field || txtEl.defaultText}</span>
                        </div>
                        <span className="text-[9px] font-mono opacity-80 shrink-0 ml-1 pointer-events-none hidden sm:inline">
                          {txtEl.startTime}-{txtEl.endTime}s
                        </span>
                      </div>

                      {/* Right Trim Handle */}
                      <div
                        onMouseDown={(e) => handleTimelineDragStart(e, txtEl.id, 'text', 'end', txtEl.startTime, txtEl.endTime)}
                        className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-amber-300/50 flex items-center justify-center rounded-r z-30 group/handle"
                        title="Drag left/right to trim end time"
                      >
                        <div className="w-0.5 h-3 bg-amber-200/80 group-hover/handle:bg-white rounded-full pointer-events-none" />
                      </div>

                      {/* Live Timing Tooltip when dragging */}
                      {isDraggingThis && (
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-black/95 text-amber-300 text-[10px] font-mono px-2 py-0.5 rounded shadow-xl border border-amber-500/50 pointer-events-none whitespace-nowrap z-50">
                          {timelineDrag.mode === 'start'
                            ? `Start: ${txtEl.startTime.toFixed(1)}s`
                            : timelineDrag.mode === 'end'
                            ? `End: ${txtEl.endTime.toFixed(1)}s`
                            : `${txtEl.startTime.toFixed(1)}s - ${txtEl.endTime.toFixed(1)}s (${(txtEl.endTime - txtEl.startTime).toFixed(1)}s)`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

          {/* Image Overlay Tracks (Same-Line Packed Lanes OR Stacked) */}
          {(trackFilter === 'all' || trackFilter === 'image') &&
            (compactTimeline
              ? packElementsIntoLanes(template.imageElements || [])
              : (template.imageElements || []).map((img) => [img])
            ).map((laneItems, laneIdx) => (
              <div
                key={`img_lane_${laneIdx}`}
                className="relative h-8 rounded bg-[#12121C] border border-[#1E1E2C] flex items-center"
              >
                <span className="absolute left-1.5 z-0 text-[9px] font-mono text-purple-400/40 pointer-events-none select-none">
                  P{laneIdx + 1}
                </span>
                {laneItems.map((imgEl) => {
                  const leftPct = (imgEl.startTime / duration) * 100;
                  const widthPct = Math.max(2, ((imgEl.endTime - imgEl.startTime) / duration) * 100);
                  const isSelected = selectedElementId === imgEl.id;
                  const isDraggingThis = timelineDrag && timelineDrag.id === imgEl.id;

                  return (
                    <div
                      key={imgEl.id}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={`absolute top-0.5 bottom-0.5 rounded-lg flex items-center justify-between text-[11px] font-semibold transition-shadow ${
                        isSelected
                          ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/30 ring-2 ring-purple-300 z-20'
                          : 'bg-purple-900/60 hover:bg-purple-800/80 text-purple-200 border border-purple-500/40 z-10'
                      }`}
                    >
                      {/* Left Trim Handle */}
                      <div
                        onMouseDown={(e) => handleTimelineDragStart(e, imgEl.id, 'image', 'start', imgEl.startTime, imgEl.endTime)}
                        className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-purple-400/50 flex items-center justify-center rounded-l z-30 group/handle"
                        title="Drag left/right to trim start time"
                      >
                        <div className="w-0.5 h-3 bg-purple-200/80 group-hover/handle:bg-white rounded-full pointer-events-none" />
                      </div>

                      {/* Middle Draggable Track Body */}
                      <div
                        onMouseDown={(e) => handleTimelineDragStart(e, imgEl.id, 'image', 'move', imgEl.startTime, imgEl.endTime)}
                        className="flex-1 h-full flex items-center justify-between px-2.5 cursor-grab active:cursor-grabbing overflow-hidden select-none"
                      >
                        <div className="flex items-center gap-1 truncate pointer-events-none">
                          <ImageIcon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{imgEl.label || imgEl.field}</span>
                        </div>
                        <span className="text-[9px] font-mono opacity-80 shrink-0 ml-1 pointer-events-none hidden sm:inline">
                          {imgEl.startTime}-{imgEl.endTime}s
                        </span>
                      </div>

                      {/* Right Trim Handle */}
                      <div
                        onMouseDown={(e) => handleTimelineDragStart(e, imgEl.id, 'image', 'end', imgEl.startTime, imgEl.endTime)}
                        className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-purple-400/50 flex items-center justify-center rounded-r z-30 group/handle"
                        title="Drag left/right to trim end time"
                      >
                        <div className="w-0.5 h-3 bg-purple-200/80 group-hover/handle:bg-white rounded-full pointer-events-none" />
                      </div>

                      {/* Live Timing Tooltip when dragging */}
                      {isDraggingThis && (
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-black/95 text-purple-300 text-[10px] font-mono px-2 py-0.5 rounded shadow-xl border border-purple-500/50 pointer-events-none whitespace-nowrap z-50">
                          {timelineDrag.mode === 'start'
                            ? `Start: ${imgEl.startTime.toFixed(1)}s`
                            : timelineDrag.mode === 'end'
                            ? `End: ${imgEl.endTime.toFixed(1)}s`
                            : `${imgEl.startTime.toFixed(1)}s - ${imgEl.endTime.toFixed(1)}s (${(imgEl.endTime - imgEl.startTime).toFixed(1)}s)`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

          {/* Red Playhead Scrub Line */}
          <div
            style={{ left: `${(currentTime / duration) * 100}%` }}
            className="absolute top-0 bottom-0 w-0.5 bg-rose-500 pointer-events-none z-30 shadow-md"
          >
            <div className="w-3 h-3 bg-rose-500 rounded-full transform -translate-x-1.5 -translate-y-1 shadow-md shadow-rose-500/50" />
          </div>
        </div>
      </div>

      {/* Rename & Relocate Modal Inside Editor */}
      {showMetaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-[#13131D] rounded-2xl border border-[#2B2B3E] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#242436] flex items-center justify-between bg-[#161622]">
              <div className="flex items-center gap-2.5">
                <FolderInput className="w-4 h-4 text-amber-400" />
                <h3 className="font-playfair text-base font-bold text-white">Rename & Relocate Template</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMetaModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Template Name / Title *</label>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#1A1A26] border border-[#2C2C40] focus:border-amber-500 text-xs text-white outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Relocate to Category *</label>
                  <select
                    value={metaCategory}
                    onChange={(e) => setMetaCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#1A1A26] border border-[#2C2C40] focus:border-amber-500 text-xs text-white outline-none"
                  >
                    {(categories && categories.length > 0
                      ? categories.filter((c) => c !== 'All')
                      : ['Wedding', 'English Invitation', 'Half Saree', 'Reception', 'Engagement', 'First Birthday', 'Birthday', 'Anniversary', 'Festivals', 'House Warming']
                    ).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Religion / Style</label>
                  <select
                    value={metaReligion}
                    onChange={(e) => setMetaReligion(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#1A1A26] border border-[#2C2C40] focus:border-amber-500 text-xs text-white outline-none"
                  >
                    <option value="Hindu">Hindu</option>
                    <option value="Muslim">Muslim</option>
                    <option value="Christian">Christian</option>
                    <option value="Secular">Secular</option>
                    <option value="Modern">Modern</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Badge Text</label>
                <input
                  type="text"
                  value={metaBadgeText}
                  onChange={(e) => setMetaBadgeText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#1A1A26] border border-[#2C2C40] text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-[#1A1A26] border border-[#2C2C40] text-xs text-white outline-none resize-none"
                />
              </div>
              <p className="text-[11px] text-amber-300/80">
                All existing text layers, timings, animations, and photo slots will stay intact when relocated. Click &ldquo;Publish Template&rdquo; after applying to save to cloud.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#242436]">
                <button
                  type="button"
                  onClick={() => setShowMetaModal(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!metaTitle.trim()) return;
                    setTemplate((prev) => ({
                      ...prev,
                      title: metaTitle.trim(),
                      category: metaCategory,
                      religion: metaReligion,
                      badgeText: metaBadgeText,
                      description: metaDescription,
                    }));
                    setShowMetaModal(false);
                    setSaveToast(`Updated to ${metaCategory} ("${metaTitle.trim()}") — click Publish Template to save.`);
                    setTimeout(() => setSaveToast(null), 4000);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs"
                >
                  Apply Rename / Move
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Video Render Preview Modal */}
      {showRenderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-3xl bg-[#12121D] rounded-2xl border border-[#2B2B3E] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-[#232334] flex items-center justify-between bg-[#151522]">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-purple-400" />
                <h3 className="font-playfair text-base font-bold text-white">Full Video Composition Preview</h3>
              </div>
              <button
                onClick={() => setShowRenderModal(false)}
                className="text-slate-400 hover:text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <div className="p-6 flex flex-col items-center justify-center">
              {isRenderingPreview ? (
                <div className="w-full max-w-md text-center py-10 space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-full bg-purple-500/15 border border-purple-500/30 flex items-center justify-center animate-spin">
                    <Sparkles className="w-7 h-7 text-purple-400" />
                  </div>
                  <h4 className="text-sm font-bold text-white">Rendering 1080p Video via FFmpeg Engine</h4>
                  <p className="text-xs text-slate-400">{renderStep}</p>

                  <div className="w-full h-3 rounded-full bg-[#1A1A28] overflow-hidden border border-[#2A2A3E]">
                    <div
                      style={{ width: `${Math.round(renderProgress * 100)}%` }}
                      className="h-full bg-gradient-to-r from-purple-500 via-indigo-500 to-amber-500 transition-all duration-300"
                    />
                  </div>
                  <p className="text-xs font-mono text-purple-300 font-bold">{Math.round(renderProgress * 100)}%</p>
                </div>
              ) : renderedVideoUrl ? (
                <div className="w-full flex flex-col items-center space-y-4">
                  <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-[#28283C] bg-black">
                    <video
                      src={renderedVideoUrl}
                      controls
                      autoPlay
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <a
                      href={renderedVideoUrl}
                      download="invitation_preview.mp4"
                      className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs shadow-lg transition-all"
                    >
                      Download Rendered MP4
                    </a>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
