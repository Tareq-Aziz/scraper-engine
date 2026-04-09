// src/ai/aiProcessor.js

import { PROMPTS } from "./prompts.js";
import logger from "../utils/logger.js";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

class AIProcessor {
  // Core Groq API call
  async _callGroq(prompt) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("GROQ_API_KEY is not set in .env");

    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1, // low = consistent structured output
        max_tokens: 4096,
        response_format: { type: "json_object" }, // force JSON
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Groq API error: ${response.status} — ${err}`);
    }

    const data = await response.json();
    const content = data.choices[0]?.message?.content;

    if (!content) throw new Error("Empty response from Groq");

    // Safe JSON parse
    try {
      return JSON.parse(content);
    } catch {
      // JSON parse fail হলে raw content return করো
      logger.warn("⚠️ AI response was not valid JSON, returning raw");
      return { raw: content };
    }
  }

  // Process করো — promptType অনুযায়ী
  async process(
    rawData,
    promptType = "clean_and_structure",
    customPrompt = null,
  ) {
    logger.info(`🤖 AI processing started [${promptType}]`);

    const startTime = Date.now();

    // Prompt তৈরি করো
    let prompt;
    if (promptType === "custom" && customPrompt) {
      prompt = PROMPTS.custom(rawData, customPrompt);
    } else if (PROMPTS[promptType]) {
      prompt = PROMPTS[promptType](rawData);
    } else {
      throw new Error(
        `Unknown promptType: ${promptType}. Available: ${Object.keys(PROMPTS).join(", ")}`,
      );
    }

    const result = await this._callGroq(prompt);

    const duration = Date.now() - startTime;
    logger.info(`✅ AI processing done [${promptType}] — ${duration}ms`);

    return {
      success: true,
      promptType,
      model: MODEL,
      processingTime: duration,
      data: result,
    };
  }
}

export const aiProcessor = new AIProcessor();
