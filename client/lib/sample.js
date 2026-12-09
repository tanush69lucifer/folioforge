/** Demo PortfolioData used for template thumbnails and the template gallery. */
const weeks = Array.from({ length: 53 }, (_, w) =>
  Array.from({ length: 7 }, (_, d) => ({ date: `2026-w${w}-d${d}`, count: Math.abs(Math.sin(w * 1.7 + d)) > 0.55 ? Math.floor(Math.abs(Math.sin(w + d)) * 10) : 0 }))
);

export const SAMPLE = {
  slug: 'aman-codes',
  name: 'Aman Verma',
  headline: 'Full-stack developer crafting fast, accessible web apps',
  bio: 'I build products end-to-end with React, Node and a soft spot for good DX. Currently shipping real-time tools and tinkering with LLMs. Based in Bengaluru.',
  avatarUrl: '',
  location: 'Bengaluru, India',
  email: 'aman@example.com',
  githubUsername: 'aman-codes',
  githubUrl: 'https://github.com',
  website: '',
  followers: 214,
  publicRepos: 34,
  featured: [
    { id: '1', title: 'chat-app', description: 'Real-time chat with rooms, typing indicators and persistence on Socket.io + MongoDB, load-tested to 500 users.', tags: ['React', 'Socket.io', 'MongoDB'], liveUrl: 'https://example.com', repoUrl: 'https://github.com', language: 'JavaScript', stars: 40, featured: true },
    { id: '2', title: 'invoice-ai', description: 'Extracts line items from PDF invoices with OCR + LLM and exports clean CSVs for accountants.', tags: ['Next.js', 'OpenAI'], liveUrl: '', repoUrl: 'https://github.com', language: 'TypeScript', stars: 28, featured: true },
    { id: '3', title: 'crop-yield-ml', description: 'Predicts district crop yields from rainfall and soil data with gradient boosting (R² 0.89).', tags: ['Python', 'Pandas'], liveUrl: '', repoUrl: 'https://github.com', language: 'Python', stars: 21, featured: true },
    { id: '4', title: 'weather-cli', description: 'Tiny terminal weather client with caching, colour output and offline mode.', tags: ['Go', 'CLI'], liveUrl: '', repoUrl: 'https://github.com', language: 'Go', stars: 9, featured: true },
  ],
  otherProjects: [{ id: '5', title: 'dsa-notes', description: 'Notes and solutions.', tags: [], liveUrl: '', repoUrl: 'https://github.com', language: 'C++', stars: 15 }],
  languages: [{ name: 'JavaScript', pct: 41 }, { name: 'TypeScript', pct: 24 }, { name: 'Python', pct: 18 }, { name: 'Go', pct: 9 }, { name: 'Other', pct: 8 }],
  contributions: { total: 812, weeks },
  sections: [{ type: 'EXPERIENCE', title: 'Experience', items: [{ title: 'SDE Intern', subtitle: 'Acme', period: '2026', description: 'Built search.' }] }],
  templateId: 'bento',
  theme: { accent: '#4F46E5', mode: 'dark', fontPair: 'modern' },
};

export const TEMPLATE_INFO = [
  { key: 'minimal', name: 'Minimal', blurb: 'Editorial calm — serif headings, white space, hairlines.', theme: { accent: '#4F46E5', mode: 'light', fontPair: 'classic' } },
  { key: 'bento', name: 'Bento', blurb: 'Grid cards, gradients and bold stats.', theme: { accent: '#A3E635', mode: 'dark', fontPair: 'modern' } },
  { key: 'terminal', name: 'Terminal', blurb: 'Monospace shell session with a typed hero.', theme: { accent: '#22C55E', mode: 'dark', fontPair: 'mono' } },
];
