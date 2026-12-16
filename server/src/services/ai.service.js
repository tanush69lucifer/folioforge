/**
 * AI content service — designed to NEVER fail a generation.
 * Chain: Gemini (JSON mode) -> Groq (JSON mode) -> built-in local writer -> GitHub description.
 * Every provider's output is validated with Zod; invalid JSON is retried once, then the next provider is tried.
 * Validation is per-project: one bad item falls back alone instead of discarding the whole batch.
 */
const fs = require('fs');
const path = require('path');
const { z } = require('zod');
const env = require('../config/env');
const { cleanText, decodeEntities } = require('../utils/sanitize');

const PROMPT_DIR = path.resolve(__dirname, '../../prompts');
const loadPrompt = (f) => fs.readFileSync(path.join(PROMPT_DIR, f), 'utf8');

const projectSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(10).max(220),
  tags: z.array(z.string().min(1).max(30)).min(1).max(5),
});
const batchSchema = z.object({
  headline: z.string().min(5).max(90),
  bio: z.string().min(20).max(420),
  projects: z.array(z.unknown()),
});

const README_IN_PROMPT = 1500; // per project in the batch prompt (always <= 6000 rule)

// ---------------- Providers ----------------
async function callGemini(prompt) {
  // Key in the x-goog-api-key header (required for new "AQ." AI Studio keys, works for "AIza" keys too).
  // Thinking is switched off: this is short copywriting, and "thinking" models otherwise take 30-60 s.
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`;
  const send = (generationConfig) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig }),
      signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
    });
  const base = { responseMimeType: 'application/json', temperature: 0.4 };
  let res = await send({ ...base, thinkingConfig: { thinkingBudget: 0 } });
  if (res.status === 400) res = await send(base); // model does not accept a thinking budget -> plain request
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const j = await res.json();
  return {
    text: j.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text).join('') || '',
    tokens: j.usageMetadata?.totalTokenCount || 0,
  };
}

async function callGroq(prompt) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model: env.GROQ_MODEL,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You write concise developer portfolio copy and reply with JSON only.' },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`groq ${res.status}`);
  const j = await res.json();
  return { text: j.choices?.[0]?.message?.content || '', tokens: j.usage?.total_tokens || 0 };
}

function providers() {
  const list = [];
  if (env.GEMINI_API_KEY) list.push({ name: 'gemini', call: callGemini });
  if (env.GROQ_API_KEY) list.push({ name: 'groq', call: callGroq });
  return list;
}

// ---------------- Prompt ----------------
function buildPrompt(profile, projects, languages) {
  const input = {
    developer: {
      name: profile.name,
      githubBio: cleanText(profile.bio, 300),
      location: profile.location,
      company: profile.company,
      topLanguages: Object.keys(languages || {}).filter((l) => l !== 'Other').slice(0, 5),
    },
    projects: projects.map((p) => ({
      name: p.name,
      githubDescription: cleanText(p.description, 300),
      topics: p.topics,
      language: p.language,
      stars: p.stars,
      readme: stripMarkdown(p.readmeExcerpt || '').slice(0, README_IN_PROMPT),
    })),
  };
  return `${loadPrompt('describe-project.md')}\n\n${loadPrompt('write-bio.md')}\n\nINPUT:\n${JSON.stringify(input)}`;
}

function parseJSON(text) {
  const t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  return JSON.parse(t);
}

// ---------------- Local writer (offline, deterministic) ----------------
const KNOWN_TECH = [
  ['react', 'React'], ['next.js', 'Next.js'], ['nextjs', 'Next.js'], ['vue', 'Vue'], ['angular', 'Angular'], ['svelte', 'Svelte'],
  ['node', 'Node.js'], ['express', 'Express'], ['mongodb', 'MongoDB'], ['mongoose', 'MongoDB'], ['postgres', 'PostgreSQL'],
  ['mysql', 'MySQL'], ['redis', 'Redis'], ['firebase', 'Firebase'], ['tailwind', 'Tailwind CSS'], ['docker', 'Docker'],
  ['kubernetes', 'Kubernetes'], ['flask', 'Flask'], ['django', 'Django'], ['fastapi', 'FastAPI'], ['tensorflow', 'TensorFlow'],
  ['pytorch', 'PyTorch'], ['opencv', 'OpenCV'], ['scikit', 'scikit-learn'], ['pandas', 'Pandas'], ['arduino', 'Arduino'],
  ['graphql', 'GraphQL'], ['socket.io', 'Socket.io'], ['typescript', 'TypeScript'], ['spring', 'Spring Boot'], ['flutter', 'Flutter'],
  ['android', 'Android'], ['kotlin', 'Kotlin'], ['aws', 'AWS'], ['openai', 'OpenAI'], ['gemini', 'Gemini'], ['langchain', 'LangChain'],
];

function stripMarkdown(md) {
  return decodeEntities(String(md))
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)|!\[img\]/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_>|~]/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

const humanize = (name) =>
  String(name).replace(/[-_.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b\w/g, (c) => c.toUpperCase()).trim();

function truncateWords(s, max) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : cut.length).replace(/[,;:\-–]$/, '')}…`;
}

const isMostlyNonLatin = (s) => {
  const letters = (s.match(/\p{L}/gu) || []).length;
  const latin = (s.match(/[A-Za-z]/g) || []).length;
  return letters > 40 && latin / letters < 0.6;
};

function localDescribe(p) {
  const readme = p.readmeExcerpt || '';
  const nonEnglish = isMostlyNonLatin(readme);
  let description = '';
  if (readme && !nonEnglish) {
    const paras = stripMarkdown(readme).split(/\n\s*\n/).map((x) => x.replace(/\s+/g, ' ').trim());
    description = paras.find((x) => x.length > 50 && /[a-z]{3}/.test(x) && !/^(table of contents|license|install)/i.test(x)) || '';
  }
  if (!description && p.description && !isMostlyNonLatin(p.description)) description = cleanText(p.description, 300);
  const lowConfidence = !readme || nonEnglish || !description;
  if (!description) {
    const topicBit = (p.topics || []).slice(0, 3).join(', ');
    description = `${humanize(p.name)} — a ${p.language || 'software'} project${topicBit ? ` exploring ${topicBit}` : ''}.`;
  }
  description = truncateWords(cleanText(description, 400), 200);
  if (description.length < 10) description = `${humanize(p.name)} — a ${p.language || 'software'} project.`;

  const hay = `${readme} ${(p.topics || []).join(' ')} ${p.name}`.toLowerCase();
  const tags = [];
  const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9+#]/g, '');
  const add = (t) => t && !tags.some((x) => norm(x) === norm(t)) && tags.length < 5 && tags.push(t);
  add(p.language);
  KNOWN_TECH.forEach(([k, v]) => hay.includes(k) && add(v));
  (p.topics || []).forEach((t) => add(humanize(t)));
  if (!tags.length) add('Software');
  return { name: p.name, description, tags, source: 'local', lowConfidence };
}

const NOT_A_ROLE = new Set(['Other', 'Jupyter Notebook', 'HTML', 'CSS', 'SCSS', 'Shell', 'Dockerfile', 'Makefile', 'Batchfile', 'PowerShell', 'TeX', 'Markdown']);
const NOTEBOOK_AS = { 'Jupyter Notebook': 'Python' };

function localBio(profile, languages, projects) {
  const langs = [...new Set(Object.keys(languages || {}).filter((l) => l !== 'Other').map((l) => NOTEBOOK_AS[l] || l))].slice(0, 3);
  const name = profile.name || profile.login;
  const main = Object.keys(languages || {}).map((l) => NOTEBOOK_AS[l] || l).find((l) => !NOT_A_ROLE.has(l)) || 'Software';
  const headline = truncateWords(`${main} developer${profile.company ? ` at ${cleanText(profile.company, 40).replace(/^@/, '')}` : ''} building things that ship`, 80);
  const lines = [
    profile.bio ? cleanText(profile.bio, 160) : `I'm ${name}, a developer${profile.location ? ` based in ${cleanText(profile.location, 40)}` : ''}.`,
    langs.length ? `I work mostly with ${langs.join(', ')} across ${profile.publicRepos || projects.length} public repositories.` : `I build and share projects in the open on GitHub.`,
    projects[0] ? `Recently I've been building ${humanize(projects[0].name)}${projects[1] ? ` and ${humanize(projects[1].name)}` : ''}.` : `I'm always building something new.`,
  ];
  return { headline, bio: truncateWords(lines.join(' '), 400) };
}

// ---------------- Public API ----------------
/**
 * Generate headline, bio and per-project description+tags.
 * @returns {Promise<{ headline, bio, projects: Record<string,{description,tags,source,lowConfidence}>, provider, tokens, aiPending }>}
 */
async function generateContent({ profile, projects, languages }) {
  const local = Object.fromEntries(projects.map((p) => [p.name, localDescribe(p)]));
  const localB = localBio(profile, languages, projects);
  const result = { ...localB, projects: { ...local }, provider: 'local', tokens: 0, aiPending: false };
  const chain = providers();
  if (!chain.length || !projects.length) {
    result.aiPending = chain.length === 0 ? false : result.aiPending;
    return result;
  }

  const prompt = buildPrompt(profile, projects, languages);
  for (const provider of chain) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const { text, tokens } = await provider.call(prompt);
        const parsed = batchSchema.parse(parseJSON(text));
        result.tokens += tokens;
        result.provider = provider.name;
        result.headline = cleanText(parsed.headline, 90);
        result.bio = cleanText(parsed.bio, 420);
        let good = 0;
        for (const item of parsed.projects) {
          const v = projectSchema.safeParse(item);
          if (v.success && local[v.data.name]) {
            result.projects[v.data.name] = {
              description: cleanText(v.data.description, 220),
              tags: v.data.tags.map((t) => cleanText(t, 30)).filter(Boolean).slice(0, 5),
              source: provider.name,
              lowConfidence: local[v.data.name].lowConfidence,
            };
            good += 1;
          }
        }
        if (good > 0) return result;
        throw new Error('no valid projects in AI output');
      } catch (e) {
        console.warn(`[ai] ${provider.name} attempt ${attempt} failed: ${e.message}`);
      }
    }
  }
  result.aiPending = true; // providers configured but all failed -> UI shows "AI descriptions pending — retry"
  return result;
}

module.exports = { generateContent, localDescribe, localBio, stripMarkdown, projectSchema };
