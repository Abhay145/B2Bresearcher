import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IScoreBreakdown {
  recency: number;
  specificity: number;
  roleAlignment: number;
  productFit: number;
  rationale: string;
}

export interface IOutreachOpportunity extends Document {
  researchRunId: Types.ObjectId;
  prospectId: Types.ObjectId;
  title: string;
  supportingEvidence: string;
  businessImplication: string;
  whyItMattersToProspect: string;
  relevanceScore: number;
  scoreBreakdown: IScoreBreakdown;
  confidenceLevel: 'high' | 'medium' | 'low';
  supportingSourceUrls: string[];
  temporalBasis?: 'recent' | 'stale' | 'undated';
  recencyCapped?: boolean;
  outreachStrategy?: 'direct_pitch' | 'internal_routing' | 'sensitive_advisory';
  rank: number;
  selectedForOutreach: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const outreachOpportunitySchema = new Schema<IOutreachOpportunity>(
  {
    researchRunId: {
      type: Schema.Types.ObjectId,
      ref: 'ResearchRun',
      required: true,
      index: true,
    },
    prospectId: { type: Schema.Types.ObjectId, ref: 'Prospect', required: true, index: true },
    title: { type: String, required: true, trim: true },
    supportingEvidence: { type: String, required: true, trim: true },
    businessImplication: { type: String, required: true, trim: true },
    whyItMattersToProspect: { type: String, required: true, trim: true },
    relevanceScore: { type: Number, required: true, min: 0, max: 100 },
    scoreBreakdown: {
      recency: { type: Number, required: true, min: 0, max: 25 },
      specificity: { type: Number, required: true, min: 0, max: 25 },
      roleAlignment: { type: Number, required: true, min: 0, max: 25 },
      productFit: { type: Number, required: true, min: 0, max: 25 },
      rationale: { type: String, required: true },
    },
    confidenceLevel: {
      type: String,
      required: true,
      enum: ['high', 'medium', 'low'],
    },
    supportingSourceUrls: { type: [String], required: true, default: [] },
    temporalBasis: {
      type: String,
      enum: ['recent', 'stale', 'undated'],
      default: 'recent',
    },
    recencyCapped: { type: Boolean, default: false },
    outreachStrategy: {
      type: String,
      enum: ['direct_pitch', 'internal_routing', 'sensitive_advisory'],
      default: 'direct_pitch',
    },
    rank: { type: Number, required: true, min: 1 },
    selectedForOutreach: { type: Boolean, default: false },
  },
  { timestamps: true }
);

outreachOpportunitySchema.index({ researchRunId: 1, rank: 1 });

export const OutreachOpportunityModel = mongoose.model<IOutreachOpportunity>(
  'OutreachOpportunity',
  outreachOpportunitySchema
);
