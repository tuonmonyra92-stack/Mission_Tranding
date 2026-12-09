/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  // Use JSON parsing middleware (10mb limit for base64 receipt image uploads)
  app.use(express.json({ limit: '10mb' }));

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Safe lazy-initialization for GoogleGenAI to prevent crashing on startup if key is missing
  let ai: GoogleGenAI | null = null;
  function getGeminiClient(): GoogleGenAI {
    if (!ai) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error('សូមកំណត់ព័ត៌មានសម្ងាត់ GEMINI_API_KEY នៅក្នុង Settings > Secrets!');
      }
      ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
    }
    return ai;
  }

  const extractGeminiErrorMessage = (error: any): { status: number; message: string } => {
    const rawMsg = typeof error?.message === 'string' ? error.message.trim() : '';
    let status = typeof error?.status === 'number' && error.status >= 400 ? error.status : 500;
    let message = rawMsg || 'មានបញ្ហាបច្ចេកទេសក្នុងការតភ្ជាប់ទៅកាន់ AI ជំនួយការ។';

    if (rawMsg.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawMsg);
        if (typeof parsed?.error?.code === 'number') status = parsed.error.code;
        if (typeof parsed?.error?.message === 'string' && parsed.error.message.trim()) {
          message = parsed.error.message.trim();
        }
      } catch {
        // Keep raw message if not JSON
      }
    }

    if (status === 503) {
      message = 'សេវា AI កំពុងមានអ្នកប្រើច្រើនបណ្តោះអាសន្ន។ សូមព្យាយាមម្តងទៀតបន្តិចទៀត។';
    }
    return { status, message };
  };

  const isTransientGeminiError = (error: any): boolean => {
    const { status } = extractGeminiErrorMessage(error);
    return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
  };

  // API endpoint to generate formal Khmer mission objectives and description using Gemini
  app.post('/api/ai/generate-objective', async (req, res) => {
    try {
      const { draftNotes, destinations, durationDays, transportation, teamSize } = req.body;

      if (!draftNotes) {
        return res.status(400).json({ error: 'សូមបញ្ជាក់គំនិតព្រាងខ្លីៗដើម្បីឱ្យ AI ជំនួយការសរសេរបាន។' });
      }

      const client = getGeminiClient();

      const prompt = `
អ្នកគឺជាជំនួយការផ្នែករដ្ឋបាល និងលិខិតបទដ្ឋានគតិយុត្តិផ្លូវការរបស់ស្ថាប័នរដ្ឋ និងឯកជននៅកម្ពុជា។ ភារកិច្ចរបស់អ្នកគឺបំប្លែងគំនិតព្រាង ឬកំណត់ត្រាសង្ខេបៗ ទៅជា "កម្មវត្ថុ និងគោលបំណងនៃការចុះបេសកកម្ម" និង "លទ្ធផលរំពឹងទុក" ដែលមានទម្រង់វាក្យសព្ទផ្លូវការ ខ្ពង់ខ្ពស់ ត្រឹមត្រូវតាមទម្រង់រដ្ឋបាលខ្មែរ។

ព័ត៌មានលម្អិតអំពីបេសកកម្ម៖
- គំនិតព្រាង/កំណត់ត្រា៖ "${draftNotes}"
- ទីកន្លែងចុះ៖ ${destinations ? destinations.join(', ') : 'មិនទាន់កំណត់'}
- រយៈពេល៖ ${durationDays ? durationDays + ' ថ្ងៃ' : 'មិនទាន់កំណត់'}
- មធ្យោបាយធ្វើដំណើរ៖ ${transportation || 'មិនទាន់កំណត់'}
- ចំនួនសមាជិកក្រុម៖ ${teamSize ? teamSize + ' នាក់' : 'មិនទាន់កំណត់'}

សូមបង្កើតលទ្ធផលជាទម្រង់ JSON ដែលមាន ២ fields ដូចខាងក្រោម៖
1. "objective": កម្មវត្ថុនៃការចុះបេសកកម្មផ្លូវការជាភាសាខ្មែរ (លក្ខណៈរដ្ឋបាលផ្លូវការ ឧទាហរណ៍៖ "ចុះពិនិត្យស្ថានភាពការងារជាក់ស្តែង និងរៀបចំវគ្គបណ្តុះបណ្តាល...")។ គួរតែមានប្រវែងសមរម្យ ច្បាស់លាស់ ផ្លូវការ។
2. "expectedOutcome": លទ្ធផលរំពឹងទុកនៃការចុះបេសកកម្មនេះជាភាសាខ្មែរ (ឧទាហរណ៍៖ "ទទួលបានរបាយការណ៍វាយតម្លៃច្បាស់លាស់ និងការយល់ដឹងកាន់តែប្រសើរពីបុគ្គលិក...")។

ច្បាប់តឹងរ៉ឹង៖
- ឆ្លើយតបតែជាទម្រង់ JSON សុទ្ធសាធ (JSON ONLY, no markdown wrappers, no backticks, just raw JSON text)។
- ប្រើប្រាស់ភាសាខ្មែរផ្លូវការខ្ពង់ខ្ពស់ (Khmer formal administrative language)។
- កុំប្រើប្រាស់ពាក្យសាមញ្ញ ឬពាក្យនិយាយធម្មតា។
`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          objective: { type: Type.STRING },
          expectedOutcome: { type: Type.STRING },
        },
        required: ['objective', 'expectedOutcome'],
      };

      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 350 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 700 },
      ];

      let response: Awaited<ReturnType<typeof client.models.generateContent>> | null = null;
      let lastError: any = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
        }
        try {
          response = await client.models.generateContent({
            model: attempt.model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            },
          });
          lastError = null;
          break;
        } catch (err: any) {
          lastError = err;
          if (!isTransientGeminiError(err)) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastError || new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const text = response.text;
      if (!text) {
        throw new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const result = JSON.parse(text.trim());
      res.json(result);
    } catch (error: any) {
      console.error('Gemini generate-objective error:', error);
      const { status, message } = extractGeminiErrorMessage(error);
      res.status(status).json({ error: message });
    }
  });

  // API endpoint to suggest 3 tailored formal Khmer mission objectives based on destination, purpose & tone
  app.post('/api/ai/suggest-objectives', async (req, res) => {
    try {
      const purpose =
        typeof req.body?.purpose === 'string'
          ? req.body.purpose.trim()
          : typeof req.body?.draftNotes === 'string'
          ? req.body.draftNotes.trim()
          : '';
      const destinations = Array.isArray(req.body?.destinations)
        ? req.body.destinations.filter((d: unknown) => typeof d === 'string' && d.trim())
        : [];
      const destinationDistricts =
        req.body?.destinationDistricts && typeof req.body.destinationDistricts === 'object'
          ? (req.body.destinationDistricts as Record<string, string[]>)
          : {};
      const organization =
        typeof req.body?.organization === 'string' ? req.body.organization.trim() : '';
      const subOrganization =
        typeof req.body?.subOrganization === 'string' ? req.body.subOrganization.trim() : '';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const durationDays =
        typeof req.body?.durationDays === 'number' && req.body.durationDays > 0
          ? req.body.durationDays
          : undefined;
      const transportation =
        typeof req.body?.transportation === 'string' ? req.body.transportation.trim() : '';
      const teamSize =
        typeof req.body?.teamSize === 'number' && req.body.teamSize > 0
          ? req.body.teamSize
          : undefined;
      const tone =
        req.body?.tone === 'corporate' || req.body?.tone === 'technical'
          ? req.body.tone
          : 'government';

      if (!purpose && destinations.length === 0 && !title) {
        return res.status(400).json({
          error:
            'សូមជ្រើសរើសខេត្តគោលដៅ ឬបញ្ចូលគោលបំណងនៃបេសកកម្មជាមុនសិន។',
        });
      }

      const client = getGeminiClient();

      const locationSummary =
        destinations.length > 0
          ? destinations
              .map((prov: string) => {
                const dists = Array.isArray(destinationDistricts[prov])
                  ? destinationDistricts[prov].filter(Boolean)
                  : [];
                return dists.length > 0 ? `${prov} (${dists.join(' / ')})` : prov;
              })
              .join(', ')
          : 'មិនទាន់កំណត់';

      const toneGuidance =
        tone === 'corporate'
          ? 'រចនាបទសាជីវកម្ម និងក្រុមហ៊ុនឯកជនផ្លូវការ (ច្បាស់លាស់ ប្រកបដោយវិជ្ជាជីវៈ និងផ្តោតលើលទ្ធផលអាជីវកម្ម)'
          : tone === 'technical'
          ? 'រចនាបទបច្ចេកទេស និងប្រតិបត្តិការទីវាលផ្លូវការ (ផ្តោតលើការត្រួតពិនិត្យបច្ចេកទេស ការដំឡើង ប្រព័ន្ធ និងដំណោះស្រាយ)'
          : 'រចនាបទលិខិតរដ្ឋបាលផ្លូវការរបស់ក្រសួង និងស្ថាប័នរដ្ឋកម្ពុជា (វាក្យសព្ទខ្ពង់ខ្ពស់ ត្រឹមត្រូវតាមទម្រង់លិខិតបញ្ជាបេសកកម្ម)';

      const systemInstruction = `You are a senior Cambodian administrative drafting expert specializing in official Khmer Mission Orders (លិខិតបញ្ជាបេសកកម្ម).
Generate exactly 3 distinct, high-quality formal Khmer objective drafts based on the destination(s), organization, and mission purpose.
Tone requirement: ${toneGuidance}.
Each option must differ meaningfully in focus:
1. "ស្តង់ដារផ្លូវការ / Formal Standard": crisp, authoritative administrative phrasing suitable for Article 2 (ប្រការ ២).
2. "ត្រួតពិនិត្យ និងតាមដាន / Supervisory & Audit": emphasizes inspection, verification, compliance, and field reporting.
3. "សហប្រតិបត្តិការ និងបណ្តុះបណ្តាល / Coordination & Capacity Building": emphasizes stakeholder coordination, coaching, and operational alignment.

Strict rules:
- Use formal, elevated Khmer administrative vocabulary (e.g., "ដើម្បីចុះពិនិត្យ តាមដាន និងវាយតម្លៃ...", "ក្នុងគោលបំណងពង្រឹងប្រសិទ្ធភាពការងារ...").
- Naturally incorporate the specific destination province/district names if provided.
- Never use casual spoken Khmer or slang.
- Return ONLY valid JSON matching the schema.`;

      const contents = `Draft 3 formal Khmer Mission Order objective options for:
- Organization / Ministry: ${organization || 'ស្ថាប័ន / ក្រុមហ៊ុន'}
- Department / Unit: ${subOrganization || 'នាយកដ្ឋានពាក់ព័ន្ធ'}
- Mission Title: ${title || 'មិនទាន់កំណត់'}
- Destination(s): ${locationSummary}
- Mission Purpose / Notes: ${purpose || 'ចុះបំពេញបេសកកម្មការងារតាមគោលដៅដែលបានកំណត់'}
- Duration: ${durationDays ? `${durationDays} ថ្ងៃ` : 'មិនទាន់កំណត់'}
- Transportation: ${transportation || 'មិនទាន់កំណត់'}
- Team Size: ${teamSize ? `${teamSize} នាក់` : 'មិនទាន់កំណត់'}`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          suggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                styleLabel: {
                  type: Type.STRING,
                  description: 'Short label describing the angle/style in Khmer and English.',
                },
                titleSuggestion: {
                  type: Type.STRING,
                  description: 'Concise formal Khmer mission title.',
                },
                objective: {
                  type: Type.STRING,
                  description: 'Formal Khmer mission objective suitable for Article 2 (ប្រការ ២).',
                },
                expectedOutcome: {
                  type: Type.STRING,
                  description: 'Formal Khmer expected outcomes of the mission.',
                },
              },
              required: ['styleLabel', 'titleSuggestion', 'objective', 'expectedOutcome'],
            },
          },
        },
        required: ['suggestions'],
      };

      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 350 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 700 },
      ];

      let response: Awaited<ReturnType<typeof client.models.generateContent>> | null = null;
      let lastError: any = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
        }
        try {
          response = await client.models.generateContent({
            model: attempt.model,
            contents,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            },
          });
          lastError = null;
          break;
        } catch (err: any) {
          lastError = err;
          if (!isTransientGeminiError(err)) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastError || new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const parsed = JSON.parse(rawText) as {
        suggestions?: Array<{
          styleLabel?: string;
          titleSuggestion?: string;
          objective?: string;
          expectedOutcome?: string;
        }>;
      };

      const cleanSuggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((s) => s && typeof s.objective === 'string' && s.objective.trim())
            .slice(0, 3)
            .map((s) => ({
              styleLabel:
                typeof s.styleLabel === 'string' && s.styleLabel.trim()
                  ? s.styleLabel.trim()
                  : 'សំណេរផ្លូវការ',
              titleSuggestion:
                typeof s.titleSuggestion === 'string' ? s.titleSuggestion.trim() : '',
              objective: s.objective!.trim(),
              expectedOutcome:
                typeof s.expectedOutcome === 'string' ? s.expectedOutcome.trim() : '',
            }))
        : [];

      if (cleanSuggestions.length === 0) {
        throw new Error('AI មិនបានបង្កើតសំណេរត្រឹមត្រូវទេ។ សូមព្យាយាមម្តងទៀត។');
      }

      res.json({ suggestions: cleanSuggestions });
    } catch (error: any) {
      console.error('Gemini suggest-objectives error:', error);
      const { status, message } = extractGeminiErrorMessage(error);
      res.status(status).json({ error: message });
    }
  });

  const VALID_EXPENSE_CATEGORIES = [
    'ហូបចុក',
    'កាហ្វេ & ភេសជ្ជៈ',
    'ស្នាក់នៅ',
    'ធ្វើដំណើរ',
    'ប្រេងឥន្ធនៈ',
    'ឧបករណ៍ & បច្ចេកទេស',
    'សម្ភារៈការិយាល័យ',
    'ទំនាក់ទំនង',
    'ជួសជុល & ថែទាំ',
    'ថ្លៃសេវា & រដ្ឋបាល',
    'ផ្ញើឥវ៉ាន់ & ដឹកជញ្ជូន',
    'ទទួលភ្ញៀវ & ប្រជុំ',
    'សុខភាព & ឱសថ',
    'ផ្សេងៗ',
  ] as const;

  const VALID_CATEGORY_SET = new Set<string>(VALID_EXPENSE_CATEGORIES);

  // API endpoint to automatically categorize a daily expense from its description using Gemini
  app.post('/api/ai/categorize-expense', async (req, res) => {
    try {
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

      if (!description) {
        return res.status(400).json({
          error: 'សូមបញ្ចូលបរិយាយការចំណាយជាមុនសិន។',
        });
      }

      const client = getGeminiClient();

      const systemInstruction = `You are an expense categorization assistant for a Cambodian mission & expense tracker.
Choose the single most accurate category from the allowed enum list:
- "ហូបចុក": food, meals, lunch, breakfast, dinner, restaurant, snacks, អាហារ, បាយ, ម្ហូប
- "កាហ្វេ & ភេសជ្ជៈ": coffee, cafe, tea, drinks, water, juice, កាហ្វេ, ភេសជ្ជៈ, ទឹកសុទ្ធ
- "ស្នាក់នៅ": hotel, guesthouse, lodging, room, accommodation, សណ្ឋាគារ, ផ្ទះសំណាក់
- "ធ្វើដំណើរ": bus, taxi, grab, passapp, tuk tuk, car rental, parking, toll, expressway, flight, ធ្វើដំណើរ, សំបុត្រឡាន
- "ប្រេងឥន្ធនៈ": fuel, gas, petrol, gasoline, diesel, សាំង, ម៉ាស៊ូត
- "ឧបករណ៍ & បច្ចេកទេស": hardware, router, access point, network, LAN, fiber, cable, tools, ឧបករណ៍, បច្ចេកទេស
- "សម្ភារៈការិយាល័យ": stationery, paper, A4, pen, print, copy, notebook, ក្រដាស, ប៊ិច, ព្រីន
- "ទំនាក់ទំនង": phone card, top-up, SIM, internet, 4G, Wi-Fi, telecom, កាតទូរស័ព្ទ, អ៊ីនធឺណិត
- "ជួសជុល & ថែទាំ": repair, maintenance, car wash, tire, oil change, servicing, លាងឡាន, ប៉ះកង់, ជួសជុល
- "ថ្លៃសេវា & រដ្ឋបាល": admin fee, bank fee, transfer fee, stamp, notary, សេវាធនាគារ, រដ្ឋបាល
- "ផ្ញើឥវ៉ាន់ & ដឹកជញ្ជូន": shipping, courier, parcel, delivery, J&T, Virak Buntham, ផ្ញើឥវ៉ាន់, ដឹកជញ្ជូន
- "ទទួលភ្ញៀវ & ប្រជុំ": hospitality, client meeting, reception, conference snacks, ទទួលភ្ញៀវ, ប្រជុំ
- "សុខភាព & ឱសថ": pharmacy, medicine, medical, clinic, mask, sanitizer, first aid, ថ្នាំពេទ្យ, សុខភាព
- "ផ្សេងៗ": anything else that does not clearly fit the categories above.
Return ONLY valid JSON matching the schema.`;

      const contents = `Classify this expense description (Khmer, English, or mixed) into the single best matching expense category:\n"${description}"`;
      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: [...VALID_EXPENSE_CATEGORIES],
            description: 'The exact Khmer category name from the allowed list.',
          },
        },
        required: ['category'],
      };

      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 350 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 700 },
      ];

      let response: Awaited<ReturnType<typeof client.models.generateContent>> | null = null;
      let lastError: any = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
        }
        try {
          response = await client.models.generateContent({
            model: attempt.model,
            contents,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            },
          });
          lastError = null;
          break;
        } catch (err: any) {
          lastError = err;
          if (!isTransientGeminiError(err)) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastError || new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const parsed = JSON.parse(rawText) as { category?: string };
      const category =
        parsed.category && VALID_CATEGORY_SET.has(parsed.category)
          ? parsed.category
          : 'ផ្សេងៗ';

      res.json({ category });
    } catch (error: any) {
      console.error('Gemini categorize-expense error:', error);
      const { status, message } = extractGeminiErrorMessage(error);
      res.status(status).json({ error: message });
    }
  });

  const VALID_PAYMENT_METHODS = [
    'សាច់ប្រាក់',
    'ABA / ធនាគារ',
    'SBI / ធនាគារ',
    'ថវិកាអង្គភាព',
    'ប័ណ្ណឥណទាន',
  ] as const;

  const VALID_PAYMENT_SET = new Set<string>(VALID_PAYMENT_METHODS);

  const ALLOWED_RECEIPT_MIME_TYPES = new Set<string>([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
  ]);

  // API endpoint to scan a receipt photo or bank transfer slip (ABA/SBI/etc.) using Gemini multimodal
  app.post('/api/ai/scan-receipt', async (req, res) => {
    try {
      let rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
      let mimeType =
        typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'image/jpeg';

      if (rawBase64.startsWith('data:')) {
        const match = rawBase64.match(/^data:([^;]+);base64,(.+)$/s);
        if (match) {
          mimeType = match[1].trim().toLowerCase();
          rawBase64 = match[2].trim();
        }
      }

      if (mimeType === 'image/jpg') {
        mimeType = 'image/jpeg';
      }

      if (!rawBase64 || !ALLOWED_RECEIPT_MIME_TYPES.has(mimeType)) {
        return res.status(400).json({
          error: 'សូមជ្រើសរើសរូបភាពវិក្កយបត្រត្រឹមត្រូវ (JPG, PNG, WEBP) ជាមុនសិន។',
        });
      }

      const client = getGeminiClient();

      const systemInstruction = `You are a financial receipt & bank transfer OCR extraction engine for a Cambodian Mission & Daily Expense system.
Analyze the uploaded receipt photo, invoice, or mobile banking payment screenshot (e.g. ABA, SBI Ly Hour, Wing, KHQR, Acleda, cash receipt, restaurant/hotel/fuel station bill).
Extract accurate values for:
- "description": concise Khmer (or Khmer+vendor name) summary of the expense item(s), e.g. "ចាក់សាំង - TotalEnergies", "អាហារថ្ងៃត្រង់ - ភោជនីយដ្ឋាន...", "បង់ប្រាក់កាហ្វេ".
- "category": the single best matching exact Khmer enum from the allowed categories list.
- "amount": numeric grand total paid (strip commas/symbols). Return 0 if unreadable.
- "currency": "រៀល" if total is KHR / ៛ / Riel, or "ដុល្លារ" if total is USD / $ / Dollar. (In Cambodia, amounts >= 1000 without decimal USD symbol are usually KHR unless clearly marked $).
- "date": transaction date strictly in "YYYY-MM-DD" format, or "" if not visible.
- "time": transaction time strictly in 24-hour "HH:mm" format, or "" if not visible.
- "paymentMethod": choose "ABA / ធនាគារ" if ABA Bank/KHQR slip, "SBI / ធនាគារ" if SBI Ly Hour slip, "ប័ណ្ណឥណទាន" if card/Visa/Mastercard slip, "ថវិកាអង្គភាព" if marked company petty cash/advance, otherwise "សាច់ប្រាក់".
- "location": shop/merchant/station/hotel name or street/city visible on receipt ("" if unknown).
- "receiptNote": invoice/receipt number, transaction ID / ref number, or short note ("" if none).
Return ONLY valid JSON matching the schema.`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [...VALID_EXPENSE_CATEGORIES],
          },
          amount: { type: Type.NUMBER },
          currency: {
            type: Type.STRING,
            enum: ['រៀល', 'ដុល្លារ'],
          },
          date: { type: Type.STRING },
          time: { type: Type.STRING },
          paymentMethod: {
            type: Type.STRING,
            enum: [...VALID_PAYMENT_METHODS],
          },
          location: { type: Type.STRING },
          receiptNote: { type: Type.STRING },
        },
        required: [
          'description',
          'category',
          'amount',
          'currency',
          'date',
          'time',
          'paymentMethod',
          'location',
          'receiptNote',
        ],
      };

      const contents = {
        parts: [
          {
            inlineData: {
              mimeType,
              data: rawBase64,
            },
          },
          {
            text: 'Extract the receipt or payment transfer details into the structured JSON schema.',
          },
        ],
      };

      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 350 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 700 },
      ];

      let response: Awaited<ReturnType<typeof client.models.generateContent>> | null = null;
      let lastError: any = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
        }
        try {
          response = await client.models.generateContent({
            model: attempt.model,
            contents,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            },
          });
          lastError = null;
          break;
        } catch (err: any) {
          lastError = err;
          if (!isTransientGeminiError(err)) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastError || new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('មិនទទួលបានការឆ្លើយតបពី AI ឡើយ។');
      }

      const parsed = JSON.parse(rawText) as {
        description?: string;
        category?: string;
        amount?: number;
        currency?: string;
        date?: string;
        time?: string;
        paymentMethod?: string;
        location?: string;
        receiptNote?: string;
      };

      const sanitizedDate =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim())
          ? parsed.date.trim()
          : '';
      const sanitizedTime =
        typeof parsed.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.time.trim())
          ? parsed.time.trim()
          : '';
      const sanitizedAmount =
        typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount >= 0
          ? parsed.amount
          : 0;

      res.json({
        description: typeof parsed.description === 'string' ? parsed.description.trim() : '',
        category:
          parsed.category && VALID_CATEGORY_SET.has(parsed.category) ? parsed.category : 'ផ្សេងៗ',
        amount: sanitizedAmount,
        currency: parsed.currency === 'ដុល្លារ' ? 'ដុល្លារ' : 'រៀល',
        date: sanitizedDate,
        time: sanitizedTime,
        paymentMethod:
          parsed.paymentMethod && VALID_PAYMENT_SET.has(parsed.paymentMethod)
            ? parsed.paymentMethod
            : 'សាច់ប្រាក់',
        location: typeof parsed.location === 'string' ? parsed.location.trim() : '',
        receiptNote: typeof parsed.receiptNote === 'string' ? parsed.receiptNote.trim() : '',
      });
    } catch (error: any) {
      console.error('Gemini scan-receipt error:', error);
      const { status, message } = extractGeminiErrorMessage(error);
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // GitHub OAuth Integration & Private Gist Backup API
  // =========================================================================
  interface GitHubUserProfile {
    id: number;
    login: string;
    name: string | null;
    avatar_url: string;
    html_url: string;
  }

  interface GitHubSession {
    accessToken: string;
    user: GitHubUserProfile;
    expiresAt: number;
  }

  interface PendingOAuthState {
    expiresAt: number;
  }

  interface PendingSessionClaim {
    sessionToken: string;
    expiresAt: number;
  }

  const GITHUB_BACKUP_FILENAME = 'cambodia-mission-expense-backup.json';
  const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
  const CLAIM_CODE_TTL_MS = 60 * 1000; // 60 seconds
  const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

  const pendingOAuthStates = new Map<string, PendingOAuthState>();
  const pendingSessionClaims = new Map<string, PendingSessionClaim>();
  const githubSessions = new Map<string, GitHubSession>();

  const pruneExpiredGitHubMaps = () => {
    const now = Date.now();
    for (const [k, v] of pendingOAuthStates.entries()) {
      if (v.expiresAt <= now) pendingOAuthStates.delete(k);
    }
    for (const [k, v] of pendingSessionClaims.entries()) {
      if (v.expiresAt <= now) pendingSessionClaims.delete(k);
    }
    for (const [k, v] of githubSessions.entries()) {
      if (v.expiresAt <= now) githubSessions.delete(k);
    }
  };

  const escapeHtmlServer = (val: string): string =>
    val
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const getAppBaseUrl = (req: express.Request): string => {
    const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && envUrl !== 'MY_APP_URL') {
      return envUrl;
    }
    const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const proto = req.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
    return `${proto}://${host}`;
  };

  const getGitHubRedirectUri = (req: express.Request): string =>
    `${getAppBaseUrl(req)}/auth/callback`;

  const parseCookies = (cookieHeader?: string): Record<string, string> => {
    const result: Record<string, string> = {};
    if (!cookieHeader) return result;
    for (const pair of cookieHeader.split(';')) {
      const idx = pair.indexOf('=');
      if (idx <= 0) continue;
      const key = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (key) result[key] = decodeURIComponent(value);
    }
    return result;
  };

  const setGitHubSessionCookie = (res: express.Response, token: string) => {
    res.setHeader(
      'Set-Cookie',
      `gh_sid=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${Math.floor(
        SESSION_TTL_MS / 1000
      )}`
    );
  };

  const clearGitHubSessionCookie = (res: express.Response) => {
    res.setHeader(
      'Set-Cookie',
      'gh_sid=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    );
  };

  const resolveGitHubAuthSession = (
    req: express.Request
  ): { sessionToken: string; session: GitHubSession; authSource: 'bearer' | 'cookie' } | null => {
    pruneExpiredGitHubMaps();
    const authHeader = req.get('authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      const bearerToken = authHeader.slice(7).trim();
      const found = githubSessions.get(bearerToken);
      if (found && found.expiresAt > Date.now()) {
        return { sessionToken: bearerToken, session: found, authSource: 'bearer' };
      }
    }
    const cookies = parseCookies(req.get('cookie'));
    const cookieToken = cookies.gh_sid;
    if (cookieToken) {
      const found = githubSessions.get(cookieToken);
      if (found && found.expiresAt > Date.now()) {
        return { sessionToken: cookieToken, session: found, authSource: 'cookie' };
      }
    }
    return null;
  };

  const verifyCookieMutationOrigin = (req: express.Request): boolean => {
    if (req.get('x-requested-with') === 'XMLHttpRequest') return true;
    const originHeader = req.get('origin');
    const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').toLowerCase();
    if (!originHeader || !expectedHost) return false;
    try {
      const parsed = new URL(originHeader);
      return parsed.host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  };

  app.get('/api/github/status', (req, res) => {
    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
    res.json({
      configured: Boolean(clientId && clientSecret),
      callbackUrl: getGitHubRedirectUri(req),
    });
  });

  app.get('/api/github/auth-url', (req, res) => {
    pruneExpiredGitHubMaps();
    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();

    if (!clientId || !clientSecret) {
      return res.status(503).json({
        error:
          'GitHub OAuth is not configured yet. Please add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in AI Studio Settings > Secrets.',
        callbackUrl: getGitHubRedirectUri(req),
      });
    }

    const state = crypto.randomBytes(24).toString('hex');
    pendingOAuthStates.set(state, { expiresAt: Date.now() + OAUTH_STATE_TTL_MS });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getGitHubRedirectUri(req),
      scope: 'read:user gist',
      state,
    });

    res.json({
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    });
  });

  const handleGitHubOAuthCallback = async (req: express.Request, res: express.Response) => {
    pruneExpiredGitHubMaps();
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';

    const renderCallbackResult = (success: boolean, message: string, claimCode?: string) => {
      const payloadJson = JSON.stringify(
        success && claimCode
          ? { type: 'GITHUB_OAUTH_SUCCESS', claimCode }
          : { type: 'GITHUB_OAUTH_ERROR', error: message }
      );
      res.status(success ? 200 : 400).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>GitHub Connection</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background:#0b0f17; color:#e2e8f0; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:24px; text-align:center; }
    .card { max-width:420px; background:#141a26; border:1px solid rgba(255,255,255,0.12); border-radius:16px; padding:24px; }
    h2 { margin:0 0 8px; font-size:18px; color:${success ? '#34d399' : '#f87171'}; }
    p { margin:0; font-size:13px; color:#94a3b8; line-height:1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h2>${success ? 'GitHub Connected' : 'GitHub Connection Failed'}</h2>
    <p>${escapeHtmlServer(message)}</p>
  </div>
  <script>
    (function () {
      var data = ${payloadJson};
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(data, '*');
        setTimeout(function () { window.close(); }, 350);
      }
    })();
  </script>
</body>
</html>`);
    };

    if (oauthError) {
      return renderCallbackResult(false, `GitHub authorization was cancelled (${oauthError}).`);
    }

    if (!code || !state || !pendingOAuthStates.has(state)) {
      return renderCallbackResult(false, 'Invalid or expired OAuth state. Please try connecting again.');
    }
    pendingOAuthStates.delete(state);

    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      return renderCallbackResult(false, 'Server GitHub OAuth credentials are missing.');
    }

    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'cambodia-mission-expense-app',
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: getGitHubRedirectUri(req),
          state,
        }),
      });

      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        return renderCallbackResult(
          false,
          tokenJson.error_description || tokenJson.error || 'Could not exchange authorization code.'
        );
      }

      const userRes = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cambodia-mission-expense-app',
        },
      });

      if (!userRes.ok) {
        return renderCallbackResult(false, 'Connected to GitHub, but failed to load profile info.');
      }

      const ghUser = (await userRes.json()) as GitHubUserProfile;
      const sessionToken = crypto.randomBytes(32).toString('hex');
      const claimCode = crypto.randomBytes(24).toString('hex');

      githubSessions.set(sessionToken, {
        accessToken: tokenJson.access_token,
        user: {
          id: ghUser.id,
          login: ghUser.login,
          name: ghUser.name,
          avatar_url: ghUser.avatar_url,
          html_url: ghUser.html_url,
        },
        expiresAt: Date.now() + SESSION_TTL_MS,
      });
      pendingSessionClaims.set(claimCode, {
        sessionToken,
        expiresAt: Date.now() + CLAIM_CODE_TTL_MS,
      });

      setGitHubSessionCookie(res, sessionToken);
      return renderCallbackResult(
        true,
        `Connected as @${ghUser.login}. This window will close automatically.`,
        claimCode
      );
    } catch (err) {
      console.error('GitHub OAuth callback error:', err);
      return renderCallbackResult(false, 'Unexpected error completing GitHub sign-in.');
    }
  };

  app.get(['/auth/callback', '/auth/callback/'], (req, res) => {
    void handleGitHubOAuthCallback(req, res);
  });

  app.post('/api/github/session/claim', (req, res) => {
    pruneExpiredGitHubMaps();
    const claimCode = typeof req.body?.claimCode === 'string' ? req.body.claimCode.trim() : '';
    if (!claimCode) {
      return res.status(400).json({ error: 'Missing claimCode' });
    }
    const pending = pendingSessionClaims.get(claimCode);
    pendingSessionClaims.delete(claimCode);
    if (!pending || pending.expiresAt <= Date.now()) {
      return res.status(401).json({ error: 'Expired or invalid OAuth claim code' });
    }
    const session = githubSessions.get(pending.sessionToken);
    if (!session || session.expiresAt <= Date.now()) {
      return res.status(401).json({ error: 'GitHub session expired' });
    }
    setGitHubSessionCookie(res, pending.sessionToken);
    res.json({
      sessionToken: pending.sessionToken,
      user: session.user,
    });
  });

  app.get('/api/github/me', (req, res) => {
    const resolved = resolveGitHubAuthSession(req);
    if (!resolved) {
      return res.json({ connected: false, user: null });
    }
    res.json({
      connected: true,
      sessionToken: resolved.sessionToken,
      user: resolved.session.user,
    });
  });

  app.post('/api/github/disconnect', (req, res) => {
    const resolved = resolveGitHubAuthSession(req);
    if (resolved) {
      if (resolved.authSource === 'cookie' && !verifyCookieMutationOrigin(req)) {
        return res.status(403).json({ error: 'Invalid request origin' });
      }
      githubSessions.delete(resolved.sessionToken);
    }
    clearGitHubSessionCookie(res);
    res.json({ disconnected: true });
  });

  const GIST_ID_REGEX = /^[a-f0-9]{10,64}$/i;

  app.get('/api/github/backups', async (req, res) => {
    const resolved = resolveGitHubAuthSession(req);
    if (!resolved) {
      return res.status(401).json({ error: 'Not connected to GitHub' });
    }

    try {
      const ghRes = await fetch('https://api.github.com/gists?per_page=30', {
        headers: {
          Authorization: `Bearer ${resolved.session.accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cambodia-mission-expense-app',
        },
      });
      if (!ghRes.ok) {
        if (ghRes.status === 401) {
          githubSessions.delete(resolved.sessionToken);
          return res.status(401).json({ error: 'GitHub token expired, please reconnect.' });
        }
        return res.status(ghRes.status).json({ error: 'Failed to load GitHub backup Gists.' });
      }
      const gists = (await ghRes.json()) as Array<{
        id: string;
        description: string | null;
        updated_at: string;
        html_url: string;
        public: boolean;
        files?: Record<string, { filename?: string; size?: number }>;
      }>;

      const backups = gists
        .filter((g) => g.files && Boolean(g.files[GITHUB_BACKUP_FILENAME]))
        .map((g) => ({
          id: g.id,
          description: g.description || 'Mission & Expense Backup',
          updatedAt: g.updated_at,
          htmlUrl: g.html_url,
          isPublic: g.public,
        }));

      res.json({ backups });
    } catch (err) {
      console.error('GitHub list backups error:', err);
      res.status(500).json({ error: 'Failed to reach GitHub API.' });
    }
  });

  app.post('/api/github/backups', async (req, res) => {
    const resolved = resolveGitHubAuthSession(req);
    if (!resolved) {
      return res.status(401).json({ error: 'Not connected to GitHub' });
    }
    if (resolved.authSource === 'cookie' && !verifyCookieMutationOrigin(req)) {
      return res.status(403).json({ error: 'Invalid request origin' });
    }

    const { missions, dailyExpenses, settings, gistId, description } = req.body || {};
    if (!Array.isArray(missions) || !Array.isArray(dailyExpenses)) {
      return res.status(400).json({ error: 'Invalid backup payload: missions and dailyExpenses arrays are required.' });
    }

    const targetGistId = typeof gistId === 'string' && gistId.trim() ? gistId.trim() : undefined;
    if (targetGistId && !GIST_ID_REGEX.test(targetGistId)) {
      return res.status(400).json({ error: 'Invalid GitHub Gist ID.' });
    }

    const cleanDescription =
      typeof description === 'string' && description.trim()
        ? description.trim().slice(0, 140)
        : `Cambodia Mission & Expense Backup (${missions.length} missions, ${dailyExpenses.length} expenses)`;

    const contentPayload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'Cambodia Mission Order & Expense System',
        settings: settings && typeof settings === 'object' ? settings : undefined,
        missions,
        dailyExpenses,
      },
      null,
      2
    );

    try {
      const apiUrl = targetGistId
        ? `https://api.github.com/gists/${targetGistId}`
        : 'https://api.github.com/gists';
      const ghRes = await fetch(apiUrl, {
        method: targetGistId ? 'PATCH' : 'POST',
        headers: {
          Authorization: `Bearer ${resolved.session.accessToken}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'cambodia-mission-expense-app',
        },
        body: JSON.stringify({
          description: cleanDescription,
          ...(targetGistId ? {} : { public: false }),
          files: {
            [GITHUB_BACKUP_FILENAME]: {
              content: contentPayload,
            },
          },
        }),
      });

      if (!ghRes.ok) {
        return res.status(ghRes.status).json({ error: 'Failed to save backup to GitHub Gist.' });
      }

      const saved = (await ghRes.json()) as {
        id: string;
        description: string | null;
        updated_at: string;
        html_url: string;
        public: boolean;
      };

      res.json({
        backup: {
          id: saved.id,
          description: saved.description || cleanDescription,
          updatedAt: saved.updated_at,
          htmlUrl: saved.html_url,
          isPublic: saved.public,
        },
      });
    } catch (err) {
      console.error('GitHub save backup error:', err);
      res.status(500).json({ error: 'Failed to upload backup to GitHub.' });
    }
  });

  app.get('/api/github/backups/:gistId', async (req, res) => {
    const resolved = resolveGitHubAuthSession(req);
    if (!resolved) {
      return res.status(401).json({ error: 'Not connected to GitHub' });
    }

    const gistId = (req.params.gistId || '').trim();
    if (!GIST_ID_REGEX.test(gistId)) {
      return res.status(400).json({ error: 'Invalid GitHub Gist ID.' });
    }

    try {
      const ghRes = await fetch(`https://api.github.com/gists/${gistId}`, {
        headers: {
          Authorization: `Bearer ${resolved.session.accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cambodia-mission-expense-app',
        },
      });
      if (!ghRes.ok) {
        return res.status(ghRes.status).json({ error: 'Failed to fetch GitHub Gist.' });
      }
      const gist = (await ghRes.json()) as {
        files?: Record<string, { content?: string; raw_url?: string }>;
      };
      const fileEntry = gist.files?.[GITHUB_BACKUP_FILENAME];
      if (!fileEntry || typeof fileEntry.content !== 'string') {
        return res.status(404).json({ error: 'Backup JSON file not found in this Gist.' });
      }

      const parsed = JSON.parse(fileEntry.content) as {
        missions?: unknown;
        dailyExpenses?: unknown;
        settings?: unknown;
      };
      if (!Array.isArray(parsed.missions) || !Array.isArray(parsed.dailyExpenses)) {
        return res.status(422).json({ error: 'Invalid backup data inside GitHub Gist.' });
      }

      res.json({
        missions: parsed.missions,
        dailyExpenses: parsed.dailyExpenses,
        settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : undefined,
      });
    } catch (err) {
      console.error('GitHub restore backup error:', err);
      res.status(500).json({ error: 'Failed to restore backup from GitHub.' });
    }
  });

  // Vite development or production serving
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) return next();
          const code = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR disabled via DISABLE_HMR=true */'
            )
            .replace(
              'throw new Error("send was called before connect");',
              'return;'
            )
            .replace(
              'throw new Error("invoke was called before connect");',
              'return;'
            );
          res.setHeader('Content-Type', 'application/javascript');
          res.setHeader('Cache-Control', 'no-cache');
          res.send(code);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // Serve index.html for all other routing requests (SPA fallback)
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
