import { ProspectModel, type IProspect } from '../models/index.js';
import { NotFoundError } from '../utils/errors.js';
import { normalizeCompanyName, normalizeWebsiteUrl } from '../utils/urlUtils.js';
import type { CreateProspectInput } from '../validation/schemas.js';

export class ProspectService {
  async createOrUpdateProspect(input: CreateProspectInput): Promise<IProspect> {
    const normalizedCompany = normalizeCompanyName(input.companyName);
    const normalizedWebsite = normalizeWebsiteUrl(input.companyWebsite);

    const existing = await ProspectModel.findOne({
      normalizedCompanyName: normalizedCompany,
      ...(input.fullName ? { fullName: input.fullName } : { fullName: { $exists: false } }),
    }).sort({ updatedAt: -1 });

    if (existing) {
      existing.companyName = input.companyName;
      existing.companyWebsite = normalizedWebsite ?? existing.companyWebsite;
      existing.jobTitle = input.jobTitle ?? existing.jobTitle;
      existing.productDescription = input.productDescription ?? existing.productDescription;
      existing.targetIndustryOrObjective =
        input.targetIndustryOrObjective ?? existing.targetIndustryOrObjective;
      await existing.save();
      return existing;
    }

    const created = await ProspectModel.create({
      fullName: input.fullName,
      companyName: input.companyName,
      normalizedCompanyName: normalizedCompany,
      companyWebsite: normalizedWebsite,
      jobTitle: input.jobTitle,
      productDescription: input.productDescription,
      targetIndustryOrObjective: input.targetIndustryOrObjective,
    });

    return created;
  }

  async getProspectById(id: string): Promise<IProspect> {
    const prospect = await ProspectModel.findById(id);
    if (!prospect) {
      throw new NotFoundError(`Prospect not found for id: ${id}`);
    }
    return prospect;
  }

  async listRecentProspects(limit = 10): Promise<IProspect[]> {
    return ProspectModel.find().sort({ updatedAt: -1 }).limit(limit);
  }
}

export const prospectService = new ProspectService();
