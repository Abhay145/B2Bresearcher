import { Router } from 'express';
import { getDatabaseHealth } from '../config/database.js';
import { getIntegrationStatus } from '../config/env.js';
import { deleteDraft, updateDraft } from '../controllers/draftController.js';
import { getDashboard, getHistoryItem, listHistory } from '../controllers/historyController.js';
import { createProspect } from '../controllers/prospectController.js';
import {
  generateEmailForRun,
  getResearchResults,
  getResearchRun,
  getResearchStatus,
  startResearch,
} from '../controllers/researchController.js';
import { SAMPLE_PROSPECT_PRESETS } from '../data/sampleProspects.js';
import { requireDatabase, validateObjectIdParam } from '../middleware/errorHandler.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  const integrations = getIntegrationStatus();
  const db = getDatabaseHealth();
  const ready = db.connected && integrations.ai.configured && integrations.search.configured;

  res.json({
    status: ready ? 'ready' : 'configuration_required',
    timestamp: new Date().toISOString(),
    integrations: {
      database: db,
      ai: integrations.ai,
      search: integrations.search,
    },
  });
});

apiRouter.get('/sample-prospects', (_req, res) => {
  res.json({ presets: SAMPLE_PROSPECT_PRESETS });
});

// All persistence & workflow endpoints require a connected MongoDB instance
apiRouter.get('/dashboard', requireDatabase, getDashboard);
apiRouter.post('/prospects', requireDatabase, createProspect);

apiRouter.post('/research/start', requireDatabase, startResearch);
apiRouter.get('/research/:id', requireDatabase, validateObjectIdParam('id'), getResearchRun);
apiRouter.get(
  '/research/:id/status',
  requireDatabase,
  validateObjectIdParam('id'),
  getResearchStatus
);
apiRouter.get(
  '/research/:id/stream',
  requireDatabase,
  validateObjectIdParam('id'),
  getResearchStatus
);
apiRouter.get(
  '/research/:id/results',
  requireDatabase,
  validateObjectIdParam('id'),
  getResearchResults
);
apiRouter.post(
  '/research/:id/generate-email',
  requireDatabase,
  validateObjectIdParam('id'),
  generateEmailForRun
);

apiRouter.get('/history', requireDatabase, listHistory);
apiRouter.get('/history/:id', requireDatabase, validateObjectIdParam('id'), getHistoryItem);

apiRouter.put('/drafts/:id', requireDatabase, validateObjectIdParam('id'), updateDraft);
apiRouter.delete('/drafts/:id', requireDatabase, validateObjectIdParam('id'), deleteDraft);
