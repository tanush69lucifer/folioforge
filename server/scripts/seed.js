/**
 * Seed script — realistic demo data, works fully offline (no GitHub/AI calls).
 *   1 admin, 3 creators with PUBLISHED portfolios (Minimal / Bento / Terminal), 1 creator with no portfolio,
 *   analytics events, generation logs and quota samples so every dashboard has data.
 * Usage: npm run seed   (wipes and re-creates demo data)
 */
const bcrypt = require('bcryptjs');
const { User, Portfolio, Template, Event, Generation, ApiQuota, Snapshot } = require('../src/models');
const score = require('../src/services/score.service');
const { localDescribe } = require('../src/services/ai.service');
const { visitorHash } = require('../src/utils/crypto');

const DAY = 86400000;
const ago = (d) => new Date(Date.now() - d * DAY);

const TEMPLATES = [
  { key: 'minimal', name: 'Minimal', description: 'White space, serif headings, editorial calm.', thumbnail: '/templates/minimal.svg' },
  { key: 'bento', name: 'Bento', description: 'Grid cards, gradients and bold stats.', thumbnail: '/templates/bento.svg' },
  { key: 'terminal', name: 'Terminal', description: 'Monospace, typed hero, hacker green.', thumbnail: '/templates/terminal.svg' },
];

const readme = (title, body, extra = '') => `# ${title}\n\n${body}\n\n![screenshot](https://example.com/s.png)\n\n## Features\n- Fast\n- Tested\n\n## Installation\n\`\`\`\nnpm install\nnpm run dev\n\`\`\`\n${extra}`;

const PEOPLE = [
  {
    user: { name: 'Aarav Mehta', email: 'aarav@demo.com' },
    login: 'demo-aarav', template: 'minimal', accent: '#4F46E5', mode: 'light', font: 'classic',
    profile: { name: 'Aarav Mehta', bio: 'Full-stack developer who loves clean APIs and calm UIs.', location: 'Bengaluru, India', company: '@openlearn', blog: 'aarav.dev', followers: 312 },
    repos: [
      ['chat-app', 40, 12, 'JavaScript', ['react', 'socket-io', 'nodejs'], 'https://chat-app.vercel.app', readme('Chat App', 'Real-time chat application with rooms, typing indicators and message persistence built on Socket.io, Express and MongoDB. Supports 500+ concurrent users in load tests.')],
      ['dsa-notes', 15, 95, 'C++', [], '', '# DSA notes\nShort notes.'],
      ['invoice-ai', 28, 20, 'TypeScript', ['nextjs', 'openai'], 'https://invoice-ai.app', readme('Invoice AI', 'Extracts line items from PDF invoices with OCR and an LLM, then exports clean CSVs for accountants. Built with Next.js, Tesseract and OpenAI.')],
      ['weather-cli', 9, 160, 'Go', ['cli'], '', readme('weather-cli', 'A tiny terminal weather client with caching, colour output and offline mode written in Go.')],
      ['portfolio-v1', 3, 400, 'HTML', [], '', ''],
      ['ml-crop-yield', 21, 45, 'Python', ['machine-learning', 'pandas'], '', readme('Crop Yield Prediction', 'Predicts district-level crop yields from rainfall and soil data using gradient boosting; 0.89 R² on held-out seasons. Includes a Flask dashboard.')],
      ['react', 0, 700, 'JavaScript', [], '', '', true],
      ['expense-tracker', 12, 60, 'JavaScript', ['mern'], 'https://spendwise.netlify.app', readme('Spendwise', 'MERN expense tracker with category budgets, monthly charts and CSV import.')],
    ],
    sections: [
      { type: 'EXPERIENCE', title: 'Experience', items: [{ title: 'SDE Intern', subtitle: 'OpenLearn', period: 'May–Jul 2026', description: 'Built the course search service (Node, Elastic) used by 40k learners.', url: '' }] },
      { type: 'EDUCATION', title: 'Education', items: [{ title: 'B.Tech Computer Science', subtitle: 'GLA University', period: '2024–2028', description: '', url: '' }] },
      { type: 'ACHIEVEMENT', title: 'Achievements', items: [{ title: 'Winner — Build with Bharat 2.0', subtitle: 'National hackathon', period: '2026', description: '', url: '' }] },
      { type: 'SKILLS', title: 'Skills', items: [{ title: 'Docker' }, { title: 'Redis' }, { title: 'System design' }] },
    ],
  },
  {
    user: { name: 'Meera Iyer', email: 'meera@demo.com' },
    login: 'demo-meera', template: 'bento', accent: '#A3E635', mode: 'dark', font: 'modern',
    profile: { name: 'Meera Iyer', bio: 'ML engineer. Computer vision, edge devices and good coffee.', location: 'Pune, India', company: '', blog: '', followers: 1204 },
    repos: [
      ['vision-attendance', 88, 8, 'Python', ['opencv', 'face-recognition', 'flask'], 'https://attend.vision', readme('Vision Attendance', 'Contactless classroom attendance using face recognition on a Raspberry Pi; 97% accuracy across 60 students with a Flask admin panel.')],
      ['edge-yolo', 45, 30, 'C++', ['yolo', 'tensorrt'], '', readme('Edge YOLO', 'Optimised YOLOv8 inference for Jetson Nano with TensorRT, reaching 42 FPS at 640px.')],
      ['nlp-sentiment-hindi', 19, 70, 'Python', ['nlp', 'pytorch'], '', '# हिंदी भावना विश्लेषण\n\nयह परियोजना हिंदी ट्वीट्स के लिए भावना विश्लेषण मॉडल है। इसमें डेटा सफाई, प्रशिक्षण और मूल्यांकन शामिल हैं।'],
      ['kaggle-notebooks', 7, 200, 'Jupyter Notebook', [], '', ''],
      ['gesture-mouse', 33, 15, 'Python', ['mediapipe', 'opencv'], '', readme('Gesture Mouse', 'Control your cursor with hand gestures using MediaPipe hand landmarks and OpenCV, with pinch-to-click.')],
      ['ocr-receipts', 14, 120, 'Python', ['tesseract'], '', readme('Receipt OCR', 'Parses grocery receipts with Tesseract OCR and regex post-processing into structured JSON.')],
    ],
    sections: [
      { type: 'EXPERIENCE', title: 'Experience', items: [{ title: 'ML Research Intern', subtitle: 'IISc Vision Lab', period: '2025', description: 'Worked on low-light object detection.', url: '' }] },
      { type: 'EDUCATION', title: 'Education', items: [{ title: 'B.Tech AI & DS', subtitle: 'COEP', period: '2023–2027', description: '', url: '' }] },
    ],
  },
  {
    user: { name: 'Kabir Singh', email: 'kabir@demo.com' },
    login: 'demo-kabir', template: 'terminal', accent: '#22C55E', mode: 'dark', font: 'mono',
    profile: { name: 'Kabir Singh', bio: 'Systems & backend. Rust, Go, distributed things.', location: 'Delhi, India', company: '@infra-labs', blog: 'kabir.sh', followers: 540 },
    repos: [
      ['raft-kv', 120, 5, 'Go', ['raft', 'distributed-systems'], '', readme('raft-kv', 'A fault-tolerant key-value store implementing the Raft consensus algorithm with snapshotting and linearizable reads. Passes Jepsen-style partition tests.')],
      ['rusty-http', 64, 25, 'Rust', ['http', 'async'], 'https://docs.rs/rusty-http', readme('rusty-http', 'Minimal async HTTP/1.1 server in Rust on Tokio with routing, middleware and zero-copy parsing.')],
      ['dotfiles', 22, 10, 'Shell', ['neovim'], '', '# dotfiles\nMy configs.'],
      ['url-shortener', 17, 90, 'TypeScript', ['redis', 'express'], 'https://sho.rt', readme('Shorty', 'URL shortener with Redis caching, rate limiting and click analytics; handles 3k req/s on a single node.')],
      ['leetcode', 5, 300, 'Java', [], '', ''],
      ['k8s-playground', 11, 140, 'HCL', ['kubernetes', 'terraform'], '', readme('k8s playground', 'Terraform + Helm setup for a three-node k3s cluster with observability (Prometheus, Grafana).')],
      ['archived-bot', 30, 500, 'Python', [], '', '', false, true],
    ],
    sections: [
      { type: 'EXPERIENCE', title: 'Experience', items: [{ title: 'Backend Intern', subtitle: 'Infra Labs', period: '2026', description: 'Cut p99 latency of the billing API by 38% with connection pooling.', url: '' }] },
      { type: 'EDUCATION', title: 'Education', items: [{ title: 'B.Tech CSE', subtitle: 'DTU', period: '2023–2027', description: '', url: '' }] },
      { type: 'LINKS', title: 'Links', items: [{ title: 'Blog', url: 'https://kabir.sh' }] },
    ],
  },
];

function contributions(seedNum) {
  const weeks = [];
  for (let w = 52; w >= 0; w -= 1) {
    const days = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(Date.now() - (w * 7 + (6 - d)) * DAY);
      const r = Math.abs(Math.sin(seedNum * 97 + w * 13 + d * 7));
      days.push({ date: date.toISOString().slice(0, 10), count: r > 0.55 ? Math.floor(r * 12) : 0 });
    }
    weeks.push(days);
  }
  return { total: weeks.flat().reduce((s, x) => s + x.count, 0), weeks };
}

function buildRepos(person, idx) {
  return person.repos.map(([name, stars, daysAgo, language, topics, homepage, readmeText, isFork = false, archived = false], i) => ({
    id: 1000 * (idx + 1) + i,
    name,
    fullName: `${person.login}/${name}`,
    description: '',
    homepage,
    htmlUrl: `https://github.com/${person.login}/${name}`,
    stars,
    forks: Math.floor(stars / 5),
    language,
    topics,
    isFork,
    archived,
    size: readmeText ? 800 + i * 120 : 40,
    pushedAt: ago(daysAgo),
    readmeExcerpt: readmeText,
    etag: '',
  }));
}

async function seed({ silent = false } = {}) {
  const log = (...a) => !silent && console.log(...a);
  await Promise.all([User.deleteMany({}), Portfolio.deleteMany({}), Template.deleteMany({}), Event.deleteMany({}), Generation.deleteMany({}), ApiQuota.deleteMany({}), Snapshot.deleteMany({})]);
  await Template.insertMany(TEMPLATES);

  const pw = async (p) => bcrypt.hash(p, 10);
  await User.create({ name: 'Platform Admin', email: 'admin@demo.com', passwordHash: await pw('Admin@123'), role: 'ADMIN' });
  await User.create({ name: 'New Creator', email: 'new@demo.com', passwordHash: await pw('Creator@123'), role: 'CREATOR' });

  for (const [idx, person] of PEOPLE.entries()) {
    const user = await User.create({ ...person.user, passwordHash: await pw('Creator@123'), role: 'CREATOR', githubUsername: person.login });
    const repos = buildRepos(person, idx);
    const { ranked, featured } = score.rankRepos(repos);
    const featuredIds = new Set(featured.map((f) => f.id));
    const profile = { login: person.login, avatarUrl: '', htmlUrl: `https://github.com/${person.login}`, twitter: '', publicRepos: repos.length, ...person.profile };
    const languages = score.aggregateLanguages(repos);
    const projects = ranked.map((r, i) => {
      const d = localDescribe(r);
      return {
        repoId: r.id, title: r.name, description: { value: d.description, isEdited: false }, tags: d.tags,
        liveUrl: r.homepage, repoUrl: r.htmlUrl, language: r.language, stars: r.stars,
        visible: true, featured: featuredIds.has(r.id), order: i, score: r.score, aiSource: 'local', lowConfidence: d.lowConfidence,
      };
    });
    // One manual edit + one custom project to demonstrate sync safety
    projects[0].description = { value: `${projects[0].description.value.replace(/…$/, '')}`.slice(0, 200), isEdited: true };
    projects.push({ repoId: null, title: 'College Fest App', description: { value: 'Event app for 3,000 attendees with schedules, QR passes and live announcements (private repo).', isEdited: true }, tags: ['Flutter', 'Firebase'], liveUrl: '', repoUrl: '', visible: true, featured: false, order: projects.length, score: 0, aiSource: 'manual' });

    const snap = await Snapshot.create({ githubUsername: person.login, profile, repos, languages, contributions: contributions(idx + 1), fetchedAt: new Date(), expiresAt: new Date(Date.now() + 24 * 3600 * 1000) });
    const portfolio = await Portfolio.create({
      ownerId: user._id,
      githubUsername: person.login,
      slug: person.login.replace('demo-', ''),
      status: 'PUBLISHED',
      name: { value: profile.name, isEdited: false },
      headline: { value: `${Object.keys(languages)[0] || 'Software'} developer building things that ship`, isEdited: false },
      bio: { value: `${profile.bio} Based in ${profile.location}. I build and ship projects in the open — here are the ones I'm proudest of.`, isEdited: false },
      email: person.user.email,
      location: profile.location,
      github: { profile, languages, contributions: snap.contributions },
      projects,
      sections: person.sections,
      templateId: person.template,
      theme: { accent: person.accent, mode: person.mode, fontPair: person.font },
      snapshotId: snap._id,
      lastSyncedAt: ago(1),
      publishedAt: ago(14),
    });

    // Analytics: 30 days of views, downloads and project clicks
    const events = [];
    const refs = ['direct', 'linkedin.com', 'github.com', 'twitter.com', 'wa.me'];
    for (let d = 29; d >= 0; d -= 1) {
      const day = new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
      const views = 3 + Math.floor(Math.abs(Math.sin(d + idx)) * 14);
      for (let v = 0; v < views; v += 1) {
        events.push({ portfolioId: portfolio._id, type: 'VIEW', visitorHash: visitorHash(`10.0.${d}.${v}`, 'seed', day), day, referrer: refs[(v + d) % refs.length], at: new Date(Date.now() - d * DAY) });
      }
      if (d % 3 === 0) events.push({ portfolioId: portfolio._id, type: 'RESUME_DOWNLOAD', visitorHash: visitorHash(`10.1.${d}`, 'seed', day), day, at: new Date(Date.now() - d * DAY) });
      const proj = portfolio.projects[d % 4];
      events.push({ portfolioId: portfolio._id, type: 'PROJECT_CLICK', projectId: String(proj._id), visitorHash: visitorHash(`10.2.${d}`, 'seed', day), day, at: new Date(Date.now() - d * DAY) });
    }
    await Event.insertMany(events);

    await Generation.create([
      { userId: user._id, username: person.login, kind: 'GENERATE', status: 'DONE', githubCalls: 9 + idx, cacheHits: 0, aiTokens: 2400, aiProvider: 'gemini', portfolioId: portfolio._id, steps: [{ step: 'FETCH_PROFILE', status: 'done', ms: 412 }, { step: 'FETCH_REPOS', status: 'done', ms: 380, count: repos.length }, { step: 'FETCH_READMES', status: 'done', ms: 1200, count: 6 }, { step: 'AI_DESCRIBE', status: 'done', ms: 3100 }, { step: 'BUILD_PORTFOLIO', status: 'done', ms: 40 }], startedAt: ago(14), finishedAt: ago(14) },
      { userId: user._id, username: person.login, kind: 'GENERATE', status: 'DONE', githubCalls: 0, cacheHits: 1, aiTokens: 0, aiProvider: 'local', portfolioId: portfolio._id, startedAt: ago(13), finishedAt: ago(13) },
    ]);
    log(`  seeded ${person.user.email} -> /u/${portfolio.slug} (${person.template})`);
  }

  await Generation.create({ username: 'ghost-user-404', kind: 'PREVIEW', status: 'FAILED', error: { code: 'GITHUB_USER_NOT_FOUND', message: "No GitHub user 'ghost-user-404'" }, startedAt: ago(2), finishedAt: ago(2) });
  const quota = [];
  for (let h = 24; h >= 0; h -= 0.5) quota.push({ tokenType: 'APP', remaining: 5000 - Math.floor((24 - h) * 7) % 400, limit: 5000, resetAt: new Date(Date.now() + 3600000), sampledAt: new Date(Date.now() - h * 3600000) });
  await ApiQuota.insertMany(quota);

  log('  seed complete: admin@demo.com / Admin@123 · aarav|meera|kabir@demo.com / Creator@123 · new@demo.com / Creator@123');
}

module.exports = { seed, TEMPLATES };

if (require.main === module) {
  const { connectDB, disconnectDB } = require('../src/config/db');
  connectDB()
    .then(() => seed())
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
