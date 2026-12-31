const geminiClient = require('../src/ai/geminiClient');
const questionParser = require('../src/ai/questionParser');
const {
  PROMPT_VERSION,
  LEGACY_CATEGORY_GUIDANCE,
  buildInterviewQuestionPrompt,
  sanitizeRoleOrLabel,
} = require('../src/ai/prompts/interview/questionPrompt');
const interviewConfigEngine = require('../utils/interviewConfigEngine');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { sanitizeString } = require('../utils/sensitiveDataSanitizer');

const MAX_ORCHESTRATION_ATTEMPTS = 2;
const MAX_GENERATION_DEADLINE_MS = Number(process.env.MAX_GENERATION_DEADLINE_MS) || 48000;

class InterviewQuestionGenerationService {
  /**
   * Builds authoritative generation context exclusively from validated Phase 3/3.2 config
   * and server-persisted candidate profile (never trusting unvalidated client overrides).
   */
  buildGenerationContext({ validatedConfig = null, candidateProfile = null, requestParams = {} } = {}) {
    const blueprintContext = requestParams.blueprintContext || null;
    const blueprintComps = Array.isArray(blueprintContext?.competencies)
      ? blueprintContext.competencies.filter((c) => typeof c === 'string' && c.trim())
      : [];

    if (validatedConfig && validatedConfig.configurationId) {
      const baseComps = Array.isArray(validatedConfig.competencies) && validatedConfig.competencies.length > 0
        ? validatedConfig.competencies
        : [validatedConfig.geminiCategory || validatedConfig.interviewTypeLabel];
      const mergedComps = [...new Set([...blueprintComps, ...baseComps])].slice(0, 8);

      return {
        mode: 'CONFIGURED',
        configurationId: validatedConfig.configurationId,
        interviewType: validatedConfig.interviewType,
        interviewTypeLabel: validatedConfig.interviewTypeLabel || validatedConfig.geminiCategory,
        geminiCategory: validatedConfig.geminiCategory || validatedConfig.interviewTypeLabel,
        category: requestParams.category || validatedConfig.geminiCategory || validatedConfig.interviewTypeLabel,
        careerTrack: validatedConfig.careerTrack || 'UNSPECIFIED',
        experienceLevel: validatedConfig.experienceLevel || 'UNSPECIFIED',
        yearsOfExperience:
          validatedConfig.yearsOfExperience !== undefined
            ? validatedConfig.yearsOfExperience
            : (candidateProfile?.yearsOfExperience ?? null),
        targetRole: validatedConfig.targetRole || requestParams.role || 'Professional',
        role: validatedConfig.targetRole || requestParams.role || 'Professional',
        targetRoleId: validatedConfig.targetRoleId || null,
        customRoleTitle: validatedConfig.customRoleTitle || null,
        functionalDomain: validatedConfig.functionalDomain || validatedConfig.jobFamily || null,
        jobFamily: validatedConfig.jobFamily || validatedConfig.functionalDomain || null,
        questionFormat: validatedConfig.questionFormat || interviewConfigEngine.QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
        competencies: mergedComps,
        difficulty: validatedConfig.difficulty || 'beginner',
        durationMinutes: Number(validatedConfig.durationMinutes || 30),
        totalQuestions: Number(validatedConfig.totalQuestions || requestParams.count || 5),
        blueprintContext,
      };
    }

    // Legacy / direct fallback context (only used for validated legacy categories or UNSPECIFIED profiles)
    const rawCategory = sanitizeRoleOrLabel(requestParams.category || 'General', 'General');
    const lowerCat = rawCategory.toLowerCase();
    const matchedType =
      interviewConfigEngine.getInterviewTypeById(lowerCat) ||
      Object.values(interviewConfigEngine.INTERVIEW_TYPES).find(
        (t) => t.geminiCategory.toLowerCase() === lowerCat || t.label.toLowerCase() === lowerCat
      );
    const legacyMeta = LEGACY_CATEGORY_GUIDANCE[lowerCat];

    const dbTrack = candidateProfile?.careerTrack ? String(candidateProfile.careerTrack).toUpperCase().trim() : 'UNSPECIFIED';
    const dbExp = candidateProfile?.experienceLevel ? String(candidateProfile.experienceLevel).toUpperCase().trim() : 'UNSPECIFIED';
    const resolvedTrack = dbTrack !== 'UNSPECIFIED'
      ? dbTrack
      : (matchedType?.track || legacyMeta?.track || 'UNSPECIFIED');

    const resolvedRole = sanitizeRoleOrLabel(
      candidateProfile?.customRoleTitle || candidateProfile?.targetRole || requestParams.role || 'Professional',
      'Professional'
    );

    const resolvedFormat =
      matchedType?.defaultQuestionFormat ||
      legacyMeta?.questionFormat ||
      interviewConfigEngine.QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id;

    const resolvedCompetencies =
      matchedType?.competencies?.length > 0
        ? [...matchedType.competencies]
        : legacyMeta?.competencies?.length > 0
          ? [...legacyMeta.competencies]
          : [
              `${rawCategory} Fundamentals`,
              `${rawCategory} Practical Problem Solving`,
              `${rawCategory} Best Practices & Debugging`,
              `${rawCategory} Communication & Tradeoffs`,
            ];

    const rawDifficulty = String(requestParams.difficulty || 'beginner').toLowerCase().trim();
    const resolvedDifficulty = ['beginner', 'intermediate', 'advanced'].includes(rawDifficulty) ? rawDifficulty : 'beginner';
    const totalQuestions = Math.min(20, Math.max(1, Number(requestParams.totalQuestions || requestParams.count || 5)));

    return {
      mode: 'LEGACY',
      configurationId: null,
      interviewType: matchedType?.id || null,
      interviewTypeLabel: matchedType?.label || rawCategory,
      geminiCategory: matchedType?.geminiCategory || rawCategory,
      category: rawCategory,
      careerTrack: resolvedTrack,
      experienceLevel: dbExp,
      yearsOfExperience: candidateProfile?.yearsOfExperience ?? null,
      targetRole: resolvedRole,
      role: resolvedRole,
      targetRoleId: candidateProfile?.targetRoleId || null,
      customRoleTitle: candidateProfile?.customRoleTitle || null,
      functionalDomain: candidateProfile?.functionalDomain || candidateProfile?.jobFamily || null,
      jobFamily: candidateProfile?.jobFamily || candidateProfile?.functionalDomain || null,
      questionFormat: resolvedFormat,
      competencies: [...new Set([...blueprintComps, ...resolvedCompetencies])].slice(0, 8),
      difficulty: resolvedDifficulty,
      durationMinutes: Number(requestParams.durationMinutes || 30),
      totalQuestions,
      blueprintContext,
    };
  }

  /**
   * Executes adaptive Gemini question generation with bounded retries and strict validation.
   * Never persists partial state and never returns generic placeholder questions on failure.
   */
  async generateQuestionsForInterview({ validatedConfig = null, candidateProfile = null, requestParams = {} } = {}) {
    const context = this.buildGenerationContext({
      validatedConfig,
      candidateProfile,
      requestParams,
    });

    let lastError = null;
    let correctiveFeedback = null;
    const maxOutputTokens = Math.min(8192, Math.max(4096, context.totalQuestions * 1100));
    const generationStartTime = Date.now();

    for (let attempt = 1; attempt <= MAX_ORCHESTRATION_ATTEMPTS; attempt += 1) {
      const elapsedOverallMs = Date.now() - generationStartTime;
      const remainingDeadlineMs = MAX_GENERATION_DEADLINE_MS - elapsedOverallMs;
      if (remainingDeadlineMs < 5000) {
        logger.warn(`[QuestionGen] Overall request deadline reached: ${elapsedOverallMs}ms elapsed (budget: ${MAX_GENERATION_DEADLINE_MS}ms)`);
        throw ApiError.gatewayTimeout(`AI question generation exceeded request deadline (${Math.round(MAX_GENERATION_DEADLINE_MS / 1000)}s). Please retry.`);
      }

      const prompt = buildInterviewQuestionPrompt({
        ...context,
        correctiveFeedback,
      });

      try {
        let modelTelemetry = null;
        const attemptTimeoutMs = Math.min(16000, remainingDeadlineMs);
        const rawOutput = await geminiClient.generateJson({
          prompt,
          temperature: attempt === 1 ? 0.25 : 0.12,
          maxOutputTokens,
          maxRetries: 2,
          timeoutMs: attemptTimeoutMs,
          strictJson: true,
          onTelemetry: (telemetry) => {
            modelTelemetry = telemetry;
          },
        });

        const parseStart = Date.now();
        const parsedResult = questionParser.parseAndValidateRoleAwareQuestions(rawOutput, context);
        const parseLatencyMs = Date.now() - parseStart;
        const totalGenerationLatencyMs = Date.now() - generationStartTime;

        logger.info(
          `[QuestionGen] Generated ${parsedResult.questions.length} validated questions ` +
          `[${context.mode} | Track=${context.careerTrack} | Exp=${context.experienceLevel} | ` +
          `Type=${context.interviewType || context.category} | Format=${context.questionFormat} | Attempt=${attempt}` +
          `${modelTelemetry?.modelUsed ? ` | Model=${modelTelemetry.modelUsed}` : ''} | Total=${totalGenerationLatencyMs}ms]`
        );

        return {
          questions: parsedResult.questions,
          context,
          metadata: {
            mode: context.mode,
            generationVersion: PROMPT_VERSION,
            careerTrack: context.careerTrack,
            experienceLevel: context.experienceLevel,
            interviewType: context.interviewType,
            questionFormat: context.questionFormat,
            configurationId: context.configurationId,
            attempts: attempt,
            modelUsed: modelTelemetry?.modelUsed || null,
            requestedModel: modelTelemetry?.requestedModel || null,
            fallbackUsed: Boolean(modelTelemetry?.fallbackUsed),
            geminiAttempt: modelTelemetry?.attempt || 1,
            generationLatencyMs: modelTelemetry?.latencyMs ?? null,
            aiLatencyMs: modelTelemetry?.latencyMs ?? null,
            parseLatencyMs,
            totalGenerationLatencyMs,
            modelAttempts: modelTelemetry?.attempts || [],
            repairedCount: parsedResult.repairedCount || 0,
            generatedAt: new Date().toISOString(),
          },
        };
      } catch (err) {
        lastError = err;
        const statusCode = err?.statusCode || 500;
        const safeMsg = sanitizeString(err?.message || 'Question generation failed');

        // Do not retry non-recoverable safety rejections, rate limits (429), or gateway timeouts (504)
        if (statusCode === 400 || statusCode === 429 || statusCode === 504) {
          logger.warn(`[QuestionGen] Non-retryable generation failure (HTTP ${statusCode}): ${safeMsg}`);
          throw err;
        }

        correctiveFeedback = statusCode === 502 ? safeMsg : null;
        logger.warn(
          `[QuestionGen] Generation/Validation failure on attempt ${attempt}/${MAX_ORCHESTRATION_ATTEMPTS} ` +
          `(Type=${context.interviewType || context.category}): ${safeMsg}`
        );

        const elapsedAfterFailure = Date.now() - generationStartTime;
        if (MAX_GENERATION_DEADLINE_MS - elapsedAfterFailure < 6000) {
          logger.warn(`[QuestionGen] Insufficient remaining deadline budget (${MAX_GENERATION_DEADLINE_MS - elapsedAfterFailure}ms) to attempt orchestrator retry`);
          throw ApiError.gatewayTimeout(`AI question generation exceeded request deadline (${Math.round(MAX_GENERATION_DEADLINE_MS / 1000)}s). Please retry.`);
        }

        if (statusCode === 503 && attempt < MAX_ORCHESTRATION_ATTEMPTS) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }
    }

    const finalMsg = sanitizeString(
      lastError?.message || 'Unable to generate valid domain-aligned interview questions at this time.'
    );
    if (lastError instanceof ApiError) {
      throw lastError;
    }
    throw ApiError.serviceUnavailable(finalMsg);
  }
}

module.exports = new InterviewQuestionGenerationService();
