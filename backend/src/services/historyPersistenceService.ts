import {
  EmailDraftModel,
  OutreachOpportunityModel,
  ProspectModel,
  ResearchFindingModel,
  ResearchRunModel,
  type IEmailDraft,
} from '../models/index.js';
import { NotFoundError } from '../utils/errors.js';
import type { UpdateDraftInput } from '../validation/schemas.js';

export class HistoryPersistenceService {
  async getDashboardSummary() {
    const [totalProspects, totalRuns, successfulRuns, generatedDrafts, recentRuns, recentProspects] =
      await Promise.all([
        ProspectModel.countDocuments(),
        ResearchRunModel.countDocuments(),
        ResearchRunModel.countDocuments({ status: { $in: ['completed', 'partial'] } }),
        EmailDraftModel.countDocuments({ status: { $ne: 'generation_failed' } }),
        ResearchRunModel.find()
          .sort({ createdAt: -1 })
          .limit(8)
          .populate('prospectId')
          .populate('selectedOpportunityId')
          .populate('latestEmailDraftId')
          .lean(),
        ProspectModel.find().sort({ updatedAt: -1 }).limit(6).lean(),
      ]);

    const recentActivity = recentRuns.map((run) => {
      const prospect = run.prospectId as unknown as {
        _id: string;
        fullName?: string;
        companyName: string;
        jobTitle?: string;
      } | null;
      const opp = run.selectedOpportunityId as unknown as {
        title?: string;
        relevanceScore?: number;
      } | null;
      const draft = run.latestEmailDraftId as unknown as {
        status?: string;
      } | null;

      return {
        runId: String(run._id),
        prospectName: prospect?.fullName ?? null,
        companyName: prospect?.companyName ?? 'Unknown Company',
        jobTitle: prospect?.jobTitle ?? null,
        status: run.status,
        selectedOpportunityTitle: opp?.title ?? null,
        selectedOpportunityScore: opp?.relevanceScore ?? null,
        emailStatus: draft?.status ?? null,
        createdAt: run.createdAt,
        completedAt: run.completedAt ?? null,
      };
    });

    return {
      metrics: {
        totalProspects,
        totalRuns,
        successfulRuns,
        generatedDrafts,
      },
      recentActivity,
      recentProspects,
    };
  }

  async listHistory(filters?: { status?: string; search?: string; limit?: number }) {
    const query: Record<string, unknown> = {};
    if (filters?.status && filters.status !== 'all') {
      query.status = filters.status;
    }

    const runs = await ResearchRunModel.find(query)
      .sort({ createdAt: -1 })
      .limit(filters?.limit ?? 50)
      .populate('prospectId')
      .populate('selectedOpportunityId')
      .populate('latestEmailDraftId')
      .lean();

    const mapped = runs.map((run) => {
      const prospect = run.prospectId as unknown as {
        _id: string;
        fullName?: string;
        companyName: string;
        companyWebsite?: string;
        jobTitle?: string;
      } | null;
      const opp = run.selectedOpportunityId as unknown as {
        _id: string;
        title?: string;
        relevanceScore?: number;
      } | null;
      const draft = run.latestEmailDraftId as unknown as {
        _id: string;
        status?: string;
        humanApproved?: boolean;
      } | null;

      return {
        id: String(run._id),
        prospectId: prospect ? String(prospect._id) : null,
        prospectName: prospect?.fullName ?? null,
        companyName: prospect?.companyName ?? 'Unknown',
        companyWebsite: prospect?.companyWebsite ?? null,
        jobTitle: prospect?.jobTitle ?? null,
        status: run.status,
        selectedOpportunity: opp
          ? { id: String(opp._id), title: opp.title, relevanceScore: opp.relevanceScore }
          : null,
        emailDraft: draft
          ? {
              id: String(draft._id),
              status: draft.status,
              humanApproved: draft.humanApproved,
            }
          : null,
        error: run.error ?? run.insufficientDataReason ?? null,
        startedAt: run.startedAt,
        completedAt: run.completedAt ?? null,
        createdAt: run.createdAt,
      };
    });

    if (filters?.search) {
      const q = filters.search.toLowerCase();
      return mapped.filter(
        (item) =>
          item.companyName.toLowerCase().includes(q) ||
          (item.prospectName ?? '').toLowerCase().includes(q) ||
          (item.selectedOpportunity?.title ?? '').toLowerCase().includes(q)
      );
    }

    return mapped;
  }

  async getRunDetails(runId: string) {
    const run = await ResearchRunModel.findById(runId).lean();
    if (!run) {
      throw new NotFoundError(`Research run not found: ${runId}`);
    }

    const [prospect, findings, opportunities, drafts] = await Promise.all([
      ProspectModel.findById(run.prospectId).lean(),
      ResearchFindingModel.find({ researchRunId: run._id }).sort({ isRecent: -1, createdAt: 1 }).lean(),
      OutreachOpportunityModel.find({ researchRunId: run._id }).sort({ rank: 1 }).lean(),
      EmailDraftModel.find({ researchRunId: run._id }).sort({ version: -1 }).lean(),
    ]);

    return {
      run,
      prospect,
      findings,
      opportunities,
      drafts,
      latestDraft: drafts[0] ?? null,
    };
  }

  async getRunStatus(runId: string) {
    const run = await ResearchRunModel.findById(runId)
      .select(
        'status stages error insufficientDataReason outreachGuardrail startedAt completedAt prospectId'
      )
      .populate('prospectId', 'fullName companyName jobTitle companyWebsite')
      .lean();
    if (!run) {
      throw new NotFoundError(`Research run not found: ${runId}`);
    }
    return run;
  }

  async updateDraft(draftId: string, input: UpdateDraftInput): Promise<IEmailDraft> {
    const draft = await EmailDraftModel.findById(draftId);
    if (!draft) {
      throw new NotFoundError(`Email draft not found: ${draftId}`);
    }

    if (input.subject !== undefined) draft.subject = input.subject;
    if (input.body !== undefined) draft.body = input.body;

    if (input.humanApproved !== undefined) {
      draft.humanApproved = input.humanApproved;
      draft.status = input.humanApproved ? 'approved' : 'edited';
    } else if (input.subject !== undefined || input.body !== undefined) {
      draft.humanApproved = false;
      draft.status = 'edited';
    }

    await draft.save();
    return draft;
  }

  async deleteDraft(draftId: string): Promise<void> {
    const draft = await EmailDraftModel.findById(draftId);
    if (!draft) {
      throw new NotFoundError(`Email draft not found: ${draftId}`);
    }
    await EmailDraftModel.deleteOne({ _id: draft._id });

    const remainingLatest = await EmailDraftModel.findOne({
      researchRunId: draft.researchRunId,
    }).sort({ version: -1 });

    await ResearchRunModel.updateOne(
      { _id: draft.researchRunId },
      { $set: { latestEmailDraftId: remainingLatest?._id ?? null } }
    );
  }
}

export const historyPersistenceService = new HistoryPersistenceService();
