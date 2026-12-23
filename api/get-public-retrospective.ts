import { sql } from '@vercel/postgres';
import { INITIAL_PROJECT_PHASES } from '../constants';
import { Phase, Photo, Task, TaskStatus } from '../types';

export const config = {
  runtime: 'edge',
};

const ALLOWED_TASK_STATUSES = new Set<string>([
  TaskStatus.Pending,
  TaskStatus.InProgress,
  TaskStatus.Completed,
]);

const sanitizeImageUrl = (rawUrl: unknown): string | null => {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Allow relative API photo paths strictly on the same origin
  if (trimmed.startsWith('/api/get-photo?')) {
    return trimmed;
  }

  // Allow only http/https absolute URLs
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
};

const sanitizePublicPhases = (rawPhases: unknown): Phase[] => {
  if (!Array.isArray(rawPhases)) {
    return INITIAL_PROJECT_PHASES;
  }

  return rawPhases.map((phase: any, phaseIndex: number): Phase => {
    const safeTasks: Task[] = Array.isArray(phase?.tasks)
      ? phase.tasks.map((task: any, taskIndex: number): Task => {
          const safeImages: Photo[] = Array.isArray(task?.images)
            ? task.images
                .map((photo: any): Photo | null => {
                  const safeUrl = sanitizeImageUrl(photo?.url);
                  if (!safeUrl || typeof photo?.id !== 'string') return null;
                  return {
                    id: photo.id,
                    url: safeUrl,
                    comment: typeof photo?.comment === 'string' ? photo.comment : '',
                  };
                })
                .filter((p: Photo | null): p is Photo => p !== null)
            : [];

          const status = ALLOWED_TASK_STATUSES.has(task?.status)
            ? (task.status as TaskStatus)
            : TaskStatus.Pending;

          return {
            id: typeof task?.id === 'number' ? task.id : (phaseIndex + 1) * 100 + taskIndex + 1,
            name: typeof task?.name === 'string' ? task.name : 'Etapa',
            status,
            images: safeImages,
            lastUpdated: typeof task?.lastUpdated === 'string' ? task.lastUpdated : undefined,
          };
        })
      : [];

    return {
      id: typeof phase?.id === 'number' ? phase.id : phaseIndex + 1,
      name: typeof phase?.name === 'string' ? phase.name : `Fase ${phaseIndex + 1}`,
      deliveryDate: typeof phase?.deliveryDate === 'string' ? phase.deliveryDate : '—',
      tasks: safeTasks,
    };
  });
};

export default async function handler(request: Request) {
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Método não permitido.' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { rows } = await sql`SELECT data FROM public.project_data WHERE id = 1;`;

    const rawData = rows.length > 0 ? rows[0].data : null;

    // Explicit allowlist projection: never expose financial data, extra costs,
    // payments, receipt URLs, internal activity logs, or Google Drive paths.
    const publicPayload = {
      projectName:
        typeof rawData?.projectName === 'string' && rawData.projectName.trim()
          ? rawData.projectName.trim()
          : 'Acompanhamento de Obra',
      phases: sanitizePublicPhases(rawData?.phases ?? INITIAL_PROJECT_PHASES),
    };

    return new Response(JSON.stringify(publicPayload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('API Error (get-public-retrospective):', error);
    return new Response(
      JSON.stringify({ error: 'Não foi possível carregar a retrospectiva pública.' }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  }
}
