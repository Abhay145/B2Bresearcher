import axios, { AxiosError } from 'axios';
import { z } from 'zod';
import { env, getIntegrationStatus } from '../config/env.js';
import {
  ConfigurationError,
  ExternalApiError,
  RateLimitError,
  StructuredOutputError,
} from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface StructuredCompletionParams<T extends z.ZodTypeAny> {
  systemPrompt: string;
  userPrompt: string;
  schema: T;
  schemaName: string;
  temperature?: number;
}

export interface ILlmClient {
  generateStructuredJson<T extends z.ZodTypeAny>(
    params: StructuredCompletionParams<T>
  ): Promise<z.infer<T>>;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export class LlmClient implements ILlmClient {
  private async callProvider(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.2
  ): Promise<string> {
    const status = getIntegrationStatus();
    if (!status.ai.configured) {
      throw new ConfigurationError(status.ai.missingReason ?? 'AI provider is not configured.');
    }

    const llmTimeoutMs = Math.max(env.EXTERNAL_REQUEST_TIMEOUT_MS * 4, 60000);

    try {
      if (env.AI_PROVIDER === 'gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          env.GEMINI_MODEL
        )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

        const generationConfig: Record<string, unknown> = {
          temperature,
          responseMimeType: 'application/json',
        };
        // Gemini 2.5 Flash enables thinking by default, which can push structured JSON calls over 30s.
        if (env.GEMINI_MODEL.includes('2.5-flash')) {
          generationConfig.thinkingConfig = { thinkingBudget: 0 };
        }

        const response = await axios.post<{
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        }>(
          url,
          {
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig,
          },
          { timeout: llmTimeoutMs }
        );

        const text = response.data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          throw new StructuredOutputError('Gemini API returned an empty completion.');
        }
        return text;
      }

      const baseUrl = env.OPENAI_BASE_URL.replace(/\/+$/, '');
      const response = await axios.post<{
        choices?: Array<{ message?: { content?: string } }>;
      }>(
        `${baseUrl}/chat/completions`,
        {
          model: env.OPENAI_MODEL,
          temperature,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        },
        {
          headers: {
            Authorization: `Bearer ${env.OPENAI_API_KEY}`,
            'Content-Type': 'application/json',
          },
          timeout: llmTimeoutMs,
        }
      );

      const content = response.data.choices?.[0]?.message?.content;
      if (!content) {
        throw new StructuredOutputError('OpenAI API returned an empty completion.');
      }
      return content;
    } catch (err) {
      if (err instanceof ConfigurationError || err instanceof StructuredOutputError) {
        throw err;
      }
      if (axios.isAxiosError(err)) {
        const axiosErr = err as AxiosError;
        const statusCode = axiosErr.response?.status;
        if (statusCode === 429) {
          throw new RateLimitError('AI provider rate limit exceeded. Please try again shortly.');
        }
        throw new ExternalApiError(
          `AI provider request failed (${statusCode ?? 'network error'}): ${axiosErr.message}`,
          statusCode ?? 502
        );
      }
      throw new ExternalApiError(
        err instanceof Error ? err.message : 'Unknown AI provider error'
      );
    }
  }

  async generateStructuredJson<T extends z.ZodTypeAny>(
    params: StructuredCompletionParams<T>
  ): Promise<z.infer<T>> {
    const raw = await this.callProvider(
      params.systemPrompt,
      params.userPrompt,
      params.temperature ?? 0.2
    );

    const parsedFirst = this.tryParseAndValidate(raw, params.schema);
    if (parsedFirst.success) {
      return parsedFirst.data;
    }

    logger.warn('LLM returned invalid structured JSON; attempting single schema repair pass', {
      schemaName: params.schemaName,
      validationError: parsedFirst.errorMessage,
    });

    const repairPrompt = `Your previous JSON response failed schema validation for "${params.schemaName}".
Validation error:
${parsedFirst.errorMessage}

Previous output:
${raw}

Fix the JSON so it strictly conforms to the requested schema. Output ONLY valid JSON.`;

    const repairedRaw = await this.callProvider(params.systemPrompt, repairPrompt, 0);
    const parsedSecond = this.tryParseAndValidate(repairedRaw, params.schema);
    if (parsedSecond.success) {
      return parsedSecond.data;
    }

    throw new StructuredOutputError(
      `LLM returned invalid structured output for ${params.schemaName}: ${parsedSecond.errorMessage}`,
      { raw: repairedRaw.slice(0, 500) }
    );
  }

  private tryParseAndValidate<T extends z.ZodTypeAny>(
    raw: string,
    schema: T
  ): { success: true; data: z.infer<T> } | { success: false; errorMessage: string } {
    const jsonText = extractJsonText(raw);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(jsonText);
    } catch (err) {
      return {
        success: false,
        errorMessage: `Malformed JSON: ${err instanceof Error ? err.message : 'parse error'}`,
      };
    }

    const result = schema.safeParse(parsedJson);
    if (!result.success) {
      const formatted = result.error.issues
        .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
        .join('; ');
      return { success: false, errorMessage: formatted };
    }

    return { success: true, data: result.data };
  }
}

export const llmClient = new LlmClient();
