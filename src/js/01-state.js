  const API = window.PluginAPI;
  const INBOX_ID = 'INBOX_PROJECT';
  const LEGACY_KEY = 'goals-calendar-v1';
  const DEF_SET = {
    dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1,
    lastReviewDay: '', lastCloseDay: '', firstTask: null, reviewNotes: {},
    reminders: { on: true, morning: '09:00', evening: '20:00' },
    nonGoalIds: {}, dayLimitOverride: null, calDefaultMode: 'auto', goalsCompact: false,
    defaultEstMin: 30, useRealEst: false, peakFocus: 'morning',
    streakShieldsPerMonth: 2, shieldDays: {},
    lastCheckInDay: '', postponeCounts: {},
    themeMode: 'auto', accent: '',
    habits: [], habitLog: {},
  };
  const GOAL_ICONS = ['', '🎯', '🇪🇸', '💼', '🎓', '📚', '💪', '🚀', '💻', '🧠', '✨', '💰'];
  const GOAL_MODES = { '': 'Standard goal', job: 'Job search pipeline', exam: 'Exam readiness', lang: 'Language / skill split' };
  const JOB_STAGES = [
    { k: 'applied', label: 'Applied' },
    { k: 'reply', label: 'Reply' },
    { k: 'interview', label: 'Interview' },
    { k: 'offer', label: 'Offer' },
    { k: 'closed', label: 'Closed / No' },
  ];
  const DEF_LANG_SKILLS = ['Speaking', 'Listening', 'Grammar', 'Reading'];
  const ENERGY_LABEL = { high: 'Deep focus', med: 'Normal', low: 'Low energy' };
  const PEAK_ORDER = {
    morning: [{ slot: 'morning', k: 'high', label: 'Morning · Peak focus' }, { slot: 'afternoon', k: 'med', label: 'Afternoon · Any energy' }, { slot: 'evening', k: 'low', label: 'Evening · Low energy' }],
    afternoon: [{ slot: 'morning', k: 'med', label: 'Morning · Any energy' }, { slot: 'afternoon', k: 'high', label: 'Afternoon · Peak focus' }, { slot: 'evening', k: 'low', label: 'Evening · Low energy' }],
    evening: [{ slot: 'morning', k: 'med', label: 'Morning · Any energy' }, { slot: 'afternoon', k: 'low', label: 'Afternoon · Low energy' }, { slot: 'evening', k: 'high', label: 'Evening · Peak focus' }],
  };
  const COLORS = ['#e91e63', '#f44336', '#ff9800', '#4caf50', '#009688', '#2196f3', '#3f51b5', '#9c27b0'];
  const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const ICONS = {"sun":"<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/>","target":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/>","calendar":"<rect x=\"3\" y=\"4\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M16 2v4M8 2v4M3 10h18\"/>","chart":"<path d=\"M3 3v18h18\"/><path d=\"M7 15l4-4 3 3 5-6\"/>","sliders":"<path d=\"M4 6h8M16 6h4M4 12h2M10 12h10M4 18h10M18 18h2\"/><circle cx=\"14\" cy=\"6\" r=\"2\"/><circle cx=\"8\" cy=\"12\" r=\"2\"/><circle cx=\"16\" cy=\"18\" r=\"2\"/>","plus":"<path d=\"M12 5v14M5 12h14\"/>","play":"<path d=\"M8 5l11 7-11 7z\"/>","clock":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>","flag":"<path d=\"M5 21V4h12l-2 4 2 4H5\"/>","alert":"<path d=\"M12 3l10 18H2z\"/><path d=\"M12 10v4M12 17.5v.5\"/>","sparkles":"<path d=\"M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z\"/><path d=\"M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z\"/>","trophy":"<path d=\"M8 4h8v5a4 4 0 0 1-8 0z\"/><path d=\"M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6\"/>","list":"<path d=\"M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01\"/>","repeat":"<path d=\"M17 2l4 4-4 4\"/><path d=\"M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4\"/><path d=\"M21 13v2a3 3 0 0 1-3 3H3\"/>","left":"<path d=\"M15 5l-7 7 7 7\"/>","right":"<path d=\"M9 5l7 7-7 7\"/>","back":"<path d=\"M19 12H5M11 6l-6 6 6 6\"/>","inbox":"<path d=\"M3 13l3-8h12l3 8v6H3z\"/><path d=\"M3 13h5l1 3h6l1-3h5\"/>","x":"<path d=\"M6 6l12 12M18 6L6 18\"/>","milestone":"<path d=\"M12 3l9 9-9 9-9-9z\"/>","check":"<path d=\"M5 12l5 5 9-10\"/>","download":"<path d=\"M12 3v12M7 10l5 5 5-5M4 20h16\"/>","upload":"<path d=\"M12 15V3M7 8l5-5 5 5M4 20h16\"/>","shield":"<path d=\"M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z\"/><path d=\"M9 12l2 2 4-4\"/>","lock":"<rect x=\"5\" y=\"11\" width=\"14\" height=\"10\" rx=\"2\"/><path d=\"M8 11V7a4 4 0 0 1 8 0v4\"/>","help":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9a2.5 2.5 0 0 1 4.8.8c0 1.7-2.3 2.1-2.3 3.7M12 17.2v.4\"/>","bolt":"<path d=\"M13 2L4 14h7l-1 8 9-12h-7l1-8z\"/>","search":"<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3\"/>","cloud":"<path d=\"M18 10h-1.3A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z\"/>","link":"<path d=\"M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7\"/><path d=\"M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7\"/>","flame":"<path d=\"M12 2c1 4-2 6-2 10a4 4 0 0 0 8 0c0-4-3-6-2-9 2 1 5 4 5 9a9 9 0 1 1-18 0c0-4 3-7 5-8-1 2 0 4 2 5 0-3 2-5 2-7z\"/>","volume":"<path d=\"M11 5L6 9H2v6h4l5 4V5z\"/><path d=\"M15.5 8.5a5 5 0 0 1 0 7\"/><path d=\"M19 5a10 10 0 0 1 0 14\"/>","book":"<path d=\"M4 19.5A2.5 2.5 0 0 1 6.5 17H20\"/><path d=\"M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z\"/>"};
  function ic(n) { return '<svg class="ic' + (n === 'play' ? ' solid' : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>'; }
  function resolveProjectId(res) { if (typeof res === 'string' && res.trim()) return res.trim(); if (res && typeof res === 'object' && typeof res.id === 'string' && res.id.trim()) return res.id.trim(); return ''; }
  async function copyText(text, fallbackEl) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
    }
    try {
      const el = fallbackEl || document.createElement('textarea');
      if (!fallbackEl) { el.value = text; el.style.cssText = 'position:fixed;opacity:0;left:-9999px'; document.body.appendChild(el); }
      el.focus(); el.select();
      const ok = !!(document.execCommand && document.execCommand('copy'));
      if (!fallbackEl) document.body.removeChild(el);
      return ok;
    } catch (e2) { return false; }
  }
  function ring(pct, color, size) {
    size = size || 54; const r = (size - 8) / 2, c = 2 * Math.PI * r, m = size / 2;
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true" style="flex:none">' +
      '<circle cx="' + m + '" cy="' + m + '" r="' + r + '" fill="none" stroke="var(--track)" stroke-width="6"/>' +
      '<circle cx="' + m + '" cy="' + m + '" r="' + r + '" fill="none" stroke="' + h(color) + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + (c * pct / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + m + ' ' + m + ')"/>' +
      '<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" class="ring-t">' + pct + '%</text></svg>';
  }

  const S = {
    tab: 'today', loading: true, error: null,
    tasks: [], archived: [], projects: [], repeatCfgs: [],
    idx: {}, leaves: {}, units: [], unitsBy: {}, unitById: {},
    goals: {}, broken: {}, set: Object.assign({}, DEF_SET), dataOk: false, archOk: false, archAt: 0,
    today: localDay(new Date()), dayDiff: 0,
    openGoalId: null, catFilter: '', goalSort: 'attention', calMode: null, calAnchor: null, sideFilter: '', reviewAnchor: null, yearAnchor: null, planMonth: null, heatGoal: '',
    sig: '',
  };

  // ---------- helpers ----------
  function pad(n) { return String(n).padStart(2, '0'); }
  function localDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { const d = parseDay(s); d.setDate(d.getDate() + n); return localDay(d); }
  function diffDays(a, b) { return Math.round((parseDay(b) - parseDay(a)) / 86400000); }
  function fmtDay(s, o) { return parseDay(s).toLocaleDateString(undefined, o || { weekday: 'short', month: 'short', day: 'numeric' }); }
  function wkStart(s) { const d = parseDay(s); d.setDate(d.getDate() - ((d.getDay() - S.set.weekStart + 7) % 7)); return localDay(d); }
  function weekRange(s) { const a = wkStart(s); return [a, addDays(a, 6)]; }
  function logicalDay(ts) { return localDay(new Date(ts - (S.dayDiff || 0))); }
  function validDay(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && +v.slice(0, 4) >= 2000 && +v.slice(0, 4) <= 2100; }
  function fmtMin(m) { m = Math.round(m); if (m <= 0) return '0m'; const hh = Math.floor(m / 60), r = m % 60; return hh ? hh + 'h' + (r ? ' ' + r + 'm' : '') : r + 'm'; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function errMsg(e) { return e && e.message ? e.message : String(e); }
  function narrow() { return !!(window.matchMedia && window.matchMedia('(max-width: 800px)').matches); }
  function textOn(c) {
    const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(c || '').trim());
    if (!m) return '#fff';
    let x = m[1]; if (x.length === 3) x = x.split('').map(ch => ch + ch).join('');
    const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin(parseInt(x.slice(0, 2), 16)) + 0.7152 * lin(parseInt(x.slice(2, 4), 16)) + 0.0722 * lin(parseInt(x.slice(4, 6), 16));
    return L > 0.4 ? '#000' : '#fff';
  }
  function chipStyle(pid) { const c = pid ? colorOf(pid) : '#757575'; return '--gc:' + h(c) + ';--ct:' + textOn(c); }
