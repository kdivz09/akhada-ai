// Loads the 3D coach's form tips (coach-tips.json, the one file to review) and,
// for the current language, their translations (coach-tips-i18n.json).
// The server speaks the same tips (POST /api/tip), so the two never drift apart.
(() => {
  const T = (window.AkhadaCoachTips = window.AkhadaCoachTips || {});
  let i18n = {};
  const load = (url) => fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));

  // English text for a tip id, or its translation in the app's language
  T.text = (id, english) => {
    const lang = typeof state !== "undefined" ? state.language : "en-IN";
    return (lang !== "en-IN" && i18n[lang]?.[id]) || english;
  };
  T.ready = Promise.all([load("/static/coach-tips.json"), load("/static/coach-tips-i18n.json")]).then(([tips, tr]) => {
    i18n = tr || {};
    for (const [move, t] of Object.entries(tips)) {
      if (move.startsWith("_")) continue;
      const m = t.mistake;
      T[move] = {
        tips: t.tips || [],
        mistake: m && {
          ...m,
          // the wrong version of the end pose: the listed joints moved
          pose: (end) => ({ ...end, ...(m.pose || {}) }),
        },
        gentler: (t.gentler || []).map((g) => ({ ...g, when: new RegExp(g.when, "i") })),
      };
    }
    return T;
  });
})();
