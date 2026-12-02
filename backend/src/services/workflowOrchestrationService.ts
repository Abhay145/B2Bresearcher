import { EventEmitter } from 'events';
import { env, getIntegrationStatus } from '../config/env.js';
import {
  DEFAULT_WORKFLOW_STAGES,
  EmailDraftModel,
  OutreachOpportunityModel,
  ResearchFindingModel,
  ResearchRunModel,
  type IEmailDraft,
  type IProspect,
  type IResearchRun,
  type StageKey,
  type StageStatus,
} from '../models/index.js';
import {
  ConfigurationError,
  DuplicateRunError,
  NotFoundError,
} from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { normalizeCompanyName } from '../utils/urlUtils.js';
import type { StartResearchInput } from '../validation/schemas.js';
import { emailGenerationService } from './emailGenerationService.js';
import { opportunityIdentificationService } from './opportunityIdentificationService.js';
import { prospectService } from './prospectService.js';
import { researchAnalysisService } from './researchAnalysisService.js';
import { researchService } from './researchService.js';

export interface WorkflowEvent {
  type: 'snapshot' | 'stage_update' | 'run_completed' | 'run_failed';
  researchRunId: string;
  status: IResearchRun['status'];
  stages: IResearchRun['stages'];
  timestamp: string;
  error?: string;
}

class WorkflowOrchestrationService {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  subscribe(runId: string, listener: (event: WorkflowEvent) => void): () => void {
    const channel = `run:${runId}`;
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  private emitEvent(run: IResearchRun, type: WorkflowEvent['type']): void {
    const payload: WorkflowEvent = {
      type,
      researchRunId: run._id.toString(),
      status: run.status,
      stages: run.stages,
      timestamp: new Date().toISOString(),
      error: run.error,
    };
    this.emitter.emit(`run:${run._id.toString()}`, payload);
  }

  private buildDedupeKey(input: StartResearchInput): string {
    const company = normalizeCompanyName(input.companyName);
    const prospect = (input.fullName ?? '').trim().toLowerCase();
    const objective = (input.targetIndustryOrObjective ?? '').trim().toLowerCase();
    return `${company}::${prospect}::${objective}`;
  }

  private async updateStage(
    run: IResearchRun,
    stageKey: StageKey,
    status: StageStatus,
    message?: string,
    details?: Record<string, unknown>,
    error?: string
  ): Promise<void> {
    const stage = run.stages.find((s) => s.key === stageKey);
    if (!stage) return;

    const now = new Date();
    stage.status = status;
    if (status === 'running' && !stage.startedAt) {
      stage.startedAt = now;
    }
    if (status === 'completed' || status === 'failed') {
      if (!stage.startedAt) stage.startedAt = now;
      stage.completedAt = now;
    }
    if (message !== undefined) stage.message = message;
    if (details !== undefined) stage.details = details;
    if (error !== undefined) stage.error = error;

    await run.save();
    this.emitEvent(run, 'stage_update');
  }

  async startResearchWorkflow(input: StartResearchInput): Promise<{
    researchRun: IResearchRun;
    prospect: IProspect;
  }> {
    const integration = getIntegrationStatus();
    const configErrors: string[] = [];
    if (!integration.search.configured && integration.search.missingReason) {
      configErrors.push(integration.search.missingReason);
    }
    if (!integration.ai.configured && integration.ai.missingReason) {
      configErrors.push(integration.ai.missingReason);
    }

    const dedupeKey = this.buildDedupeKey(input);

    // Check duplicate active or recent runs
    const activeRun = await ResearchRunModel.findOne({
      dedupeKey,
      status: { $in: ['queued', 'running'] },
    }).sort({ createdAt: -1 });

    if (activeRun) {
      throw new DuplicateRunError(
        `A research workflow for ${input.companyName} is already running.`,
        {
          existingRunId: activeRun._id.toString(),
          status: activeRun.status,
          startedAt: activeRun.startedAt,
        }
      );
    }

    if (!input.forceRefresh && env.DUPLICATE_RUN_WINDOW_HOURS > 0) {
      const windowCutoff = new Date(
        Date.now() - env.DUPLICATE_RUN_WINDOW_HOURS * 60 * 60 * 1000
      );
      const recentCompleted = await ResearchRunModel.findOne({
        dedupeKey,
        status: { $in: ['completed', 'partial'] },
        createdAt: { $gte: windowCutoff },
      }).sort({ createdAt: -1 });

      if (recentCompleted) {
        throw new DuplicateRunError(
          `Recent research for ${input.companyName} already exists from ${recentCompleted.createdAt.toISOString()}.`,
          {
            existingRunId: recentCompleted._id.toString(),
            status: recentCompleted.status,
            completedAt: recentCompleted.completedAt,
          }
        );
      }
    }

    const prospect = input.prospectId
      ? await prospectService.getProspectById(input.prospectId)
      : await prospectService.createOrUpdateProspect(input);

    const stages = DEFAULT_WORKFLOW_STAGES.map((stage) => ({
      key: stage.key,
      label: stage.label,
      status: 'pending' as StageStatus,
    }));

    const researchRun = await ResearchRunModel.create({
      prospectId: prospect._id,
      status: 'queued',
      dedupeKey,
      stages,
      configErrors,
      startedAt: new Date(),
    });

    // Execute asynchronously while HTTP response returns immediately
    setImmediate(() => {
      void this.executePipeline(researchRun._id.toString(), prospect._id.toString());
    });

    return { researchRun, prospect };
  }

  async executePipeline(runId: string, prospectId: string): Promise<void> {
    const run = await ResearchRunModel.findById(runId);
    const prospect = await prospectService.getProspectById(prospectId).catch(() => null);
    if (!run || !prospect) {
      logger.error('Cannot execute workflow: run or prospect missing', { runId, prospectId });
      return;
    }

    run.status = 'running';
    await run.save();

    try {
      // Stage 1: Prospect information received
      await this.updateStage(
        run,
        'prospect_received',
        'running',
        `Validating prospect profile for ${prospect.companyName}...`
      );
      await this.updateStage(
        run,
        'prospect_received',
        'completed',
        `Received ${prospect.fullName ? `${prospect.fullName} at ` : ''}${prospect.companyName}.`,
        {
          companyName: prospect.companyName,
          fullName: prospect.fullName ?? null,
          jobTitle: prospect.jobTitle ?? null,
        }
      );

      // Verify search configuration before external lookup
      const integration = getIntegrationStatus();
      if (!integration.search.configured) {
        throw new ConfigurationError(
          integration.search.missingReason ?? 'Web search API key is missing.',
          { stage: 'website_identified' }
        );
      }

      // Stage 2: Company website identified
      await this.updateStage(
        run,
        'website_identified',
        'running',
        `Resolving and verifying official website for ${prospect.companyName}...`
      );
      const {
        websiteUrl,
        websiteMetadata,
        candidateDomains,
        ambiguousDomainsDetected,
      } = await researchService.identifyCompanyWebsite(prospect, runId);

      if (websiteUrl && !prospect.companyWebsite) {
        prospect.companyWebsite = websiteUrl;
        await prospect.save();
      }

      const redirectNote = websiteMetadata?.redirectedToDomain
        ? ` (redirects to ${websiteMetadata.redirectedToDomain})`
        : '';
      const ambiguityNote = ambiguousDomainsDetected
        ? ` · ${candidateDomains.length} competing candidate domains detected`
        : '';

      await this.updateStage(
        run,
        'website_identified',
        'completed',
        websiteUrl
          ? websiteMetadata?.reachable
            ? `Verified official website: ${websiteUrl}${redirectNote}${ambiguityNote}`
            : `Identified ${websiteUrl} (direct fetch unreachable: ${websiteMetadata?.error ?? 'blocked or timeout'})${ambiguityNote}`
          : `No official website matched directly; proceeding with public web search.`,
        {
          websiteUrl: websiteUrl ?? null,
          reachable: websiteMetadata?.reachable ?? false,
          redirectedToDomain: websiteMetadata?.redirectedToDomain ?? null,
          ambiguousDomains: ambiguousDomainsDetected,
        }
      );

      // Stage 3: Public information retrieved
      await this.updateStage(
        run,
        'public_info_retrieved',
        'running',
        `Querying recent news, press releases, hiring, and role signals...`
      );
      const bundle = await researchService.retrievePublicInformation(
        prospect,
        websiteUrl,
        websiteMetadata,
        runId,
        { candidateDomains, ambiguousDomainsDetected }
      );

      if (bundle.rawResults.length === 0 && bundle.queryErrors.length > 0) {
        throw new Error(
          `Search queries failed (${bundle.queryErrors.map((e) => e.error).join('; ')})`
        );
      }

      await this.updateStage(
        run,
        'public_info_retrieved',
        'completed',
        `Retrieved ${bundle.rawResults.length} unique public sources across ${bundle.queriesExecuted.length} queries.`,
        {
          sourceCount: bundle.rawResults.length,
          queriesExecuted: bundle.queriesExecuted.length,
          queryErrors: bundle.queryErrors,
        }
      );

      // Check AI configuration before analysis
      if (!integration.ai.configured) {
        throw new ConfigurationError(
          integration.ai.missingReason ?? 'AI provider API key is missing.',
          { stage: 'developments_identified' }
        );
      }

      // Stage 4: Recent developments identified
      await this.updateStage(
        run,
        'developments_identified',
        'running',
        `Extracting verified company developments and checking publication dates...`
      );
      const analysis = await researchAnalysisService.analyseResearch(prospect, bundle);

      const findingsToPersist = analysis.classifiedDevelopments.map((dev) => ({
        researchRunId: run._id,
        prospectId: prospect._id,
        title: dev.title,
        description: dev.description,
        sourceUrl: dev.sourceUrl,
        publicationDate: dev.publicationDate,
        publicationDateAvailable: Boolean(dev.publicationDate),
        sourceType: dev.sourceType,
        relevanceToProspect: dev.relevanceToProspect,
        isRecent: dev.isRecent,
        retrievedAt: new Date(),
      }));

      if (findingsToPersist.length > 0) {
        await ResearchFindingModel.insertMany(findingsToPersist);
      }

      const quarantinedCount = analysis.entityAssessment.quarantinedSources.length;

      await this.updateStage(
        run,
        'developments_identified',
        'completed',
        `Identified ${findingsToPersist.length} verifiable findings (${findingsToPersist.filter((f) => f.isRecent).length} recent)${
          quarantinedCount > 0 ? ` · quarantined ${quarantinedCount} unrelated namesake source(s)` : ''
        }.`,
        {
          findingsCount: findingsToPersist.length,
          undatedCount: findingsToPersist.filter((f) => !f.publicationDateAvailable).length,
          quarantinedSourcesCount: quarantinedCount,
        }
      );

      // Stage 5: Research findings analysed
      await this.updateStage(
        run,
        'findings_analysed',
        'running',
        `Synthesizing company overview, prospect profile, and data sufficiency...`
      );

      run.companyOverview = {
        ...analysis.companyOverview,
        websiteUrl,
        websiteReachable: websiteMetadata?.reachable,
        redirectedToDomain: websiteMetadata?.redirectedToDomain,
      };
      run.prospectProfile = analysis.prospectProfile;
      run.entityDisambiguation = {
        status: analysis.entityAssessment.status,
        ambiguousDomainsDetected,
        candidateDomains,
        quarantinedSources: analysis.entityAssessment.quarantinedSources,
      };
      run.sensitivityFlags = analysis.sensitivityFlags;
      run.businessChallenges = analysis.businessChallenges;
      run.conflictingInformation = analysis.conflictingInformation;
      await run.save();

      await this.updateStage(
        run,
        'findings_analysed',
        'completed',
        analysis.dataSufficiency.sufficientForPersonalisedOutreach
          ? `Research synthesis complete (${analysis.companyOverview.informationConfidence} confidence).`
          : `Analysis complete — insufficient verified evidence for personalised outreach.`,
        {
          confidence: analysis.companyOverview.informationConfidence,
          conflictsDetected: analysis.conflictingInformation.length,
          sensitivityFlags: analysis.sensitivityFlags.length,
          tenureStatus: analysis.prospectProfile.tenureStatus,
          sufficient: analysis.dataSufficiency.sufficientForPersonalisedOutreach,
        }
      );

      // Edge Case: Insufficient data, wrong entity dominant, or zero findings -> Stop honestly without hallucinating email
      if (!analysis.dataSufficiency.sufficientForPersonalisedOutreach || findingsToPersist.length === 0) {
        run.insufficientDataReason = analysis.dataSufficiency.reason;
        const isEntityAmbiguity =
          analysis.entityAssessment.status === 'wrong_entity_dominant' ||
          (quarantinedCount > 0 && findingsToPersist.length === 0);
        if (isEntityAmbiguity) {
          run.outreachGuardrail = {
            blocked: true,
            reasonCode: 'entity_ambiguity',
            message: analysis.dataSufficiency.reason,
            recommendedAction: 'Pin an official company website and re-investigate.',
          };
        }
        run.status = 'insufficient_data';
        run.completedAt = new Date();
        await this.updateStage(
          run,
          'opportunity_selected',
          'failed',
          undefined,
          undefined,
          analysis.dataSufficiency.reason
        );
        await this.updateStage(
          run,
          'email_generated',
          'failed',
          undefined,
          undefined,
          'Skipped email generation to avoid fabricating personalisation from insufficient public evidence.'
        );
        await run.save();
        this.emitEvent(run, 'run_completed');
        return;
      }

      // Stage 6: Outreach opportunity selected
      await this.updateStage(
        run,
        'opportunity_selected',
        'running',
        `Scoring and ranking outreach opportunities using transparent 100-point criteria...`
      );

      const oppResult = await opportunityIdentificationService.identifyAndRankOpportunities(
        prospect,
        analysis,
        findingsToPersist
      );

      if (oppResult.opportunities.length === 0) {
        const reason = 'No opportunities could be strictly grounded in the verified source URLs.';
        run.insufficientDataReason = reason;
        run.status = 'insufficient_data';
        run.completedAt = new Date();
        await this.updateStage(run, 'opportunity_selected', 'failed', undefined, undefined, reason);
        await this.updateStage(
          run,
          'email_generated',
          'failed',
          undefined,
          undefined,
          'Email generation skipped because no verified outreach opportunity was identified.'
        );
        await run.save();
        this.emitEvent(run, 'run_completed');
        return;
      }

      const persistedOpportunities = await OutreachOpportunityModel.insertMany(
        oppResult.opportunities.map((opp) => ({
          ...opp,
          researchRunId: run._id,
          prospectId: prospect._id,
        }))
      );

      const selectedOpp =
        persistedOpportunities.find((o) => o.selectedForOutreach) ?? persistedOpportunities[0];
      run.selectedOpportunityId = selectedOpp._id;
      run.selectionReasoning = oppResult.selectionReasoning;
      await run.save();

      await this.updateStage(
        run,
        'opportunity_selected',
        'completed',
        `Selected top angle (${selectedOpp.relevanceScore}/100): "${selectedOpp.title}"`,
        {
          opportunitiesCount: persistedOpportunities.length,
          selectedScore: selectedOpp.relevanceScore,
          temporalBasis: selectedOpp.temporalBasis,
          recencyCapped: selectedOpp.recencyCapped,
          outreachStrategy: selectedOpp.outreachStrategy,
        }
      );

      // Edge Case: Departed / Former executive guardrail -> pause auto-drafting instead of emailing someone who left
      if (
        Boolean(prospect.fullName) &&
        analysis.prospectProfile.tenureStatus === 'departed_or_former'
      ) {
        const evidenceNote = analysis.prospectProfile.tenureEvidence
          ? ` (${analysis.prospectProfile.tenureEvidence})`
          : '';
        const guardrailMsg = `Automatic individual email halted: public signals indicate ${prospect.fullName} may have departed or changed roles at ${prospect.companyName}${evidenceNote}. Pivot to Account-Level Outreach or verify their current seat before drafting.`;

        run.outreachGuardrail = {
          blocked: true,
          reasonCode: 'prospect_departed',
          message: guardrailMsg,
          recommendedAction: 'Pivot to Account-Level Leadership Outreach',
        };
        run.status = 'partial';
        run.completedAt = new Date();
        await run.save();

        await this.updateStage(
          run,
          'email_generated',
          'failed',
          undefined,
          { blockedByGuardrail: 'prospect_departed' },
          guardrailMsg
        );
        this.emitEvent(run, 'run_completed');
        return;
      }

      // Stage 7: Personalised email generated (Edge case #8: research succeeds even if email fails)
      await this.updateStage(
        run,
        'email_generated',
        'running',
        `Drafting grounded outreach email for human review...`
      );

      try {
        const draftOutput = await emailGenerationService.generateEmailDraft({
          prospect,
          opportunity: selectedOpp,
          companySummary: analysis.companyOverview.summary,
          conflictingInformation: analysis.conflictingInformation,
          sensitivityFlags: analysis.sensitivityFlags,
          redirectedToDomain: websiteMetadata?.redirectedToDomain,
        });

        const draft = await EmailDraftModel.create({
          researchRunId: run._id,
          prospectId: prospect._id,
          opportunityId: selectedOpp._id,
          subject: draftOutput.subject,
          body: draftOutput.body,
          openingSentence: draftOutput.openingSentence,
          referencedDevelopment: draftOutput.referencedDevelopment,
          valueProposition: draftOutput.valueProposition,
          callToAction: draftOutput.callToAction,
          supportingSourceUrls: draftOutput.supportingSourceUrls,
          temporalBasis: draftOutput.temporalBasis,
          outreachStrategy: draftOutput.outreachStrategy,
          safetyWarnings: draftOutput.safetyWarnings,
          accountLevelPivot: draftOutput.accountLevelPivot,
          requiresHumanReview: true,
          humanApproved: false,
          status: 'draft',
          version: 1,
        });

        run.latestEmailDraftId = draft._id;
        run.status = 'completed';
        run.completedAt = new Date();
        await run.save();

        await this.updateStage(
          run,
          'email_generated',
          'completed',
          `Generated email draft v1 (requires human review before sending).`,
          { draftId: draft._id.toString() }
        );
        this.emitEvent(run, 'run_completed');
      } catch (emailErr) {
        const emailErrMessage =
          emailErr instanceof Error ? emailErr.message : 'Email generation failed';
        logger.error('Research succeeded but email generation failed', {
          researchRunId: runId,
          error: emailErrMessage,
        });

        const failedDraft = await EmailDraftModel.create({
          researchRunId: run._id,
          prospectId: prospect._id,
          opportunityId: selectedOpp._id,
          subject: '',
          body: '',
          supportingSourceUrls: selectedOpp.supportingSourceUrls,
          requiresHumanReview: true,
          humanApproved: false,
          status: 'generation_failed',
          version: 1,
          generationError: emailErrMessage,
        });

        run.latestEmailDraftId = failedDraft._id;
        run.status = 'partial';
        run.completedAt = new Date();
        await run.save();

        await this.updateStage(
          run,
          'email_generated',
          'failed',
          undefined,
          undefined,
          emailErrMessage
        );
        this.emitEvent(run, 'run_completed');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unexpected workflow error';
      logger.error('Research workflow failed', { researchRunId: runId, error: errorMessage });

      const runningStage = run.stages.find((s) => s.status === 'running');
      if (runningStage) {
        runningStage.status = 'failed';
        runningStage.completedAt = new Date();
        runningStage.error = errorMessage;
      }

      run.status = 'failed';
      run.error = errorMessage;
      run.completedAt = new Date();
      await run.save();
      this.emitEvent(run, 'run_failed');
    }
  }

  async regenerateEmailForRun(
    runId: string,
    options?: {
      opportunityId?: string;
      guidance?: string;
      pivotToAccountOutreach?: boolean;
      overrideDepartureGuardrail?: boolean;
    }
  ): Promise<IEmailDraft> {
    const run = await ResearchRunModel.findById(runId);
    if (!run) {
      throw new NotFoundError(`Research run not found: ${runId}`);
    }

    const prospect = await prospectService.getProspectById(run.prospectId.toString());

    const targetOppId = options?.opportunityId ?? run.selectedOpportunityId?.toString();
    if (!targetOppId) {
      throw new NotFoundError(
        'No outreach opportunity is available for this research run. Cannot generate email.'
      );
    }

    const opportunity = await OutreachOpportunityModel.findOne({
      _id: targetOppId,
      researchRunId: run._id,
    });
    if (!opportunity) {
      throw new NotFoundError(`Outreach opportunity not found: ${targetOppId}`);
    }

    if (options?.opportunityId && run.selectedOpportunityId?.toString() !== options.opportunityId) {
      await OutreachOpportunityModel.updateMany(
        { researchRunId: run._id },
        { $set: { selectedForOutreach: false } }
      );
      opportunity.selectedForOutreach = true;
      await opportunity.save();
      run.selectedOpportunityId = opportunity._id;
    }

    const latestDraft = await EmailDraftModel.findOne({ researchRunId: run._id }).sort({
      version: -1,
    });
    const nextVersion = (latestDraft?.version ?? 0) + 1;

    const draftOutput = await emailGenerationService.generateEmailDraft({
      prospect,
      opportunity,
      companySummary: run.companyOverview?.summary,
      guidance: options?.guidance,
      conflictingInformation: run.conflictingInformation,
      sensitivityFlags: run.sensitivityFlags,
      redirectedToDomain: run.companyOverview?.redirectedToDomain,
      pivotToAccountOutreach: options?.pivotToAccountOutreach,
    });

    const newDraft = await EmailDraftModel.create({
      researchRunId: run._id,
      prospectId: prospect._id,
      opportunityId: opportunity._id,
      subject: draftOutput.subject,
      body: draftOutput.body,
      openingSentence: draftOutput.openingSentence,
      referencedDevelopment: draftOutput.referencedDevelopment,
      valueProposition: draftOutput.valueProposition,
      callToAction: draftOutput.callToAction,
      supportingSourceUrls: draftOutput.supportingSourceUrls,
      temporalBasis: draftOutput.temporalBasis,
      outreachStrategy: draftOutput.outreachStrategy,
      safetyWarnings: draftOutput.safetyWarnings,
      accountLevelPivot: draftOutput.accountLevelPivot,
      requiresHumanReview: true,
      humanApproved: false,
      status: 'draft',
      version: nextVersion,
      generationGuidance: options?.guidance,
    });

    run.latestEmailDraftId = newDraft._id;
    if (options?.pivotToAccountOutreach || options?.overrideDepartureGuardrail) {
      run.outreachGuardrail = undefined;
    }
    if (run.status === 'partial') {
      run.status = 'completed';
    }
    const emailStage = run.stages.find((s) => s.key === 'email_generated');
    if (emailStage) {
      emailStage.status = 'completed';
      emailStage.completedAt = new Date();
      emailStage.error = undefined;
      emailStage.message = `Generated email draft v${nextVersion} (requires human review before sending).`;
    }
    await run.save();

    return newDraft;
  }
}

export const workflowOrchestrationService = new WorkflowOrchestrationService();
