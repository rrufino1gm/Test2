import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Phase, TaskStatus, Photo, LogEntry } from '../types';

interface RetrospectiveProps {
  projectName: string;
  phases: Phase[];
  logs?: LogEntry[];
  isPublic?: boolean;
  onPreviewPublic?: () => void;
}

interface EnrichedPhoto extends Photo {
  phaseId: number;
  phaseName: string;
  taskName: string;
  deliveryDate: string;
}

const PHASE_NARRATIVES: Record<number, { headline: string; summary: string; focus: string }> = {
  1: {
    headline: 'Mobilização e preparo do terreno',
    summary:
      'Abertura oficial do canteiro com limpeza completa da área e instalação da estrutura de apoio, estabelecendo organização logística, segurança operacional e base para o avanço contínuo do cronograma.',
    focus: 'Planejamento de canteiro e partida técnica',
  },
  2: {
    headline: 'Fundação, alvenaria e cobertura',
    summary:
      'Execução do núcleo estrutural da edificação: fundação dimensionada, levantamento das paredes, concretagem da laje e fechamento do telhado, consolidando o volume arquitetônico e a proteção contra intempéries.',
    focus: 'Estabilidade estrutural e envoltória',
  },
  3: {
    headline: 'Infraestrutura técnica e rebocos',
    summary:
      'Fase dedicada aos sistemas essenciais que sustentam o conforto diário — reboco das alvenarias, redes elétrica e hidráulica e preparação técnica completa para climatização.',
    focus: 'Sistemas prediais e vedação interna',
  },
  4: {
    headline: 'Superfícies internas e revestimentos',
    summary:
      'Transição da etapa bruta para a identidade estética dos ambientes. Execução de gesso, forros, assentamento de pisos e acabamentos de precisão com foco em alinhamento e durabilidade.',
    focus: 'Conforto visual e qualidade de acabamento',
  },
  5: {
    headline: 'Esquadrias, louças e elétrica final',
    summary:
      'Integração funcional da residência com instalação de portas, janelas, pias, metais e pontos elétricos finais, deixando cada cômodo pronto para uso pleno e seguro.',
    focus: 'Funcionalidade e detalhes arquitetônicos',
  },
  6: {
    headline: 'Pintura, revisão e entrega',
    summary:
      'Etapa conclusiva de valorização visual e vistoria. Pintura interna e externa, ajustes finos e limpeza final pós-obra para apresentação e entrega impecável do projeto.',
    focus: 'Acabamento final e entrega das chaves',
  },
};

const parseBrDate = (dateStr: string): Date | null => {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return null;
  const [day, month, year] = parts.map(Number);
  if (!day || !month || !year) return null;
  const d = new Date(year, month - 1, day);
  return Number.isNaN(d.getTime()) ? null : d;
};

const formatPhaseShortTitle = (name: string) => name.replace(/^\d+\.\s*/, '');

const formatPhaseCode = (id: number) => `Fase ${String(id).padStart(2, '0')}`;

const getPhaseStats = (phase: Phase) => {
  const total = phase.tasks.length;
  const completed = phase.tasks.filter((t) => t.status === TaskStatus.Completed).length;
  const inProgress = phase.tasks.filter((t) => t.status === TaskStatus.InProgress).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const photosCount = phase.tasks.reduce((acc, t) => acc + t.images.length, 0);
  const stateLabel =
    total > 0 && completed === total
      ? 'Concluída'
      : completed > 0 || inProgress > 0
      ? 'Em execução'
      : 'Planejada';
  return { total, completed, inProgress, percent, photosCount, stateLabel };
};

const CheckCircleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const ClockIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15 15" />
  </svg>
);

const PlayIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
    <polygon points="6 4 20 12 6 20 6 4" />
  </svg>
);

const PauseIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
    <rect x="6" y="4" width="4" height="16" rx="1" />
    <rect x="14" y="4" width="4" height="16" rx="1" />
  </svg>
);

const PrinterIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </svg>
);

const ChevronLeftIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="15 18 9 12 15 6" />
  </svg>
);

const ChevronRightIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

const CloseIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const ShareIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
  </svg>
);

const CopyIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const EyeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const isSafeImageUrl = (rawUrl: string): boolean => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/get-photo?')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const BlueprintGraphic: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <defs>
      <pattern id="ret-grid" width="28" height="28" patternUnits="userSpaceOnUse">
        <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
      </pattern>
    </defs>
    <rect width="420" height="260" fill="url(#ret-grid)" />
    <g stroke="rgba(226,232,240,0.6)" strokeWidth="1.5">
      <line x1="40" y1="210" x2="380" y2="210" />
      <rect x="78" y="138" width="128" height="72" fill="rgba(30,64,175,0.18)" />
      <rect x="206" y="102" width="136" height="108" fill="rgba(59,130,246,0.14)" />
      <line x1="64" y1="138" x2="216" y2="138" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" />
      <line x1="194" y1="102" x2="356" y2="102" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" />
      <rect x="102" y="160" width="40" height="28" stroke="rgba(191,219,254,0.8)" />
      <rect x="158" y="160" width="28" height="50" stroke="rgba(191,219,254,0.8)" />
      <rect x="230" y="124" width="88" height="34" stroke="rgba(191,219,254,0.8)" />
      <line x1="252" y1="124" x2="252" y2="158" stroke="rgba(191,219,254,0.5)" />
      <line x1="296" y1="124" x2="296" y2="158" stroke="rgba(191,219,254,0.5)" />
      <line x1="206" y1="210" x2="206" y2="102" strokeDasharray="4 4" stroke="rgba(148,163,184,0.4)" />
    </g>
    <g stroke="rgba(96,165,250,0.55)" strokeWidth="1" strokeDasharray="3 3">
      <line x1="78" y1="68" x2="342" y2="68" />
      <line x1="78" y1="62" x2="78" y2="130" />
      <line x1="342" y1="62" x2="342" y2="96" />
    </g>
    <text x="210" y="58" textAnchor="middle" fill="rgba(191,219,254,0.85)" fontSize="11" fontFamily="DM Sans, sans-serif" letterSpacing="0.08em">
      FASES 01 — 06
    </text>
  </svg>
);

const ResilientImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
  onClick?: () => void;
}> = ({ src, alt, className, fallbackTitle, onClick }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const safe = isSafeImageUrl(src);

  if (hasError || !safe) {
    return (
      <div
        onClick={onClick}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 p-4 text-center ${className ?? ''}`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-7 h-7 mb-2 text-slate-400">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="9" cy="9" r="2" />
          <path d="m21 15-5-5L5 21" />
        </svg>
        <span className="text-xs font-medium text-slate-600 line-clamp-2">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      onClick={onClick}
      className={className}
    />
  );
};

const Retrospective: React.FC<RetrospectiveProps> = ({
  projectName,
  phases,
  logs = [],
  isPublic = false,
  onPreviewPublic,
}) => {
  const [selectedPhaseId, setSelectedPhaseId] = useState<number | 'all'>('all');
  const [isPresenting, setIsPresenting] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [slidePhotoIdx, setSlidePhotoIdx] = useState(0);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?view=retrospectiva';
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.pathname = '/';
    url.searchParams.set('view', 'retrospectiva');
    return url.toString();
  }, []);

  const handleCopyShareLink = useCallback(async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }, [shareUrl]);

  const summary = useMemo(() => {
    const allTasks = phases.flatMap((p) => p.tasks);
    const totalTasks = allTasks.length;
    const completedTasks = allTasks.filter((t) => t.status === TaskStatus.Completed).length;
    const overallProgress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const completedPhases = phases.filter(
      (p) => p.tasks.length > 0 && p.tasks.every((t) => t.status === TaskStatus.Completed)
    ).length;

    const allPhotos: EnrichedPhoto[] = phases.flatMap((phase) =>
      phase.tasks.flatMap((task) =>
        task.images.map((photo) => ({
          ...photo,
          phaseId: phase.id,
          phaseName: phase.name,
          taskName: task.name,
          deliveryDate: phase.deliveryDate,
        }))
      )
    );

    const parsedDates = phases
      .map((p) => parseBrDate(p.deliveryDate))
      .filter((d): d is Date => d !== null)
      .sort((a, b) => a.getTime() - b.getTime());

    const startDateLabel = phases[0]?.deliveryDate || '—';
    const endDateLabel = phases[phases.length - 1]?.deliveryDate || '—';
    let durationMonths = 0;
    if (parsedDates.length >= 2) {
      const diffMs = parsedDates[parsedDates.length - 1].getTime() - parsedDates[0].getTime();
      durationMonths = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24 * 30.44)));
    }

    const latestUpdate = allTasks
      .map((t) => t.lastUpdated)
      .filter((v): v is string => Boolean(v))
      .at(-1) || (!isPublic ? logs[0]?.timestamp : null) || null;

    return {
      totalTasks,
      completedTasks,
      overallProgress,
      completedPhases,
      allPhotos,
      startDateLabel,
      endDateLabel,
      durationMonths,
      latestUpdate,
      heroPhoto: allPhotos[allPhotos.length - 1] || null,
    };
  }, [phases, logs, isPublic]);

  const totalSlides = phases.length + 2; // Cover + Phases + Summary

  const visiblePhases = useMemo(
    () => (selectedPhaseId === 'all' ? phases : phases.filter((p) => p.id === selectedPhaseId)),
    [phases, selectedPhaseId]
  );

  const openPresentation = useCallback((slideIndex = 0) => {
    setCurrentSlide(slideIndex);
    setSlidePhotoIdx(0);
    setIsAutoPlaying(false);
    setIsPresenting(true);
  }, []);

  const closePresentation = useCallback(() => {
    setIsPresenting(false);
    setIsAutoPlaying(false);
  }, []);

  const goToSlide = useCallback(
    (index: number) => {
      const bounded = ((index % totalSlides) + totalSlides) % totalSlides;
      setCurrentSlide(bounded);
      setSlidePhotoIdx(0);
    },
    [totalSlides]
  );

  useEffect(() => {
    if (!isPresenting || !isAutoPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % totalSlides);
      setSlidePhotoIdx(0);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPresenting, isAutoPlaying, totalSlides]);

  useEffect(() => {
    if (!isPresenting && lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (lightboxIndex !== null) {
        if (e.key === 'Escape') setLightboxIndex(null);
        if (e.key === 'ArrowRight' && summary.allPhotos.length > 0) {
          setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % summary.allPhotos.length));
        }
        if (e.key === 'ArrowLeft' && summary.allPhotos.length > 0) {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev - 1 + summary.allPhotos.length) % summary.allPhotos.length
          );
        }
        return;
      }
      if (e.key === 'Escape') closePresentation();
      if (e.key === 'ArrowRight') goToSlide(currentSlide + 1);
      if (e.key === 'ArrowLeft') goToSlide(currentSlide - 1);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isPresenting, lightboxIndex, currentSlide, goToSlide, closePresentation, summary.allPhotos.length]);

  useEffect(() => {
    if (!isPresenting) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isPresenting]);

  const openPhotoInLightbox = (photoId: string) => {
    const idx = summary.allPhotos.findIndex((p) => p.id === photoId);
    if (idx !== -1) setLightboxIndex(idx);
  };

  const activeSlidePhase =
    currentSlide >= 1 && currentSlide <= phases.length ? phases[currentSlide - 1] : null;
  const activeSlidePhotos = activeSlidePhase
    ? summary.allPhotos.filter((p) => p.phaseId === activeSlidePhase.id)
    : [];

  return (
    <div className="space-y-8 font-body">
      {/* Executive Cover / Hero */}
      <section className="bg-slate-900 text-white rounded-2xl overflow-hidden print-break-inside-avoid">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-300">
                Retrospectiva e Planejamento · Fases 01 a {String(phases.length).padStart(2, '0')}
                {summary.durationMonths > 0 ? ` · Horizonte de ${summary.durationMonths} meses` : ''}
              </p>
              <h2
                className="font-display font-bold tracking-tight text-white mt-4 leading-tight"
                style={{ fontSize: 'clamp(1.875rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
              >
                {projectName}
              </h2>
              <p className="text-slate-300 mt-4 text-base leading-relaxed max-w-xl">
                Dossiê executivo compilado diretamente a partir dos reportes de campo do menu Andamento da Obra, reunindo cronograma planejado, entregas por etapa e registros fotográficos para apresentação institucional.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3 no-print">
              <button
                onClick={() => openPresentation(0)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
              >
                <PlayIcon className="w-3.5 h-3.5" />
                Iniciar Apresentação
              </button>
              {!isPublic && (
                <button
                  onClick={() => {
                    setCopiedLink(false);
                    setIsShareOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium border border-slate-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
                >
                  <ShareIcon className="w-4 h-4" />
                  Compartilhar Link
                </button>
              )}
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium border border-slate-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
              >
                <PrinterIcon className="w-4 h-4" />
                Imprimir / PDF
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative bg-slate-950 min-h-[240px] flex items-center justify-center overflow-hidden">
            {summary.heroPhoto ? (
              <>
                <ResilientImage
                  src={summary.heroPhoto.url}
                  alt={`Registro recente de ${summary.heroPhoto.taskName}`}
                  fallbackTitle={summary.heroPhoto.phaseName}
                  className="w-full h-full object-cover lg:absolute lg:inset-0 cursor-pointer"
                  onClick={() => openPhotoInLightbox(summary.heroPhoto!.id)}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6 pointer-events-none">
                  <p className="text-xs text-slate-200">
                    Registro em destaque · {summary.heroPhoto.phaseName}
                  </p>
                  <p className="text-sm font-semibold text-white mt-0.5 truncate">
                    {summary.heroPhoto.comment || summary.heroPhoto.taskName}
                  </p>
                </div>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6">
                <BlueprintGraphic className="w-full max-w-md h-auto" />
                <p className="text-xs text-slate-400 mt-3 text-center">
                  Cronograma estruturado de {summary.startDateLabel} a {summary.endDateLabel}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Full-width 4-column summary strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-slate-800 bg-slate-900/95 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          <div className="p-6">
            <p className="text-xs text-slate-400">Evolução Geral</p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {summary.overallProgress}%
            </p>
            <p className="text-xs text-slate-400 mt-1 tabular-nums">
              {summary.completedTasks} de {summary.totalTasks} etapas concluídas
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs text-slate-400">Fases Concluídas</p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {summary.completedPhases}/{phases.length}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Planejamento completo da Fase 1 à 6
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs text-slate-400">Horizonte Previsto</p>
            <p className="font-display text-xl sm:text-2xl font-bold text-white mt-1.5 tabular-nums">
              {summary.durationMonths > 0 ? `${summary.durationMonths} meses` : `${phases.length} fases`}
            </p>
            <p className="text-xs text-slate-400 mt-1.5 tabular-nums">
              {summary.startDateLabel} até {summary.endDateLabel}
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs text-slate-400">Acervo Fotográfico</p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {summary.allPhotos.length}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {summary.allPhotos.length === 1 ? 'foto registrada em campo' : 'fotos registradas em campo'}
            </p>
          </div>
        </div>
      </section>

      {/* Visual Roadmap Timeline (Phases 1 to 6) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 print-break-inside-avoid">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-blue-700">Linha do Tempo do Planejamento</p>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
              Jornada executiva da Fase 1 à Fase 6
            </h3>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {summary.latestUpdate ? `Último reporte em ${summary.latestUpdate}` : 'Sincronizado com Andamento da Obra'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {phases.map((phase) => {
            const stats = getPhaseStats(phase);
            const isSelected = selectedPhaseId === phase.id;
            return (
              <button
                key={phase.id}
                onClick={() => setSelectedPhaseId(isSelected ? 'all' : phase.id)}
                className={`text-left p-4 rounded-xl border transition-all duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                  <span className="font-semibold text-slate-700">{formatPhaseCode(phase.id)}</span>
                  <span>{stats.percent}%</span>
                </div>
                <p className="font-display text-sm font-semibold text-slate-900 mt-2 leading-snug line-clamp-2 min-h-[2.5rem]">
                  {formatPhaseShortTitle(phase.name)}
                </p>
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-3">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      stats.percent === 100
                        ? 'bg-emerald-600'
                        : stats.percent > 0
                        ? 'bg-blue-600'
                        : 'bg-slate-300'
                    }`}
                    style={{ width: `${stats.percent}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-2.5 tabular-nums">
                  {phase.deliveryDate}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{stats.stateLabel}</p>
              </button>
            );
          })}
        </div>

        {/* Interactive Phase Filter Bar */}
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            <button
              onClick={() => setSelectedPhaseId('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedPhaseId === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todas as fases
            </button>
            {phases.map((phase) => (
              <button
                key={phase.id}
                onClick={() => setSelectedPhaseId(phase.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedPhaseId === phase.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fase {phase.id}
              </button>
            ))}
          </div>
          {selectedPhaseId !== 'all' && (
            <button
              onClick={() => {
                const idx = phases.findIndex((p) => p.id === selectedPhaseId);
                openPresentation(idx >= 0 ? idx + 1 : 0);
              }}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Apresentar esta fase em tela cheia
            </button>
          )}
        </div>
      </section>

      {/* Phase-by-Phase Narrative Chapters */}
      <section className="space-y-6">
        {visiblePhases.map((phase) => {
          const stats = getPhaseStats(phase);
          const narrative = PHASE_NARRATIVES[phase.id] || {
            headline: formatPhaseShortTitle(phase.name),
            summary: 'Etapa estruturada do planejamento da obra com monitoramento contínuo das atividades previstas.',
            focus: 'Acompanhamento de execução',
          };
          const phasePhotos = summary.allPhotos.filter((p) => p.phaseId === phase.id);

          return (
            <article
              key={phase.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden print-break-inside-avoid"
            >
              <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Narrative & Task Breakdown */}
                <div className="lg:col-span-7 space-y-5">
                  <div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatPhaseCode(phase.id)}
                      <span aria-hidden="true" className="mx-2">·</span>
                      Entrega prevista: {phase.deliveryDate}
                      <span aria-hidden="true" className="mx-2">·</span>
                      {stats.stateLabel}
                    </p>
                    <h4 className="font-display text-2xl font-bold text-slate-900 mt-1.5">
                      {formatPhaseShortTitle(phase.name)}
                    </h4>
                    <p className="text-sm font-medium text-blue-700 mt-1">{narrative.headline}</p>
                  </div>

                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                    {narrative.summary}
                  </p>

                  {/* Phase Progress Bar */}
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                      <span className="font-medium text-slate-700">
                        {stats.completed} de {stats.total} etapas concluídas
                      </span>
                      <span className="font-semibold text-slate-900">{stats.percent}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          stats.percent === 100
                            ? 'bg-emerald-600'
                            : stats.percent > 0
                            ? 'bg-blue-600'
                            : 'bg-slate-300'
                        }`}
                        style={{ width: `${stats.percent}%` }}
                      />
                    </div>
                  </div>

                  {/* Checklist Table */}
                  <div className="border-t border-slate-100 divide-y divide-slate-100">
                    {phase.tasks.map((task) => {
                      const isDone = task.status === TaskStatus.Completed;
                      const isRunning = task.status === TaskStatus.InProgress;
                      return (
                        <div key={task.id} className="py-3 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            {isDone ? (
                              <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <ClockIcon className={`w-4 h-4 shrink-0 ${isRunning ? 'text-amber-600' : 'text-slate-300'}`} />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-800 truncate">{task.name}</p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {task.status}
                                {task.lastUpdated ? ` · ${task.lastUpdated}` : ''}
                                {task.images.length > 0 ? ` · ${task.images.length} ${task.images.length === 1 ? 'foto' : 'fotos'}` : ''}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Phase Visual / Photographic Evidence */}
                <div className="lg:col-span-5 space-y-3">
                  {phasePhotos.length > 0 ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        {phasePhotos.slice(0, 4).map((photo, idx) => (
                          <button
                            key={photo.id}
                            onClick={() => openPhotoInLightbox(photo.id)}
                            className={`group relative rounded-xl overflow-hidden bg-slate-100 border border-slate-200 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                              phasePhotos.length === 1 || (idx === 0 && phasePhotos.length === 3)
                                ? 'col-span-2 aspect-[16/10]'
                                : 'aspect-[4/3]'
                            }`}
                          >
                            <ResilientImage
                              src={photo.url}
                              alt={photo.comment || `Foto de ${photo.taskName}`}
                              fallbackTitle={photo.taskName}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-3">
                              <p className="text-xs text-white font-medium truncate">
                                {photo.comment || photo.taskName}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                      {phasePhotos.length > 4 && (
                        <button
                          onClick={() => openPhotoInLightbox(phasePhotos[0].id)}
                          className="text-xs font-medium text-blue-700 hover:text-blue-800 no-print"
                        >
                          Ver todas as {phasePhotos.length} fotos desta fase
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 flex flex-col justify-between min-h-[240px]">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Foco desta etapa</p>
                        <p className="font-display text-lg font-semibold text-slate-800 mt-1.5">
                          {narrative.focus}
                        </p>
                        <p className="text-xs text-slate-500 mt-3 leading-relaxed">
                          Assim que fotos forem anexadas às etapas desta fase no menu Andamento da Obra, elas aparecerão automaticamente nesta vitrine de apresentação.
                        </p>
                      </div>
                      <div className="mt-6 pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                        <span>{stats.total} entregas previstas</span>
                        <span>Prazo: {phase.deliveryDate}</span>
                      </div>
                    </div>
                  )}

                  <div className="pt-1 flex justify-end no-print">
                    <button
                      onClick={() => {
                        const idx = phases.findIndex((p) => p.id === phase.id);
                        openPresentation(idx >= 0 ? idx + 1 : 0);
                      }}
                      className="text-xs font-semibold text-slate-600 hover:text-blue-700 transition-colors whitespace-nowrap"
                    >
                      Abrir slide da Fase {phase.id} →
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Consolidated Photographic Gallery */}
      {selectedPhaseId === 'all' && summary.allPhotos.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 print-break-before">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <p className="text-xs font-medium text-blue-700">Acervo Visual da Obra</p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                Galeria de registros fotográficos
              </h3>
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              {summary.allPhotos.length} {summary.allPhotos.length === 1 ? 'registro anexado' : 'registros anexados'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {summary.allPhotos.map((photo, index) => (
              <button
                key={photo.id}
                onClick={() => setLightboxIndex(index)}
                className="group text-left rounded-xl overflow-hidden border border-slate-200 bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 print-break-inside-avoid"
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                  <ResilientImage
                    src={photo.url}
                    alt={photo.comment || `Registro de ${photo.taskName}`}
                    fallbackTitle={photo.taskName}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-3">
                  <p className="text-xs text-slate-500 truncate">
                    {formatPhaseCode(photo.phaseId)} · {photo.taskName}
                  </p>
                  {photo.comment && (
                    <p className="text-xs font-medium text-slate-800 mt-1 line-clamp-2">{photo.comment}</p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Closing Statement */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 print-break-inside-avoid">
        <div>
          <p className="text-xs font-medium text-slate-500">Resumo para Apresentação</p>
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Planejamento rastreável do início à entrega
          </h3>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Este painel reúne exclusivamente os dados operacionais do projeto — fases, prazos, status das etapas e fotos documentadas — sem expor informações financeiras internas.
          </p>
        </div>
        <button
          onClick={() => openPresentation(0)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 no-print"
        >
          <PlayIcon className="w-3.5 h-3.5" />
          Apresentar Projeto
        </button>
      </section>

      {/* Full-Screen Presentation Deck Modal */}
      {isPresenting && (
        <div
          className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Modo de Apresentação da Retrospectiva"
        >
          {/* Slide Top Bar */}
          <div className="flex items-center justify-between gap-4 px-6 sm:px-10 py-4 border-b border-slate-800">
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-white truncate">{projectName}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
                Slide {currentSlide + 1} / {totalSlides}
              </span>
              <button
                onClick={() => setIsAutoPlaying((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                {isAutoPlaying ? (
                  <>
                    <PauseIcon className="w-3 h-3" />
                    Pausar
                  </>
                ) : (
                  <>
                    <PlayIcon className="w-3 h-3" />
                    Reproduzir
                  </>
                )}
              </button>
              <button
                onClick={closePresentation}
                className="p-2 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Encerrar apresentação"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Slide Body */}
          <div className="flex-1 overflow-y-auto flex items-center justify-center px-6 sm:px-12 py-8">
            <div className="w-full max-w-6xl">
              {/* Slide 0: Cover */}
              {currentSlide === 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                  <div className="lg:col-span-7 space-y-6">
                    <p className="text-sm font-medium text-blue-400">
                      Retrospectiva Executiva · {summary.startDateLabel} a {summary.endDateLabel}
                    </p>
                    <h2
                      className="font-display font-bold tracking-tight text-white leading-tight"
                      style={{ fontSize: 'clamp(2.25rem, 4.5vw, 3.75rem)', textWrap: 'balance' }}
                    >
                      {projectName}
                    </h2>
                    <p className="text-lg text-slate-300 leading-relaxed max-w-xl">
                      Apresentação completa do planejamento, evolução por fases e registros documentados da obra — da preparação inicial à entrega final.
                    </p>
                    <div className="grid grid-cols-3 gap-6 pt-4 border-t border-slate-800 max-w-lg tabular-nums">
                      <div>
                        <p className="font-display text-3xl font-bold text-white">{summary.overallProgress}%</p>
                        <p className="text-xs text-slate-400 mt-1">Concluído</p>
                      </div>
                      <div>
                        <p className="font-display text-3xl font-bold text-white">{phases.length}</p>
                        <p className="text-xs text-slate-400 mt-1">Fases planejadas</p>
                      </div>
                      <div>
                        <p className="font-display text-3xl font-bold text-white">{summary.allPhotos.length}</p>
                        <p className="text-xs text-slate-400 mt-1">Fotos em campo</p>
                      </div>
                    </div>
                  </div>
                  <div className="lg:col-span-5">
                    {summary.heroPhoto ? (
                      <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
                        <ResilientImage
                          src={summary.heroPhoto.url}
                          alt={summary.heroPhoto.taskName}
                          fallbackTitle={projectName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                        <BlueprintGraphic className="w-full h-auto" />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Slides 1..N: Individual Phase */}
              {activeSlidePhase && (() => {
                const stats = getPhaseStats(activeSlidePhase);
                const narrative = PHASE_NARRATIVES[activeSlidePhase.id];
                const currentPhoto = activeSlidePhotos[slidePhotoIdx] || activeSlidePhotos[0];

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <div className="lg:col-span-6 space-y-6">
                      <div>
                        <p className="text-sm font-medium text-blue-400 tabular-nums">
                          {formatPhaseCode(activeSlidePhase.id)} · Entrega prevista: {activeSlidePhase.deliveryDate} · {stats.stateLabel}
                        </p>
                        <h2
                          className="font-display font-bold tracking-tight text-white mt-2 leading-tight"
                          style={{ fontSize: 'clamp(1.875rem, 3.5vw, 3rem)', textWrap: 'balance' }}
                        >
                          {formatPhaseShortTitle(activeSlidePhase.name)}
                        </h2>
                      </div>
                      <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                        {narrative?.summary || 'Etapa planejada com acompanhamento de entregas e registros.'}
                      </p>

                      <div>
                        <div className="flex justify-between text-xs text-slate-300 mb-2 tabular-nums">
                          <span>{stats.completed} de {stats.total} etapas concluídas</span>
                          <span className="font-semibold text-white">{stats.percent}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              stats.percent === 100 ? 'bg-emerald-500' : 'bg-blue-500'
                            }`}
                            style={{ width: `${stats.percent}%` }}
                          />
                        </div>
                      </div>

                      <div className="divide-y divide-slate-800 border-t border-slate-800">
                        {activeSlidePhase.tasks.map((task) => {
                          const isDone = task.status === TaskStatus.Completed;
                          return (
                            <div key={task.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                              <span className="flex items-center gap-2.5 text-slate-100">
                                {isDone ? (
                                  <CheckCircleIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                                ) : (
                                  <ClockIcon className="w-4 h-4 text-slate-500 shrink-0" />
                                )}
                                {task.name}
                              </span>
                              <span className="text-xs text-slate-400 whitespace-nowrap">{task.status}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-6 space-y-4">
                      {currentPhoto ? (
                        <>
                          <div className="relative aspect-[16/10] rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
                            <ResilientImage
                              src={currentPhoto.url}
                              alt={currentPhoto.comment || currentPhoto.taskName}
                              fallbackTitle={currentPhoto.taskName}
                              className="w-full h-full object-cover cursor-pointer"
                              onClick={() => openPhotoInLightbox(currentPhoto.id)}
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-5">
                              <p className="text-xs text-slate-300">{currentPhoto.taskName}</p>
                              <p className="text-sm font-medium text-white mt-0.5">
                                {currentPhoto.comment || 'Registro fotográfico da etapa'}
                              </p>
                            </div>
                          </div>
                          {activeSlidePhotos.length > 1 && (
                            <div className="flex items-center gap-2 overflow-x-auto pb-1">
                              {activeSlidePhotos.map((p, idx) => (
                                <button
                                  key={p.id}
                                  onClick={() => setSlidePhotoIdx(idx)}
                                  className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                                    idx === slidePhotoIdx ? 'border-blue-500 opacity-100' : 'border-transparent opacity-60 hover:opacity-100'
                                  }`}
                                >
                                  <ResilientImage
                                    src={p.url}
                                    alt={p.taskName}
                                    fallbackTitle={p.taskName}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 sm:p-10 space-y-6">
                          <p className="text-xs font-medium text-blue-400">Foco da Fase {activeSlidePhase.id}</p>
                          <p className="font-display text-2xl sm:text-3xl font-bold text-white leading-snug">
                            {narrative?.focus}
                          </p>
                          <div className="pt-4 border-t border-slate-800 grid grid-cols-2 gap-4 text-sm tabular-nums">
                            <div>
                              <p className="text-xs text-slate-400">Entregas previstas</p>
                              <p className="text-lg font-semibold text-white mt-1">{stats.total} etapas</p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-400">Data planejada</p>
                              <p className="text-lg font-semibold text-white mt-1">{activeSlidePhase.deliveryDate}</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Final Slide: Complete Journey Summary */}
              {currentSlide === totalSlides - 1 && (
                <div className="space-y-8">
                  <div className="max-w-2xl">
                    <p className="text-sm font-medium text-blue-400">Visão Consolidada</p>
                    <h2
                      className="font-display font-bold tracking-tight text-white mt-2"
                      style={{ fontSize: 'clamp(1.875rem, 3.5vw, 3rem)', textWrap: 'balance' }}
                    >
                      Linha completa do projeto
                    </h2>
                    <p className="text-slate-300 mt-3 text-base">
                      {summary.completedTasks} de {summary.totalTasks} etapas concluídas ({summary.overallProgress}%), com {summary.allPhotos.length} registros fotográficos ao longo das {phases.length} fases planejadas.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {phases.map((phase, phaseIdx) => {
                      const stats = getPhaseStats(phase);
                      return (
                        <button
                          key={phase.id}
                          onClick={() => goToSlide(phaseIdx + 1)}
                          className="text-left p-5 rounded-xl bg-slate-900 border border-slate-800 hover:border-blue-500 transition-colors"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                            <span>{formatPhaseCode(phase.id)} · {phase.deliveryDate}</span>
                            <span className="font-semibold text-white">{stats.percent}%</span>
                          </div>
                          <p className="font-display text-base font-semibold text-white mt-2">
                            {formatPhaseShortTitle(phase.name)}
                          </p>
                          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-3">
                            <div
                              className={`h-full rounded-full ${
                                stats.percent === 100 ? 'bg-emerald-500' : 'bg-blue-500'
                              }`}
                              style={{ width: `${stats.percent}%` }}
                            />
                          </div>
                          <p className="text-xs text-slate-400 mt-2 tabular-nums">
                            {stats.completed}/{stats.total} etapas · {stats.photosCount} {stats.photosCount === 1 ? 'foto' : 'fotos'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Slide Bottom Navigation */}
          <div className="px-6 sm:px-10 py-4 border-t border-slate-800 flex items-center justify-between gap-4">
            <button
              onClick={() => goToSlide(currentSlide - 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <ChevronLeftIcon className="w-4 h-4" />
              Anterior
            </button>

            <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto">
              {Array.from({ length: totalSlides }).map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => goToSlide(idx)}
                  aria-label={`Ir para slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === currentSlide ? 'w-8 bg-blue-500' : 'w-2 bg-slate-700 hover:bg-slate-500'
                  }`}
                />
              ))}
            </div>

            <button
              onClick={() => goToSlide(currentSlide + 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap"
            >
              {currentSlide === totalSlides - 1 ? 'Recomeçar' : 'Próximo'}
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxIndex !== null && summary.allPhotos[lightboxIndex] && (() => {
        const photo = summary.allPhotos[lightboxIndex];
        return (
          <div
            className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 sm:p-8 no-print"
            onClick={() => setLightboxIndex(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Visualização da foto"
          >
            <div
              className="relative max-w-5xl w-full bg-slate-950 rounded-2xl overflow-hidden border border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs text-slate-400 truncate">
                    {photo.phaseName} · {photo.taskName} · {lightboxIndex + 1} / {summary.allPhotos.length}
                  </p>
                </div>
                <button
                  onClick={() => setLightboxIndex(null)}
                  className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800"
                  aria-label="Fechar imagem"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>
              <div className="relative bg-black flex items-center justify-center min-h-[300px] max-h-[70vh]">
                <ResilientImage
                  src={photo.url}
                  alt={photo.comment || photo.taskName}
                  fallbackTitle={photo.taskName}
                  className="max-h-[70vh] w-auto object-contain"
                />
                {summary.allPhotos.length > 1 && (
                  <>
                    <button
                      onClick={() =>
                        setLightboxIndex(
                          (lightboxIndex - 1 + summary.allPhotos.length) % summary.allPhotos.length
                        )
                      }
                      className="absolute left-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/80"
                      aria-label="Foto anterior"
                    >
                      <ChevronLeftIcon className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() =>
                        setLightboxIndex((lightboxIndex + 1) % summary.allPhotos.length)
                      }
                      className="absolute right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/80"
                      aria-label="Próxima foto"
                    >
                      <ChevronRightIcon className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
              <div className="px-5 py-4 border-t border-slate-800">
                <p className="text-sm text-slate-100">
                  {photo.comment || 'Registro fotográfico sem observação adicional.'}
                </p>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Share Public Link Modal */}
      {!isPublic && isShareOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 no-print"
          onClick={() => setIsShareOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Compartilhar link público da retrospectiva"
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Link público da Retrospectiva
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Compartilhe apenas a apresentação da obra (Fases 1 a 6), sem exibir áreas internas.
                </p>
              </div>
              <button
                onClick={() => setIsShareOpen(false)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Fechar janela de compartilhamento"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="public-share-url" className="block text-xs font-medium text-slate-600">
                Endereço público somente leitura
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="public-share-url"
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2.5 text-sm text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  onClick={handleCopyShareLink}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    copiedLink
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  <CopyIcon className="w-4 h-4" />
                  {copiedLink ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 space-y-1.5 leading-relaxed">
              <p className="font-semibold text-slate-800">O que fica visível nesse link</p>
              <p>Nome do projeto, linha do tempo das fases 1 a 6, datas previstas, status das etapas e fotos anexadas no Andamento da Obra.</p>
              <p className="pt-1 font-semibold text-slate-800">O que permanece privado</p>
              <p>Financeiro, custos extras, pagamentos, recibos, registro de atividades, Google Drive e modo administrador não são enviados nem exibidos.</p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {onPreviewPublic && (
                <button
                  onClick={() => {
                    setIsShareOpen(false);
                    onPreviewPublic();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <EyeIcon className="w-4 h-4" />
                  Pré-visualizar como público
                </button>
              )}
              <button
                onClick={() => setIsShareOpen(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Retrospective;
