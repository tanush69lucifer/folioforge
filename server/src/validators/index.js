const { z } = require('zod');

const githubUsername = z
  .string({ required_error: 'GitHub username is required' })
  .trim()
  .min(1, 'GitHub username is required')
  .max(39, 'GitHub usernames are at most 39 characters')
  .regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/, 'Not a valid GitHub username');

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password needs a letter')
  .regex(/[0-9]/, 'Password needs a number');

const register = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password,
});

const login = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const usernameBody = z.object({ username: githubUsername });

const url = z.string().trim().max(300).refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'Must start with http:// or https://');
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Accent must be a hex colour like #4F46E5');

const projectInput = z.object({
  _id: z.string().optional(),
  repoId: z.number().nullable().optional(),
  title: z.string().trim().min(1, 'Project title is required').max(100),
  description: z.string().trim().max(400).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(8).optional(),
  liveUrl: url.optional(),
  repoUrl: url.optional(),
  image: url.optional(),
  visible: z.boolean().optional(),
  featured: z.boolean().optional(),
  order: z.number().int().min(0).max(1000).optional(),
});

const sectionInput = z.object({
  type: z.enum(['EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT', 'SKILLS', 'LINKS']),
  title: z.string().trim().max(60).optional(),
  items: z
    .array(
      z.object({
        title: z.string().trim().max(120).default(''),
        subtitle: z.string().trim().max(120).default(''),
        period: z.string().trim().max(40).default(''),
        description: z.string().trim().max(400).default(''),
        url: url.default(''),
      })
    )
    .max(20),
});

const updatePortfolio = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    headline: z.string().trim().max(120).optional(),
    bio: z.string().trim().max(600).optional(),
    email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).optional(),
    location: z.string().trim().max(80).optional(),
    projects: z.array(projectInput).max(120).optional(),
    sections: z.array(sectionInput).max(10).optional(),
    templateId: z.string().trim().max(30).optional(),
    theme: z
      .object({
        accent: hex.optional(),
        mode: z.enum(['light', 'dark']).optional(),
        fontPair: z.enum(['modern', 'classic', 'mono']).optional(),
      })
      .optional(),
  })
  .strict();

const publish = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{3,30}$/, 'Slug must be 3–30 characters: lowercase letters, numbers and dashes')
    .optional(),
});

const trackEvent = z.object({
  type: z.enum(['VIEW', 'RESUME_DOWNLOAD', 'PROJECT_CLICK']),
  projectId: z.string().max(60).optional(),
  referrer: z.string().max(300).optional(),
});

const takedown = z.object({
  action: z.enum(['TAKE_DOWN', 'RESTORE']),
  reason: z.string().trim().max(300).optional(),
}).refine((v) => v.action === 'RESTORE' || (v.reason && v.reason.length >= 5), { message: 'A reason (min 5 chars) is required to take down', path: ['reason'] });

const userAdmin = z.object({ isActive: z.boolean() });
const privateSelect = z.object({
  repoIds: z.array(z.number().int().positive()).max(30, 'Pick at most 30 private repos'),
  showStats: z.boolean().default(true),
}).strict();
const templateAdmin = z.object({ isActive: z.boolean() });

module.exports = { register, login, usernameBody, updatePortfolio, publish, trackEvent, takedown, userAdmin, templateAdmin, githubUsername, privateSelect };
