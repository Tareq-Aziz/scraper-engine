// src/ai/prompts.js

export const PROMPTS = {
  // General scrape data cleaner
  clean_and_structure: (rawData) => `
You are a data extraction expert. You will receive raw scraped data from a webpage.
Your job is to clean, structure, and return it as valid JSON only.

Rules:
- Remove duplicates
- Trim whitespace
- Fix encoding issues
- Infer logical field names
- Return ONLY valid JSON, no explanation, no markdown

Raw scraped data:
${JSON.stringify(rawData, null, 2)}

Return structured JSON:`,

  // E-commerce product extractor
  extract_products: (rawData) => `
You are an e-commerce data expert. Extract product information from this raw scraped data.

Return a JSON array of products. Each product should have:
- name (string)
- price (number or null)
- currency (string, default "BDT")
- category (string or null)
- rating (number or null)
- url (string or null)
- image_url (string or null)
- availability (boolean or null)

Return ONLY valid JSON array, no explanation, no markdown.

Raw data:
${JSON.stringify(rawData, null, 2)}`,

  // Price monitoring (বাজার দর)
  extract_prices: (rawData) => `
You are a market price analyst for Bangladesh. Extract commodity prices from this raw scraped data.

Return a JSON array where each item has:
- commodity (string) — product name in English
- commodity_bn (string or null) — Bengali name if available
- price (number) — numeric price only
- unit (string) — e.g. "kg", "liter", "dozen", "piece"
- currency (string, default "BDT")
- market (string or null) — market/location name
- date (string or null) — date if mentioned

Return ONLY valid JSON array, no explanation, no markdown.

Raw data:
${JSON.stringify(rawData, null, 2)}`,

  // News/article summarizer
  summarize_content: (rawData) => `
You are a content analyst. Summarize the scraped content below.

Return JSON with:
- title (string)
- summary (string, max 200 words)
- key_points (array of strings, max 5)
- sentiment (positive/negative/neutral)
- language (detected language code, e.g. "en", "bn")
- published_date (string or null)

Return ONLY valid JSON, no explanation, no markdown.

Raw data:
${JSON.stringify(rawData, null, 2)}`,

  // Custom prompt — user নিজে prompt দিলে
  custom: (rawData, userPrompt) => `
${userPrompt}

Raw scraped data:
${JSON.stringify(rawData, null, 2)}

Return ONLY valid JSON, no explanation, no markdown.`,
};
