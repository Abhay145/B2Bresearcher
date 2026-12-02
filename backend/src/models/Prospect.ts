import mongoose, { Document, Schema } from 'mongoose';

export interface IProspect extends Document {
  fullName?: string;
  companyName: string;
  normalizedCompanyName: string;
  companyWebsite?: string;
  jobTitle?: string;
  productDescription?: string;
  targetIndustryOrObjective?: string;
  createdAt: Date;
  updatedAt: Date;
}

const prospectSchema = new Schema<IProspect>(
  {
    fullName: { type: String, trim: true },
    companyName: { type: String, required: true, trim: true },
    normalizedCompanyName: { type: String, required: true, index: true },
    companyWebsite: { type: String, trim: true },
    jobTitle: { type: String, trim: true },
    productDescription: { type: String, trim: true },
    targetIndustryOrObjective: { type: String, trim: true },
  },
  { timestamps: true }
);

prospectSchema.index({ normalizedCompanyName: 1, fullName: 1 });

export const ProspectModel = mongoose.model<IProspect>('Prospect', prospectSchema);
