import axios from 'axios';
import type {
  DashboardSummary,
  EmailDraft,
  HealthResponse,
  HistoryItem,
  RunDetailsResponse,
  SamplePreset,
  StartResearchPayload,
  WorkflowStage,
} from '../types';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number,
    code = 'API_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const http = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

function handleAxiosError(err: unknown): never {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status ?? 500;
    const payload = err.response?.data as
      | { error?: { code?: string; message?: string; details?: Record<string, unknown> } }
      | undefined;
    const message =
      payload?.error?.message ?? err.message ?? 'Network error communicating with backend.';
    throw new ApiClientError(
      message,
      status,
      payload?.error?.code ?? 'API_ERROR',
      payload?.error?.details
    );
  }
  throw new ApiClientError(err instanceof Error ? err.message : 'Unexpected error', 500);
}

export const apiClient = {
  async getHealth(): Promise<HealthResponse> {
    try {
      const { data } = await http.get<HealthResponse>('/health');
      return data;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async getSamplePresets(): Promise<SamplePreset[]> {
    try {
      const { data } = await http.get<{ presets: SamplePreset[] }>('/sample-prospects');
      return data.presets;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async getDashboard(): Promise<DashboardSummary> {
    try {
      const { data } = await http.get<DashboardSummary>('/dashboard');
      return data;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async startResearch(payload: StartResearchPayload): Promise<{
    researchRunId: string;
    status: string;
    stages: WorkflowStage[];
  }> {
    try {
      const { data } = await http.post('/research/start', payload);
      return data;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async getResearchResults(runId: string): Promise<RunDetailsResponse> {
    try {
      const { data } = await http.get<RunDetailsResponse>(`/research/${runId}/results`);
      return data;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async getResearchStatus(runId: string) {
    try {
      const { data } = await http.get(`/research/${runId}/status`);
      return data;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async regenerateEmail(
    runId: string,
    payload?: {
      opportunityId?: string;
      guidance?: string;
      pivotToAccountOutreach?: boolean;
      overrideDepartureGuardrail?: boolean;
    }
  ): Promise<EmailDraft> {
    try {
      const { data } = await http.post<{ draft: EmailDraft }>(
        `/research/${runId}/generate-email`,
        payload ?? {}
      );
      return data.draft;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async getHistory(params?: { status?: string; search?: string }): Promise<HistoryItem[]> {
    try {
      const { data } = await http.get<{ items: HistoryItem[] }>('/history', { params });
      return data.items;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async updateDraft(
    draftId: string,
    payload: { subject?: string; body?: string; humanApproved?: boolean }
  ): Promise<EmailDraft> {
    try {
      const { data } = await http.put<{ draft: EmailDraft }>(`/drafts/${draftId}`, payload);
      return data.draft;
    } catch (err) {
      handleAxiosError(err);
    }
  },

  async deleteDraft(draftId: string): Promise<void> {
    try {
      await http.delete(`/drafts/${draftId}`);
    } catch (err) {
      handleAxiosError(err);
    }
  },
};
