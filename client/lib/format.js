export const timeAgo = (date) => {
  if (!date) return 'never';
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
};

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

export const LANG_COLORS = {
  JavaScript: '#F1E05A', TypeScript: '#3178C6', Python: '#3572A5', Java: '#B07219', Go: '#00ADD8', Rust: '#DEA584',
  'C++': '#F34B7D', C: '#555555', HTML: '#E34C26', CSS: '#563D7C', Shell: '#89E051', Kotlin: '#A97BFF', Dart: '#00B4AB',
  'Jupyter Notebook': '#DA5B0B', HCL: '#844FBA', Ruby: '#701516', PHP: '#4F5D95', Swift: '#F05138', Other: '#8B949E',
};
const FALLBACK = ['#818CF8', '#A3E635', '#F472B6', '#38BDF8', '#FBBF24', '#34D399', '#F87171'];
export const langColor = (name, i = 0) => LANG_COLORS[name] || FALLBACK[i % FALLBACK.length];

export const STEP_LABELS = {
  FETCH_PROFILE: 'Fetching profile',
  FETCH_REPOS: 'Fetching repositories',
  FETCH_READMES: 'Reading READMEs',
  CONTRIBUTIONS: 'Loading contribution graph',
  SCORE: 'Scoring & picking featured repos',
  AI_DESCRIBE: 'Writing descriptions with AI',
  BUILD_PORTFOLIO: 'Building portfolio',
};
