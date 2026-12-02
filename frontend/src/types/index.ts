export type RunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'partial'
  | 'insufficient_data'
  | 'failed';

export type StageStatus = 'pending' | 'running' | 'completed' | 'failed';

export type StageKey =
  | 'prospect_received'
  | 'website_identified'
  | 'public_info_retrieved'
  | 'developments_identified'
  | 'findings_analysed'
  | 'opportunity_selected'
  | 'email_generated';

export interface WorkflowStage {
  key: StageKey;
  label: string;
  status: StageStatus;
  startedAt?: string;
  completedAt?: string;
  message?: string;
  details?: Record<string, unknown>;
  error?: string;
}

export interface HealthResponse {
  status: 'ready' | 'configuration_required';
  timestamp: string;
  integrations: {
    database: {
      connected: boolean;
      readyState: number;
      stateLabel: string;
      error?: string;
    };
    ai: {
      configured: boolean;
      provider: 'openai' | 'gemini';
      model: string;
      missingReason?: string;
    };
    search: {
      configured: boolean;
      provider: 'tavily' | 'serper';
      missingReason?: string;
    };
  };
}

export interface Prospect {
  _id: string;
  fullName?: string;
  companyName: string;
  normalizedCompanyName: string;
  companyWebsite?: string;
  jobTitle?: string;
  productDescription?: string;
  targetIndustryOrObjective?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchRun {
  _id: string;
  prospectId: string;
  status: RunStatus;
  stages: WorkflowStage[];
  companyOverview?: {
    summary: string;
    industry: string;
    headquartersOrMarkets: string;
    currentSituation: string;
    websiteUrl?: string;
    websiteReachable?: boolean;
    redirectedToDomain?: string;
    informationConfidence: 'high' | 'medium' | 'low';
  };
  prospectProfile?: {
    name: string;
    role: string;
    roleFocus: string;
    publicSignalsFound: boolean;
    notes: string;
    tenureStatus?: 'active' | 'departed_or_former' | 'role_changed' | 'unverified';
    tenureEvidence?: string;
  };
  entityDisambiguation?: {
    status: 'verified_single_entity' | 'ambiguous_entities' | 'wrong_entity_dominant';
    ambiguousDomainsDetected: boolean;
    candidateDomains: Array<{
      domain: string;
      url: string;
      title: string;
      score: number;
    }>;
    quarantinedSources: Array<{
      url: string;
      title: string;
      suspectedEntity: string;
      reason: string;
    }>;
  };
  sensitivityFlags?: string[];
  outreachGuardrail?: {
    blocked: boolean;
    reasonCode: 'prospect_departed' | 'entity_ambiguity' | 'insufficient_data';
    message: string;
    recommendedAction?: string;
  };
  businessChallenges: string[];
  conflictingInformation: Array<{
    topic: string;
    description: string;
    sourceUrls: string[];
  }>;
  selectionReasoning?: string;
  insufficientDataReason?: string;
  selectedOpportunityId?: string;
  latestEmailDraftId?: string;
  configErrors: string[];
  error?: string;
  startedAt: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchFinding {
  _id: string;
  researchRunId: string;
  title: string;
  description: string;
  sourceUrl: string;
  publicationDate: string | null;
  publicationDateAvailable: boolean;
  sourceType: string;
  relevanceToProspect: string;
  isRecent: boolean;
  retrievedAt: string;
}

export interface OutreachOpportunity {
  _id: string;
  researchRunId: string;
  title: string;
  supportingEvidence: string;
  businessImplication: string;
  whyItMattersToProspect: string;
  relevanceScore: number;
  scoreBreakdown: {
    recency: number;
    specificity: number;
    roleAlignment: number;
    productFit: number;
    rationale: string;
  };
  confidenceLevel: 'high' | 'medium' | 'low';
  supportingSourceUrls: string[];
  temporalBasis?: 'recent' | 'stale' | 'undated';
  recencyCapped?: boolean;
  outreachStrategy?: 'direct_pitch' | 'internal_routing' | 'sensitive_advisory';
  rank: number;
  selectedForOutreach: boolean;
}

export interface EmailDraft {
  _id: string;
  researchRunId: string;
  prospectId: string;
  opportunityId?: string;
  subject: string;
  body: string;
  openingSentence?: string;
  referencedDevelopment?: string;
  valueProposition?: string;
  callToAction?: string;
  supportingSourceUrls: string[];
  temporalBasis?: 'recent' | 'stale' | 'undated';
  outreachStrategy?: 'direct_pitch' | 'internal_routing' | 'account_level_pivot' | 'sensitive_advisory';
  safetyWarnings?: string[];
  accountLevelPivot?: boolean;
  requiresHumanReview: boolean;
  humanApproved: boolean;
  status: 'draft' | 'edited' | 'approved' | 'generation_failed';
  version: number;
  generationGuidance?: string;
  generationError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RunDetailsResponse {
  run: ResearchRun;
  prospect: Prospect | null;
  findings: ResearchFinding[];
  opportunities: OutreachOpportunity[];
  drafts: EmailDraft[];
  latestDraft: EmailDraft | null;
}

export interface DashboardSummary {
  metrics: {
    totalProspects: number;
    totalRuns: number;
    successfulRuns: number;
    generatedDrafts: number;
  };
  recentActivity: Array<{
    runId: string;
    prospectName: string | null;
    companyName: string;
    jobTitle: string | null;
    status: RunStatus;
    selectedOpportunityTitle: string | null;
    selectedOpportunityScore: number | null;
    emailStatus: string | null;
    createdAt: string;
    completedAt: string | null;
  }>;
  recentProspects: Prospect[];
}

export interface HistoryItem {
  id: string;
  prospectId: string | null;
  prospectName: string | null;
  companyName: string;
  companyWebsite: string | null;
  jobTitle: string | null;
  status: RunStatus;
  selectedOpportunity: {
    id: string;
    title: string;
    relevanceScore: number;
  } | null;
  emailDraft: {
    id: string;
    status: string;
    humanApproved: boolean;
  } | null;
  error: string | null;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
}

export interface SamplePreset {
  id: string;
  label: string;
  fullName?: string;
  companyName: string;
  companyWebsite?: string;
  jobTitle?: string;
  productDescription?: string;
  targetIndustryOrObjective?: string;
}

export interface StartResearchPayload {
  fullName?: string;
  companyName: string;
  companyWebsite?: string;
  jobTitle?: string;
  productDescription?: string;
  targetIndustryOrObjective?: string;
  forceRefresh?: boolean;
}
