
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Phase, Task, TaskStatus, Photo, LogEntry, PaymentMilestone, MilestoneStatus, Payment } from './types';
import { INITIAL_PROJECT_PHASES, INITIAL_PAYMENT_MILESTONES, INITIAL_EXTRA_PAYMENT_MILESTONES } from './constants';
import Header from './components/Header';
import ProgressBar from './components/ProgressBar';
import PhaseAccordion from './components/PhaseAccordion';
import PhotoModal from './components/PhotoModal';
import GoogleDriveModal from './components/GoogleDriveModal';
import AdminLoginModal from './components/AdminLoginModal';
import ActivityLog from './components/ActivityLog';
import FeatureNotice from './components/FeatureNotice';
import Tabs from './components/Tabs';
import Payments from './components/Payments';
import PaymentModal from './components/PaymentModal';
import PinModal from './components/PinModal';
import Retrospective from './components/Retrospective';

type AppTab = 'progress' | 'retrospective' | 'payments' | 'extra-costs';

const isPublicRetrospectiveRoute = (): boolean => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view')?.toLowerCase();
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  return viewParam === 'retrospectiva' || viewParam === 'retrospective' || path === '/retrospectiva';
};

const MAX_FILE_SIZE_MB = 3;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

/**
 * Resizes an image file before uploading.
 * @param file The image file to resize.
 * @param maxWidth The maximum width of the resized image.
 * @param maxHeight The maximum height of the resized image.
 * @param quality The quality of the output JPEG image (0 to 1).
 * @returns A promise that resolves with the base64 data URL of the resized image.
 */
const resizeImage = (file: File, maxWidth: number, maxHeight: number, quality = 0.8): Promise<string> => {
    return new Promise((resolve, reject) => {
        if (!file.type.startsWith('image/')) {
            return reject(new Error('File is not an image.'));
        }

        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            if (!event.target?.result) {
                return reject(new Error("FileReader did not load the file correctly."));
            }
            const img = new Image();
            img.src = event.target.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let { width, height } = img;

                if (width > height) {
                    if (width > maxWidth) {
                        height = Math.round(height * (maxWidth / width));
                        width = maxWidth;
                    }
                } else {
                    if (height > maxHeight) {
                        width = Math.round(width * (maxHeight / height));
                        height = maxHeight;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    return reject(new Error('Could not get canvas context'));
                }
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = (error) => reject(error);
        };
        reader.onerror = (error) => reject(error);
    });
};


const App: React.FC = () => {
  const [projectName, setProjectName] = useState<string>('Acompanhamento de Obra');
  const [phases, setPhases] = useState<Phase[]>([]);
  const [paymentMilestones, setPaymentMilestones] = useState<PaymentMilestone[]>([]);
  const [extraMilestones, setExtraMilestones] = useState<PaymentMilestone[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [driveFolderPath, setDriveFolderPath] = useState<string>('Minha Obra/Fotos');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('progress');
  const [pendingTab, setPendingTab] = useState<AppTab>('payments');
  const [viewingPhoto, setViewingPhoto] = useState<Photo | null>(null);
  const [currentTaskId, setCurrentTaskId] = useState<number | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [payingMilestone, setPayingMilestone] = useState<PaymentMilestone | null>(null);

  const [isPublicRoute] = useState<boolean>(() => isPublicRetrospectiveRoute());
  const [isPublicPreview, setIsPublicPreview] = useState<boolean>(false);
  const [publicLoadError, setPublicLoadError] = useState<string | null>(null);

  const [isAdminMode, setIsAdminMode] = useState<boolean>(false);
  const [isDriveModalOpen, setIsDriveModalOpen] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [isPaymentsUnlocked, setIsPaymentsUnlocked] = useState<boolean>(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState<boolean>(false);

  const fetchPublicRetrospective = useCallback(async () => {
    setIsLoading(true);
    setPublicLoadError(null);
    try {
      const response = await fetch('/api/get-public-retrospective', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Não foi possível carregar a apresentação no momento.');
      }
      const data = await response.json();
      setProjectName(typeof data?.projectName === 'string' ? data.projectName : 'Acompanhamento de Obra');
      setPhases(Array.isArray(data?.phases) ? data.phases : INITIAL_PROJECT_PHASES);
    } catch {
      setPublicLoadError('Não foi possível carregar a apresentação no momento. Tente novamente em instantes.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isPublicRoute) {
      fetchPublicRetrospective();
      return;
    }

    const fetchData = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const response = await fetch('/api/get-data', { cache: 'no-store' });
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: 'Failed to parse error response from server.' }));
                throw new Error(errorData.error || 'Falha ao buscar os dados do projeto.');
            }
            const data = await response.json();
            setProjectName(data.projectName || 'Acompanhamento de Obra');
            setPhases(data.phases || INITIAL_PROJECT_PHASES);

            const dbPaymentMilestones = data.paymentMilestones || INITIAL_PAYMENT_MILESTONES;
            const mergedPaymentMilestones = [
                ...dbPaymentMilestones,
                ...INITIAL_PAYMENT_MILESTONES.filter(
                    initM => !dbPaymentMilestones.some((dbM: any) => dbM.id === initM.id)
                )
            ];
            setPaymentMilestones(mergedPaymentMilestones);

            const dbExtraMilestones = (data.extraMilestones || INITIAL_EXTRA_PAYMENT_MILESTONES).map((m: PaymentMilestone) => {
                if (m.id === 1009 && m.totalValue === 2600.00) {
                    const totalPaid = (m.payments || []).reduce((sum, p) => sum + p.amount, 0);
                    let newStatus = MilestoneStatus.Pending;
                    if (totalPaid >= 1030 - 0.001 && totalPaid > 0) {
                        newStatus = MilestoneStatus.Paid;
                    } else if (totalPaid > 0) {
                        newStatus = MilestoneStatus.PartiallyPaid;
                    }
                    return { ...m, totalValue: 1030.00, status: newStatus };
                }
                if (m.id === 1012 && (m.totalValue === 0 || m.totalValue === 0.00)) {
                    const totalPaid = (m.payments || []).reduce((sum, p) => sum + p.amount, 0);
                    let newStatus = MilestoneStatus.Pending;
                    if (totalPaid >= 3600 - 0.001 && totalPaid > 0) {
                        newStatus = MilestoneStatus.Paid;
                    } else if (totalPaid > 0) {
                        newStatus = MilestoneStatus.PartiallyPaid;
                    }
                    return { ...m, totalValue: 3600.00, status: newStatus };
                }
                return m;
            });
            const mergedExtraMilestones = [
                ...dbExtraMilestones,
                ...INITIAL_EXTRA_PAYMENT_MILESTONES.filter(
                    initM => !dbExtraMilestones.some((dbM: any) => dbM.id === initM.id || dbM.phaseName === initM.phaseName)
                )
            ];
            setExtraMilestones(mergedExtraMilestones);

            setLogs(data.logs || []);
            setDriveFolderPath(data.driveFolderPath || 'Minha Obra/Fotos');
        } catch (err: any) {
            setError(err.message);
            console.error(err);
            setPhases(INITIAL_PROJECT_PHASES);
            setPaymentMilestones(INITIAL_PAYMENT_MILESTONES);
            setExtraMilestones(INITIAL_EXTRA_PAYMENT_MILESTONES);
            setLogs([]);
        } finally {
            setIsLoading(false);
        }
    };

    fetchData();
  }, [isPublicRoute, fetchPublicRetrospective]);

  const addLog = useCallback((message: string) => {
    const newLog: LogEntry = {
        id: crypto.randomUUID(),
        timestamp: new Date().toLocaleString('pt-BR'),
        message,
    };
    setLogs(prevLogs => [newLog, ...prevLogs]);
  }, []);

  const totalProgress = useMemo(() => {
    const allTasks = phases.flatMap(p => p.tasks);
    if (allTasks.length === 0) return 0;
    const completedTasks = allTasks.filter(t => t.status === TaskStatus.Completed).length;
    return Math.round((completedTasks / allTasks.length) * 100);
  }, [phases]);

  const handleSave = useCallback(async () => {
    setSaveStatus('saving');
    setError(null);
    try {
        const fullState = {
            projectName,
            phases,
            paymentMilestones,
            extraMilestones,
            logs,
            driveFolderPath
        };
        const response = await fetch('/api/save-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fullState),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: 'Failed to parse error response.' }));
            throw new Error(errorData.error || 'Falha ao salvar o progresso.');
        }
        
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);

    } catch (err: any) {
        setError(err.message);
        setSaveStatus('idle');
    }
  }, [projectName, phases, paymentMilestones, extraMilestones, logs, driveFolderPath]);
  
  const handleReset = useCallback(async () => {
    if (window.confirm("Tem certeza que deseja reiniciar todo o progresso? Esta ação não pode ser desfeita.")) {
        const initialData = {
            projectName: 'Acompanhamento de Obra',
            phases: INITIAL_PROJECT_PHASES,
            paymentMilestones: INITIAL_PAYMENT_MILESTONES,
            extraMilestones: INITIAL_EXTRA_PAYMENT_MILESTONES,
            logs: [{
                id: crypto.randomUUID(),
                timestamp: new Date().toLocaleString('pt-BR'),
                message: 'Projeto reiniciado para o estado inicial.',
            }],
            driveFolderPath: 'Minha Obra/Fotos'
        };
        
        setSaveStatus('saving');
        setError(null);
        try {
            const response = await fetch('/api/save-data', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(initialData),
            });

            if (!response.ok) {
                throw new Error('Falha ao reiniciar o projeto.');
            }
            
            setProjectName(initialData.projectName);
            setPhases(initialData.phases);
            setPaymentMilestones(initialData.paymentMilestones);
            setExtraMilestones(initialData.extraMilestones);
            setLogs(initialData.logs);
            setDriveFolderPath(initialData.driveFolderPath);
            addLog('Progresso reiniciado para o estado inicial.');
            setSaveStatus('saved');
            setTimeout(() => setSaveStatus('idle'), 2000);
        } catch (err: any) {
            setError(err.message);
            setSaveStatus('idle');
        }
    }
  }, [addLog]);

  const updateTask = useCallback((taskId: number, updateFn: (task: Task) => Task) => {
    setPhases(currentPhases =>
        currentPhases.map(phase => ({
            ...phase,
            tasks: phase.tasks.map(task =>
                task.id === taskId ? updateFn(task) : task
            ),
        }))
    );
  }, []);

  const handleToggleComplete = useCallback((taskId: number) => {
    let taskName = '';
    let newStatus: TaskStatus | '' = '';

    updateTask(taskId, task => {
        taskName = task.name;
        const isCompleted = task.status === TaskStatus.Completed;
        newStatus = isCompleted ? TaskStatus.Pending : TaskStatus.Completed;
        return {
            ...task,
            status: newStatus,
            lastUpdated: new Date().toLocaleString('pt-BR'),
        };
    });
    
    if (taskName && newStatus) {
        addLog(`Tarefa "${taskName}" marcada como ${newStatus}.`);
    }
  }, [updateTask, addLog]);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
  };
    
  const handlePhotoUpload = useCallback(async (taskId: number, files: FileList) => {
      if (!files || files.length === 0) return;
      setError(null);
      
      const taskName = phases.flatMap(p => p.tasks).find(t => t.id === taskId)?.name || `Tarefa ${taskId}`;
      let successCount = 0;

      for (const file of Array.from(files)) {
          if (file.size > MAX_FILE_SIZE_BYTES) {
              setError(`O arquivo "${file.name}" é muito grande. O tamanho máximo é de ${MAX_FILE_SIZE_MB}MB.`);
              continue; // Pula para o próximo arquivo
          }

          try {
              const base64Url = await resizeImage(file, 1024, 1024, 0.75);
              
              const uploadResponse = await fetch('/api/upload-photo', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ data: base64Url }),
              });

              if (!uploadResponse.ok) {
                  const errorData = await uploadResponse.json().catch(() => ({}));
                  throw new Error(errorData.error || 'Falha no upload da foto para o servidor.');
              }
              
              const { id: newPhotoId } = await uploadResponse.json();

              const newPhoto: Photo = {
                  id: newPhotoId,
                  url: `/api/get-photo?id=${newPhotoId}`,
                  comment: '',
              };

              updateTask(taskId, task => ({
                  ...task,
                  images: [...task.images, newPhoto],
              }));
              successCount++;

          } catch (err: any) {
              console.error("Error processing or uploading image:", err);
              setError(`Falha ao processar ou enviar a imagem "${file.name}". Detalhes: ${err.message}`);
          }
      }

      if (successCount > 0) {
          addLog(`${successCount} foto(s) adicionada(s) à tarefa "${taskName}".`);
          handleSave(); // Auto-save after successful upload
      }
  }, [updateTask, addLog, phases, handleSave]);


  const handleDeletePhoto = useCallback(async (taskId: number, photoId: string) => {
      setError(null);
      try {
          const response = await fetch('/api/delete-photo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: photoId }),
          });

          if (!response.ok) {
              const errorData = await response.json().catch(() => ({}));
              throw new Error(errorData.error || 'Falha ao remover a foto do servidor.');
          }
          
          updateTask(taskId, task => ({
              ...task,
              images: task.images.filter(p => p.id !== photoId),
          }));
          addLog('Foto removida da tarefa.');
          handleSave(); // Auto-save after successful deletion

      } catch (err: any) {
          console.error("Error deleting photo:", err);
          setError(err.message || 'Não foi possível remover a foto. Tente novamente.');
      }
  }, [updateTask, addLog, handleSave]);


  const handleCommentChange = useCallback((photoId: string, comment: string) => {
    setPhases(currentPhases =>
        currentPhases.map(phase => ({
            ...phase,
            tasks: phase.tasks.map(task => ({
                ...task,
                images: task.images.map(photo =>
                    photo.id === photoId ? { ...photo, comment } : photo
                ),
            })),
        }))
    );
    addLog('Comentário da foto atualizado.');
  }, [addLog]);

  const handleUpdateDate = useCallback((phaseId: number, newDate: string) => {
    const phaseName = phases.find(p => p.id === phaseId)?.name || `Fase ${phaseId}`;
    setPhases(currentPhases =>
        currentPhases.map(phase =>
            phase.id === phaseId ? { ...phase, deliveryDate: newDate } : phase
        )
    );
    addLog(`Data de entrega da fase "${phaseName}" atualizada para ${newDate}.`);
  }, [addLog, phases]);

  const handleViewImage = useCallback((photo: Photo, taskId: number) => {
    setViewingPhoto(photo);
    setCurrentTaskId(taskId);
  }, []);

  const handleAdminModeToggle = () => {
    if (isAdminMode) {
        setIsAdminMode(false);
        setIsPaymentsUnlocked(false);
    } else {
        setIsLoginModalOpen(true);
    }
  };
    
  const handleLoginSuccess = () => {
    setIsAdminMode(true);
    setIsLoginModalOpen(false);
    addLog('Modo administrador ativado.');
  };
    
  const handleDrivePathSave = (newPath: string) => {
    setDriveFolderPath(newPath);
    setIsDriveModalOpen(false);
    addLog(`Caminho do Google Drive atualizado para: ${newPath}`);
  };

  const handleOpenPaymentModal = useCallback((milestone: PaymentMilestone) => {
    setPayingMilestone(milestone);
    setIsPaymentModalOpen(true);
  }, []);

  const handleAddPayment = useCallback(async (milestoneId: number, paymentData: { amount: number; receiptFile: File | null; comments: string }) => {
    const { amount, receiptFile, comments } = paymentData;
    setError(null);

    try {
        let receiptUrl: string | undefined = undefined;
        if (receiptFile) {
            if (receiptFile.size > MAX_FILE_SIZE_BYTES) {
                throw new Error(`O arquivo de recibo é muito grande. O tamanho máximo é de ${MAX_FILE_SIZE_MB}MB.`);
            }

            let base64Url: string;
            // For PDFs or other files, we just use the raw base64. For images, we resize.
            if (receiptFile.type.startsWith('image/')) {
                base64Url = await resizeImage(receiptFile, 800, 800, 0.7);
            } else {
                base64Url = await fileToBase64(receiptFile);
            }

            const uploadResponse = await fetch('/api/upload-photo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ data: base64Url }),
            });

            if (!uploadResponse.ok) {
                const errorData = await uploadResponse.json().catch(() => ({}));
                throw new Error(errorData.error || 'Falha no upload do recibo para o servidor.');
            }
            
            const { id: newPhotoId } = await uploadResponse.json();
            receiptUrl = `/api/get-photo?id=${newPhotoId}`;
        }

        const newPayment: Payment = {
            id: crypto.randomUUID(),
            amount,
            comments,
            receiptUrl,
            date: new Date().toISOString(),
        };

        const listToUpdate = milestoneId >= 1000 ? extraMilestones : paymentMilestones;
        const milestoneName = listToUpdate.find(m => m.id === milestoneId)?.phaseName || '';

        const updateStateFn = (prev: PaymentMilestone[]) => 
            prev.map(m => {
                if (m.id === milestoneId) {
                    const updatedPayments = [...m.payments, newPayment];
                    const totalPaid = updatedPayments.reduce((sum, p) => sum + p.amount, 0);
                    
                    let newStatus: MilestoneStatus;
                    if (totalPaid >= m.totalValue - 0.001) {
                        newStatus = MilestoneStatus.Paid;
                    } else if (totalPaid > 0) {
                        newStatus = MilestoneStatus.PartiallyPaid;
                    } else {
                        newStatus = MilestoneStatus.Pending;
                    }

                    return { ...m, payments: updatedPayments, status: newStatus };
                }
                return m;
            });

        if (milestoneId >= 1000) {
            setExtraMilestones(updateStateFn);
        } else {
            setPaymentMilestones(updateStateFn);
        }

        addLog(`Pagamento de ${amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} registrado para "${milestoneName}".`);
        setIsPaymentModalOpen(false);
        setPayingMilestone(null);
        handleSave(); // Auto-save after successful payment addition
    } catch (err: any) {
        console.error("Error adding payment:", err);
        setError(`Falha ao registrar pagamento. Detalhes: ${err.message}`);
    }

  }, [addLog, paymentMilestones, extraMilestones, handleSave]);

  const handleDeletePayment = useCallback((milestoneId: number, paymentId: string) => {
    let milestoneName = '';
    let deletedAmount = 0;

    const listToSearch = milestoneId >= 1000 ? extraMilestones : paymentMilestones;
    const targetMilestone = listToSearch.find(m => m.id === milestoneId);
    if (!targetMilestone) return;

    milestoneName = targetMilestone.phaseName;
    const paymentToDelete = targetMilestone.payments.find(p => p.id === paymentId);
    if (!paymentToDelete) return;

    deletedAmount = paymentToDelete.amount;

    const updateStateFn = (prev: PaymentMilestone[]) =>
        prev.map(m => {
            if (m.id === milestoneId) {
                const updatedPayments = m.payments.filter(p => p.id !== paymentId);
                const totalPaid = updatedPayments.reduce((sum, p) => sum + p.amount, 0);

                let newStatus: MilestoneStatus;
                // Add a small tolerance for floating point comparisons
                if (totalPaid >= m.totalValue - 0.001) {
                    newStatus = MilestoneStatus.Paid;
                } else if (totalPaid > 0) {
                    newStatus = MilestoneStatus.PartiallyPaid;
                } else {
                    newStatus = MilestoneStatus.Pending;
                }

                return { ...m, payments: updatedPayments, status: newStatus };
            }
            return m;
        });

    if (milestoneId >= 1000) {
        setExtraMilestones(updateStateFn);
    } else {
        setPaymentMilestones(updateStateFn);
    }

    addLog(`Pagamento de ${deletedAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} removido de "${milestoneName}".`);
    handleSave(); // Auto-save after successful deletion
  }, [addLog, paymentMilestones, extraMilestones, handleSave]);

  const handleTabClick = (tabId: AppTab) => {
    if ((tabId === 'payments' || tabId === 'extra-costs') && !isPaymentsUnlocked) {
        setPendingTab(tabId);
        setIsPinModalOpen(true);
    } else {
        setActiveTab(tabId);
    }
  };

  const handlePinSuccess = () => {
      setIsPaymentsUnlocked(true);
      setActiveTab(pendingTab);
      setIsPinModalOpen(false);
      addLog('Acesso às abas financeiras liberado.');
  };


  if (isLoading) {
    return (
        <div className="flex items-center justify-center h-screen bg-slate-50">
            <div className="text-center">
                <p className="text-lg font-semibold text-slate-700">
                    {isPublicRoute ? 'Carregando apresentação...' : 'Carregando dados do projeto...'}
                </p>
                <p className="text-sm text-slate-500">Por favor, aguarde.</p>
            </div>
        </div>
    );
  }

  // Strictly isolated public read-only view (direct ?view=retrospectiva link or owner preview)
  if (isPublicRoute || isPublicPreview) {
    return (
      <div className="min-h-screen bg-slate-100 font-body">
        <div className="bg-white border-b border-slate-200 no-print">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                {projectName}
              </h1>
              <p className="text-xs text-slate-500">
                Retrospectiva Pública · Somente Leitura
              </p>
            </div>
            {isPublicPreview && !isPublicRoute && (
              <button
                onClick={() => setIsPublicPreview(false)}
                className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Voltar ao painel
              </button>
            )}
          </div>
        </div>

        <main className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
          {publicLoadError && isPublicRoute ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Apresentação indisponível
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                {publicLoadError}
              </p>
              <button
                onClick={fetchPublicRetrospective}
                className="mt-6 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <Retrospective
              projectName={projectName}
              phases={phases}
              isPublic
            />
          )}
        </main>
      </div>
    );
  }

  const TABS = [
    { id: 'progress', label: 'Andamento da Obra' },
    { id: 'retrospective', label: 'Retrospectiva' },
    { id: 'payments', label: 'Financeiro' },
    { id: 'extra-costs', label: 'Custos Extras' },
  ];

  return (
    <div className="min-h-screen bg-slate-100 font-sans">
        <Header 
            projectName={projectName}
            onProjectNameChange={(name) => {
                setProjectName(name);
                addLog(`Nome do projeto alterado para "${name}".`);
            }}
            isAdminMode={isAdminMode}
            onAdminModeToggle={handleAdminModeToggle}
            onConnectDrive={() => setIsDriveModalOpen(true)}
            onSave={handleSave}
            onReset={handleReset}
            saveStatus={saveStatus}
        />

        <main className={`${activeTab === 'retrospective' ? 'max-w-6xl' : 'max-w-5xl'} mx-auto py-8 px-4 sm:px-6 lg:px-8`}>
            {error && (
                <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-6 rounded-md shadow no-print" role="alert">
                    <p className="font-bold">Ocorreu um erro</p>
                    <p>{error}</p>
                </div>
            )}
            
            <div className="bg-white rounded-xl shadow-lg p-6 mb-8 no-print">
                <Tabs tabs={TABS} activeTab={activeTab} onTabClick={(id) => handleTabClick(id as AppTab)} />
                {activeTab === 'progress' && <div className="mt-6"><ProgressBar progress={totalProgress} /></div>}
            </div>
            
            {activeTab === 'progress' && (
                <div className="space-y-6">
                    {phases.map(phase => (
                        <PhaseAccordion
                            key={phase.id}
                            phase={phase}
                            isAdminMode={isAdminMode}
                            onToggleComplete={handleToggleComplete}
                            onPhotoUpload={handlePhotoUpload}
                            onViewImage={handleViewImage}
                            onDeletePhoto={handleDeletePhoto}
                            onUpdateDate={handleUpdateDate}
                        />
                    ))}
                </div>
            )}

            {activeTab === 'retrospective' && (
                <Retrospective
                    projectName={projectName}
                    phases={phases}
                    logs={logs}
                    onPreviewPublic={() => setIsPublicPreview(true)}
                />
            )}

            {activeTab === 'payments' && (
                <Payments 
                    milestones={paymentMilestones}
                    isAdminMode={isAdminMode}
                    onAddPayment={handleOpenPaymentModal}
                    onDeletePayment={handleDeletePayment}
                />
            )}

            {activeTab === 'extra-costs' && (
                <Payments 
                    milestones={extraMilestones}
                    isAdminMode={isAdminMode}
                    onAddPayment={handleOpenPaymentModal}
                    onDeletePayment={handleDeletePayment}
                />
            )}

            {activeTab !== 'retrospective' && (
                <>
                    <div className="mt-8 no-print">
                        <ActivityLog logs={logs} isAdminMode={isAdminMode} onDeleteLog={(logId) => setLogs(logs.filter(l => l.id !== logId))} />
                    </div>

                    <div className="mt-8 no-print">
                        <FeatureNotice />
                    </div>
                </>
            )}
        </main>
        
        {viewingPhoto && currentTaskId !== null && (
            <PhotoModal 
                photo={viewingPhoto} 
                onClose={() => setViewingPhoto(null)}
                onCommentChange={handleCommentChange}
            />
        )}

        {isDriveModalOpen && (
            <GoogleDriveModal 
                currentPath={driveFolderPath}
                onClose={() => setIsDriveModalOpen(false)}
                onSave={handleDrivePathSave}
            />
        )}
        
        {isLoginModalOpen && (
            <AdminLoginModal
                onClose={() => setIsLoginModalOpen(false)}
                onLoginSuccess={handleLoginSuccess}
            />
        )}

        {isPaymentModalOpen && payingMilestone && (
            <PaymentModal
                milestone={payingMilestone}
                onClose={() => { setIsPaymentModalOpen(false); setPayingMilestone(null); }}
                onSubmit={handleAddPayment}
            />
        )}

        {isPinModalOpen && (
            <PinModal
                onClose={() => setIsPinModalOpen(false)}
                onSuccess={handlePinSuccess}
            />
        )}
    </div>
  );
};

export default App;
