/**
 * One-page, single-column, ATS-friendly resume PDF (pdfkit, standard Helvetica — text is selectable/parsable).
 * No tables or images in body text. Every link is clickable.
 * One-page guarantee: each block is measured with heightOfString before drawing; blocks that would overflow are skipped.
 */
const PDFDocument = require('pdfkit');

const PAGE = { size: 'A4', margin: 44 };

/** Standard PDF fonts (WinAnsi) cannot draw emoji/CJK -> they turn into garbage like "Ø=Ý". Keep Latin-1 + common punctuation only. */
function pdfSafe(text) {
  return String(text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2022\u2026]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Deep-clean every string in the resume data before drawing. */
const safeData = (v) => (typeof v === 'string' ? pdfSafe(v) : Array.isArray(v) ? v.map(safeData) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /url|link/i.test(k) ? x : safeData(x)])) : v);
const COLORS = { text: '#111827', muted: '#4B5563', rule: '#D1D5DB', accent: '#1F2937' };

function buildResume(raw, stream) {
  const data = safeData(raw);
  const doc = new PDFDocument({ size: PAGE.size, margins: { top: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin, right: PAGE.margin }, info: { Title: `${data.name} — Resume`, Author: data.name, Subject: 'Resume', Creator: 'FolioForge' } });
  doc.pipe(stream);

  const width = doc.page.width - PAGE.margin * 2;
  const bottom = doc.page.height - PAGE.margin - 14; // leave room for footer
  const fits = (h) => doc.y + h <= bottom;

  // ---- Header ----
  doc.font('Helvetica-Bold').fontSize(22).fillColor(COLORS.text).text(data.name || data.githubUsername, { width });
  if (data.headline) doc.font('Helvetica').fontSize(11).fillColor(COLORS.muted).text(data.headline, { width });
  doc.moveDown(0.3);

  const contacts = [
    data.email && { label: data.email, link: `mailto:${data.email}` },
    data.githubUrl && { label: data.githubUrl.replace(/^https?:\/\//, ''), link: data.githubUrl },
    data.website && { label: data.website.replace(/^https?:\/\//, '').replace(/\/$/, ''), link: data.website },
    data.portfolioUrl && { label: data.portfolioUrl.replace(/^https?:\/\//, ''), link: data.portfolioUrl },
    data.location && { label: data.location },
  ].filter(Boolean);
  doc.fontSize(9.5);
  contacts.forEach((c, i) => {
    const last = i === contacts.length - 1;
    doc.fillColor(c.link ? '#1D4ED8' : COLORS.muted).text(c.label, { link: c.link || null, underline: false, continued: !last });
    if (!last) doc.fillColor(COLORS.muted).text('  |  ', { continued: true, link: null });
  });

  const section = (title) => {
    if (!fits(40)) return false;
    doc.moveDown(0.7);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS.accent).text(title.toUpperCase(), { characterSpacing: 0.8 });
    const y = doc.y + 2;
    doc.moveTo(PAGE.margin, y).lineTo(PAGE.margin + width, y).lineWidth(0.6).strokeColor(COLORS.rule).stroke();
    doc.y = y + 5;
    return true;
  };

  const para = (text, opts = {}) => {
    doc.font(opts.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(opts.size || 9.8);
    const h = doc.heightOfString(text, { width });
    if (!fits(h)) return false;
    doc.fillColor(opts.color || COLORS.text).text(text, { width, link: opts.link || null, lineGap: 1.2 });
    return true;
  };

  // ---- Summary ----
  if (data.bio && section('Summary')) para(data.bio);

  // ---- Skills ----
  const skillsSection = data.sections.find((s) => s.type === 'SKILLS');
  const skills = [
    ...data.languages.filter((l) => l.name !== 'Other').map((l) => l.name),
    ...(skillsSection?.items || []).map((i) => i.title).filter(Boolean),
  ];
  const uniqSkills = [...new Set(skills)].slice(0, 18);
  if (uniqSkills.length && section('Skills')) para(uniqSkills.join(' · '));

  // ---- Projects ----
  const projects = [...data.featured, ...data.otherProjects].slice(0, 5);
  if (projects.length && section('Projects')) {
    for (const p of projects) {
      doc.font('Helvetica-Bold').fontSize(10.5);
      const descH = doc.font('Helvetica').fontSize(9.6).heightOfString(p.description || ' ', { width });
      if (!fits(descH + 30)) break;
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.text).text(p.title, { continued: !!(p.liveUrl || p.repoUrl) });
      if (p.liveUrl) doc.font('Helvetica').fontSize(9).fillColor('#1D4ED8').text('   Live', { link: p.liveUrl, continued: !!p.repoUrl });
      if (p.repoUrl) doc.font('Helvetica').fontSize(9).fillColor('#1D4ED8').text('   Code', { link: p.repoUrl });
      if (p.description) doc.font('Helvetica').fontSize(9.6).fillColor(COLORS.text).text(p.description, { width, lineGap: 1 });
      if (p.tags?.length) doc.font('Helvetica-Oblique').fontSize(8.8).fillColor(COLORS.muted).text(p.tags.join(', '), { width });
      doc.moveDown(0.35);
    }
  }

  // ---- Private projects (opt-in, names only) ----
  const priv = (data.privateProjects || []).slice(0, 6);
  if (priv.length && section('Private projects')) {
    para(priv.map((x) => (x.language ? `${x.title} (${x.language})` : x.title)).join(' · '));
    para('Private repositories — code available on request.', { size: 8.6, color: COLORS.muted });
  }

  // ---- Experience / Education / Achievements ----
  const order = [['EXPERIENCE', 'Experience'], ['EDUCATION', 'Education'], ['ACHIEVEMENT', 'Achievements']];
  for (const [type, label] of order) {
    const s = data.sections.find((x) => x.type === type);
    if (!s?.items?.length) continue;
    if (!section(s.title || label)) break;
    for (const it of s.items.slice(0, 4)) {
      const line = [it.title, it.subtitle].filter(Boolean).join(' — ');
      const ok = para(`${line}${it.period ? `   (${it.period})` : ''}`, { bold: true, size: 10, link: it.url || null });
      if (!ok) break;
      if (it.description && !para(it.description, { size: 9.4, color: COLORS.muted })) break;
      doc.moveDown(0.2);
    }
  }

  // ---- Footer (fixed position, still page 1) ----
  doc.page.margins.bottom = 0; // writing inside the bottom margin must not trigger a page break
  doc.font('Helvetica').fontSize(7.5).fillColor('#9CA3AF')
    .text('Generated from public GitHub data with FolioForge', PAGE.margin, doc.page.height - PAGE.margin, { width, align: 'center', lineBreak: false });

  doc.end();
  return doc;
}

module.exports = { buildResume, pdfSafe };
