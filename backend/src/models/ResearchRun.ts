import mongoose, { Document, Schema, Types } from 'mongoose';

export type StageKey =
  | 'prospect_received'
  | 'website_identified'
  | 'public_info_retrieved'
  | 'developments_identified'
  | 'findings_analysed'
  | 'opportunity_selected'
  | 'email_generated';

export type StageStatus = 'pending' | 'running' | 'completed' | 'failed';

export type RunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'partial'
  | 'insufficient_data'
  | 'failed';

export interface IWorkflowStage {
  key: StageKey;
  label: string;
  status: StageStatus;
  startedAt?: Date;
  completedAt?: Date;
  message?: string;
  details?: Record<string, unknown>;
  error?: string;
}

export interface IResearchRun extends Document {
  prospectId: Types.ObjectId;
  status: RunStatus;
  dedupeKey: string;
  stages: IWorkflowStage[];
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
  sensitivityFlags: string[];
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
  selectedOpportunityId?: Types.ObjectId;
  latestEmailDraftId?: Types.ObjectId;
  configErrors: string[];
  error?: string;
  startedAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_WORKFLOW_STAGES: Array<{ key: StageKey; label: string }> = [
  { key: 'prospect_received', label: 'Prospect information received' },
  { key: 'website_identified', label: 'Company website identified' },
  { key: 'public_info_retrieved', label: 'Public information retrieved' },
  { key: 'developments_identified', label: 'Recent developments identified' },
  { key: 'findings_analysed', label: 'Research findings analysed' },
  { key: 'opportunity_selected', label: 'Outreach opportunity selected' },
  { key: 'email_generated', label: 'Personalised email generated' },
];

const workflowStageSchema = new Schema<IWorkflowStage>(
  {
    key: {
      type: String,
      required: true,
      enum: DEFAULT_WORKFLOW_STAGES.map((s) => s.key),
    },
    label: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'running', 'completed', 'failed'],
      default: 'pending',
    },
    startedAt: { type: Date },
    completedAt: { type: Date },
    message: { type: String },
    details: { type: Schema.Types.Mixed },
    error: { type: String },
  },
  { _id: false }
);

const researchRunSchema = new Schema<IResearchRun>(
  {
    prospectId: { type: Schema.Types.ObjectId, ref: 'Prospect', required: true, index: true },
    status: {
      type: String,
      required: true,
      enum: ['queued', 'running', 'completed', 'partial', 'insufficient_data', 'failed'],
      default: 'queued',
      index: true,
    },
    dedupeKey: { type: String, required: true, index: true },
    stages: { type: [workflowStageSchema], required: true },
    companyOverview: {
      summary: String,
      industry: String,
      headquartersOrMarkets: String,
      currentSituation: String,
      websiteUrl: String,
      websiteReachable: Boolean,
      redirectedToDomain: String,
      informationConfidence: { type: String, enum: ['high', 'medium', 'low'] },
    },
    prospectProfile: {
      name: String,
      role: String,
      roleFocus: String,
      publicSignalsFound: Boolean,
      notes: String,
      tenureStatus: {
        type: String,
        enum: ['active', 'departed_or_former', 'role_changed', 'unverified'],
        default: 'unverified',
      },
      tenureEvidence: String,
    },
    entityDisambiguation: {
      status: {
        type: String,
        enum: ['verified_single_entity', 'ambiguous_entities', 'wrong_entity_dominant'],
      },
      ambiguousDomainsDetected: Boolean,
      candidateDomains: {
        type: [
          {
            domain: String,
            url: String,
            title: String,
            score: Number,
          },
        ],
        default: [],
      },
      quarantinedSources: {
        type: [
          {
            url: String,
            title: String,
            suspectedEntity: String,
            reason: String,
          },
        ],
        default: [],
      },
    },
    sensitivityFlags: { type: [String], default: [] },
    outreachGuardrail: {
      blocked: Boolean,
      reasonCode: {
        type: String,
        enum: ['prospect_departed', 'entity_ambiguity', 'insufficient_data'],
      },
      message: String,
      recommendedAction: String,
    },
    businessChallenges: { type: [String], default: [] },
    conflictingInformation: {
      type: [
        {
          topic: String,
          description: String,
          sourceUrls: [String],
        },
      ],
      default: [],
    },
    selectionReasoning: { type: String },
    insufficientDataReason: { type: String },
    selectedOpportunityId: { type: Schema.Types.ObjectId, ref: 'OutreachOpportunity' },
    latestEmailDraftId: { type: Schema.Types.ObjectId, ref: 'EmailDraft' },
    configErrors: { type: [String], default: [] },
    error: { type: String },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

researchRunSchema.index({ createdAt: -1 });
researchRunSchema.index({ dedupeKey: 1, createdAt: -1 });

export const ResearchRunModel = mongoose.model<IResearchRun>('ResearchRun', researchRunSchema);
