import mongoose, { Document, Schema, Types } from 'mongoose';
import { SOURCE_TYPES } from '../validation/schemas.js';

export type SourceType = (typeof SOURCE_TYPES)[number];

export interface IResearchFinding extends Document {
  researchRunId: Types.ObjectId;
  prospectId: Types.ObjectId;
  title: string;
  description: string;
  sourceUrl: string;
  publicationDate: string | null;
  publicationDateAvailable: boolean;
  sourceType: SourceType;
  relevanceToProspect: string;
  isRecent: boolean;
  queryUsed?: string;
  retrievedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const researchFindingSchema = new Schema<IResearchFinding>(
  {
    researchRunId: {
      type: Schema.Types.ObjectId,
      ref: 'ResearchRun',
      required: true,
      index: true,
    },
    prospectId: { type: Schema.Types.ObjectId, ref: 'Prospect', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    sourceUrl: { type: String, required: true, trim: true },
    publicationDate: { type: String, default: null },
    publicationDateAvailable: { type: Boolean, required: true, default: false },
    sourceType: {
      type: String,
      required: true,
      enum: SOURCE_TYPES,
      default: 'other',
    },
    relevanceToProspect: { type: String, required: true, trim: true },
    isRecent: { type: Boolean, default: false },
    queryUsed: { type: String },
    retrievedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const ResearchFindingModel = mongoose.model<IResearchFinding>(
  'ResearchFinding',
  researchFindingSchema
);
