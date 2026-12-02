import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { env } from '../config/env.js';
import { LlmClient } from '../services/llmClient.js';
import { ConfigurationError, StructuredOutputError } from '../utils/errors.js';

const testSchema = z.object({
  summary: z.string().min(5),
  score: z.number().int().min(0).max(100),
});

describe('LlmClient structured output handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('repairs malformed/schema-invalid LLM output with a single repair pass', async () => {
    const client = new LlmClient();
    const callSpy = vi
      .spyOn(
        client as unknown as { callProvider: (...args: unknown[]) => Promise<string> },
        'callProvider'
      )
      .mockResolvedValueOnce('{"summary": "ok", "score": "bad"}')
      .mockResolvedValueOnce('```json\n{"summary": "Valid summary text", "score": 88}\n```');

    const result = await client.generateStructuredJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema: testSchema,
      schemaName: 'TestSchema',
    });

    expect(callSpy).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ summary: 'Valid summary text', score: 88 });
  });

  it('throws StructuredOutputError when repair pass also fails schema validation', async () => {
    const client = new LlmClient();
    vi.spyOn(
      client as unknown as { callProvider: (...args: unknown[]) => Promise<string> },
      'callProvider'
    )
      .mockResolvedValueOnce('not json at all')
      .mockResolvedValueOnce('{"summary": "x"}');

    await expect(
      client.generateStructuredJson({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: testSchema,
        schemaName: 'TestSchema',
      })
    ).rejects.toBeInstanceOf(StructuredOutputError);
  });

  it('surfaces ConfigurationError when AI API key is missing', async () => {
    const prevOpenAiKey = env.OPENAI_API_KEY;
    const prevGeminiKey = env.GEMINI_API_KEY;
    env.OPENAI_API_KEY = '';
    env.GEMINI_API_KEY = '';

    try {
      const client = new LlmClient();
      vi.spyOn(axios, 'post');

      await expect(
        client.generateStructuredJson({
          systemPrompt: 'sys',
          userPrompt: 'usr',
          schema: testSchema,
          schemaName: 'TestSchema',
        })
      ).rejects.toBeInstanceOf(ConfigurationError);
    } finally {
      env.OPENAI_API_KEY = prevOpenAiKey;
      env.GEMINI_API_KEY = prevGeminiKey;
    }
  });
});
