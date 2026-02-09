import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { TYPESENSE_COLLECTION, typesense } from '@/lib/typesense';

type ChatRequest = {
  question?: string;
  messages?: { role: 'user' | 'assistant' | 'system'; content: string }[];
};

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const STOPWORDS = new Set([
  'what',
  'is',
  'are',
  'the',
  'a',
  'an',
  'how',
  'to',
  'does',
  'do',
  'of',
  'in',
  'on',
  'for',
  'with',
  'explain',
  'tell',
  'about',
  'me',
  'please',
]);

function normalizeQuery(input: string) {
  const cleaned = input
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token && !STOPWORDS.has(token));

  return cleaned.join(' ').trim();
}

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: 'Missing OPENAI_API_KEY.' }, { status: 500 });
  }

  const body = (await request.json()) as ChatRequest;
  const lastMessage = body.messages?.at(-1)?.content;
  const question = body.question?.trim() || lastMessage?.trim();

  if (!question) {
    return NextResponse.json({ error: 'Missing question.' }, { status: 400 });
  }

  const searchQuery = normalizeQuery(question) || question;

  const searchResults = await typesense.collections(TYPESENSE_COLLECTION).documents().search({
    q: searchQuery,
    query_by: 'title,content,hierarchy.lvl0,hierarchy.lvl1,hierarchy.lvl2',
    query_by_weights: '6,4,2,3,1',
    sort_by: '_text_match:desc',
    per_page: 8,
    prioritize_exact_match: true,
  });

  const hits = searchResults.hits ?? [];
  const sources = hits.map((hit) => {
    const doc = hit.document as Record<string, unknown>;
    return {
      title: doc.title as string | undefined,
      url: doc.url as string | undefined,
      section: doc['hierarchy.lvl1'] as string | undefined,
    };
  });

  const context = hits
    .map((hit, index) => {
      const doc = hit.document as Record<string, unknown>;
      const title = doc.title ?? 'Untitled';
      const url = doc.url ?? '';
      const content = doc.content ?? '';
      return `Source ${index + 1}: ${title}\nURL: ${url}\nContent: ${content}`;
    })
    .join('\n\n');

  const completion = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content:
          'You are a documentation assistant. Answer using only the provided sources. If the answer is not in the sources, say you do not know. Provide concise answers and cite sources with URLs.',
      },
      {
        role: 'user',
        content: `Question: ${question}\n\nSources:\n${context}`,
      },
    ],
    temperature: 0.2,
  });

  const answer = completion.choices[0]?.message?.content ?? 'No answer.';

  return NextResponse.json({ answer, sources });
}
