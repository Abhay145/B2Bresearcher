import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import type { RunStatus, WorkflowStage } from '../types';

interface StreamState {
  status: RunStatus;
  stages: WorkflowStage[];
  error?: string;
  connected: boolean;
  loading: boolean;
}

export function useResearchStream(runId?: string) {
  const [state, setState] = useState<StreamState>({
    status: 'queued',
    stages: [],
    connected: false,
    loading: true,
  });

  useEffect(() => {
    if (!runId) return;

    let cancelled = false;
    let pollTimer: number | undefined;
    let eventSource: EventSource | null = null;

    const loadSnapshot = async () => {
      try {
        const snapshot = await apiClient.getResearchStatus(runId);
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          status: snapshot.status,
          stages: snapshot.stages ?? [],
          error: snapshot.error ?? snapshot.insufficientDataReason,
          loading: false,
        }));
      } catch (err) {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to load workflow status.',
        }));
      }
    };

    void loadSnapshot();

    eventSource = new EventSource(`/api/research/${runId}/status?stream=true`);

    eventSource.onopen = () => {
      if (cancelled) return;
      setState((prev) => ({ ...prev, connected: true }));
    };

    eventSource.onmessage = (event) => {
      if (cancelled) return;
      try {
        const parsed = JSON.parse(event.data) as {
          type: string;
          status: RunStatus;
          stages: WorkflowStage[];
          error?: string;
        };
        setState({
          status: parsed.status,
          stages: parsed.stages ?? [],
          error: parsed.error,
          connected: true,
          loading: false,
        });

        if (parsed.type === 'run_completed' || parsed.type === 'run_failed') {
          eventSource?.close();
          setState((prev) => ({ ...prev, connected: false }));
        }
      } catch {
        // Ignore non-JSON heartbeat payloads
      }
    };

    eventSource.onerror = () => {
      if (cancelled) return;
      eventSource?.close();
      setState((prev) => ({ ...prev, connected: false }));
      // Fallback poll only if SSE disconnected before terminal state
      if (!pollTimer) {
        pollTimer = window.setInterval(async () => {
          try {
            const snapshot = await apiClient.getResearchStatus(runId);
            if (cancelled) return;
            setState((prev) => ({
              ...prev,
              status: snapshot.status,
              stages: snapshot.stages ?? [],
              error: snapshot.error ?? snapshot.insufficientDataReason,
              loading: false,
            }));
            if (
              ['completed', 'partial', 'insufficient_data', 'failed'].includes(snapshot.status)
            ) {
              if (pollTimer) clearInterval(pollTimer);
            }
          } catch {
            // Stop polling on persistent error
          }
        }, 2500);
      }
    };

    return () => {
      cancelled = true;
      eventSource?.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [runId]);

  return state;
}
