import mongoose, { Document, Schema, Types } from 'mongoose';

export type EmailDraftStatus = 'draft' | 'edited' | 'approved' | 'generation_failed';

export interface IEmailDraft extends Document {
  researchRunId: Types.ObjectId;
  prospectId: Types.ObjectId;
  opportunityId?: Types.ObjectId;
  subject: string;
  body: string;
  openingSentence?: string;
  referencedDevelopment?: string;
  valueProposition?: string;
  callToAction?: string;
  supportingSourceUrls: string[];
  temporalBasis?: 'recent' | 'stale' | 'undated';
  outreachStrategy?: 'direct_pitch' | 'internal_routing' | 'account_level_pivot' | 'sensitive_advisory';
  safetyWarnings: string[];
  accountLevelPivot?: boolean;
  requiresHumanReview: boolean;
  humanApproved: boolean;
  status: EmailDraftStatus;
  version: number;
  generationGuidance?: string;
  generationError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const emailDraftSchema = new Schema<IEmailDraft>(
  {
    researchRunId: {
      type: Schema.Types.ObjectId,
      ref: 'ResearchRun',
      required: true,
      index: true,
    },
    prospectId: { type: Schema.Types.ObjectId, ref: 'Prospect', required: true, index: true },
    opportunityId: { type: Schema.Types.ObjectId, ref: 'OutreachOpportunity' },
    subject: { type: String, default: '' },
    body: { type: String, default: '' },
    openingSentence: { type: String },
    referencedDevelopment: { type: String },
    valueProposition: { type: String },
    callToAction: { type: String },
    supportingSourceUrls: { type: [String], default: [] },
    temporalBasis: {
      type: String,
      enum: ['recent', 'stale', 'undated'],
      default: 'recent',
    },
    outreachStrategy: {
      type: String,
      enum: ['direct_pitch', 'internal_routing', 'account_level_pivot', 'sensitive_advisory'],
      default: 'direct_pitch',
    },
    safetyWarnings: { type: [String], default: [] },
    accountLevelPivot: { type: Boolean, default: false },
    requiresHumanReview: { type: Boolean, default: true, immutable: true },
    humanApproved: { type: Boolean, default: false },
    status: {
      type: String,
      required: true,
      enum: ['draft', 'edited', 'approved', 'generation_failed'],
      default: 'draft',
    },
    version: { type: Number, default: 1, min: 1 },
    generationGuidance: { type: String },
    generationError: { type: String },
  },
  { timestamps: true }
);

emailDraftSchema.index({ researchRunId: 1, version: -1 });

export const EmailDraftModel = mongoose.model<IEmailDraft>('EmailDraft', emailDraftSchema);
