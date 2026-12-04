/* Turns a free-text iPhone Notes log into Poop Diary entries.
 * Heuristic: any line that starts with a date begins a new entry; everything
 * until the next date line is that entry's text. Keywords fill in fields.
 * The original text is always kept in `notes` (and `raw`), so nothing is lost. */
(() => {
  'use strict';

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const DOW = '(?:(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*,?\\s+)?';
  const pad = n => String(n).padStart(2, '0');

  const DATE_PATTERNS = [
    // 2025-12-03
    { re: new RegExp('^' + DOW + '(\\d{4})-(\\d{1,2})-(\\d{1,2})', 'i'), get: m => [+m[1], +m[2], +m[3]] },
    // 12/3, 12/3/25, 12/03/2025, 12-3-25, 12.3.25
    { re: new RegExp('^' + DOW + '(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{2,4}))?(?!\\d)', 'i'), get: m => [m[3], +m[1], +m[2]] },
    // Dec 3, December 3rd 2025
    { re: new RegExp('^' + DOW + '(' + MONTHS.join('|') + ')[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?', 'i'),
      get: m => [m[3], MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1, +m[2]] },
    // 3 Dec 2025
    { re: new RegExp('^' + DOW + '(\\d{1,2})(?:st|nd|rd|th)?\\s+(' + MONTHS.join('|') + ')[a-z]*\\.?(?:,?\\s+(\\d{4}))?', 'i'),
      get: m => [m[3], MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)) + 1, +m[1]] },
  ];
  const TIME_RE = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m?\.?\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i;

  function matchDate(line, fallbackYear) {
    const s = line.trim().replace(/^[-*•#\s]+/, '');
    for (const p of DATE_PATTERNS) {
      const m = s.match(p.re);
      if (!m) continue;
      let [y, mo, d] = p.get(m);
      const explicitYear = !!y;
      if (!y) y = fallbackYear;
      y = +y; if (y < 100) y += 2000;
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      return { y, mo, d, explicitYear, rest: s.slice(m[0].length) };
    }
    return null;
  }

  const has = (t, words) => words.some(w => new RegExp('\\b' + w + '\\b', 'i').test(t));
  const NUMW = { one: 1, a: 1, single: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6 };
  const AMOUNT = '(\\d+(?:\\.\\d+)?|\\d+\\/\\d+|half|a half|quarter|a quarter)';
  const amt = s => {
    s = s.toLowerCase().replace(/^a /, '');
    if (s === 'half') return 0.5;
    if (s === 'quarter') return 0.25;
    if (s.includes('/')) { const [a, b] = s.split('/'); return +a / +b; }
    return +s;
  };

  function guessFields(text) {
    const f = {};
    const t = text.toLowerCase().replace(/[’‘]/g, "'");
    const extras = [];

    // size ("not too big" style phrases count as medium, not large)
    const negBig = /\b(?:not|nothing|wasn't|isn't|ain't)(?: a| too| that| so| very| super| overly)* (?:big|large|huge|massive|enormous)\w*/g;
    if (negBig.test(t)) f.size = 'medium';
    const ts = t.replace(negBig, ' ');
    if (f.size) { /* keep */ }
    else if (has(ts, ['massive', 'huge', 'enormous', 'giant', 'monster'])) f.size = 'monster';
    else if (has(t, ['big poop', 'big one', 'big log', 'large', 'big'])) f.size = 'large';
    else if (has(t, ['medium', 'decent size', 'good size', 'good sized', 'reasonable size'])) f.size = 'medium';
    else if (has(t, ['pebbles?', 'pellets?'])) f.size = 'pebbles';
    else if (has(t, ['small', 'little', 'tiny', 'not much', 'not too big', 'not a big'])) f.size = 'small';

    // shape (Bristol) — only when the words are clear
    if (has(t, ['watery', 'liquid', 'diarrhea', 'butt-?splosion'])) f.bristol = 7;
    else if (has(t, ['mushy', 'soft serve', 'streaks'])) f.bristol = 6;
    else if (has(t, ['soft', 'softer'])) f.bristol = 5;
    else if (has(t, ['knobby', 'lumpy'])) f.bristol = 2;
    else if (has(t, ['pellets?', 'rabbit'])) f.bristol = 1;

    // color
    if (has(t, ['black', 'tarry'])) f.color = 'black';
    else if (has(t, ['green', 'greenish'])) f.color = 'green';
    else if (has(t, ['yellow', 'yellowish'])) f.color = 'yellow';
    else if (has(t, ['clay', 'pale'])) f.color = 'clay';
    else if (has(t, ['reddish', 'blood', 'bloody'])) f.color = 'red';
    else if (has(t, ['dark brown'])) f.color = 'dark brown';
    else if (has(t, ['light brown', 'tan'])) f.color = 'light brown';
    else if (has(t, ['brown'])) f.color = 'brown';

    // smell
    if (has(t, ['not smelly', 'no smell', 'odorless', "didn't smell"])) f.smell = 1;
    else if (has(t, ['noxious', 'horrible', 'super smelly', 'awful', 'toxic', 'rancid', 'super smelly', 'very smelly'])) f.smell = 5;
    else if (has(t, ['foul', 'stank', 'stinky', 'swampy', 'smell like dog shit', 'reek(ed|s)?'])) f.smell = 4;
    else if (has(t, ['a little smelly', 'slightly smelly', 'some odor', 'a bit smelly'])) f.smell = 2;
    else if (has(t, ['smelly', 'odor', 'smell'])) f.smell = 3;

    // effort
    if (has(t, ['hard push', 'hard to push', 'struggle', 'struggled', 'tough push', 'leg cramp', 'brought (some )?tears', 'push is a bit hard'])) f.effort = 4;
    else if (has(t, ['bit more push', 'good push', 'took a while', 'bit tough', 'bit firm', 'requires some effort', 'slowly'])) f.effort = 3;
    else if (has(t, ['super easy', 'slid', 'business was ready', 'came out fast', 'came out quick'])) f.effort = 1;
    else if (has(t, ['easy', 'easily', 'quick'])) f.effort = 2;

    // bowl fill
    if (/(completely|just|absolutely)? ?filled the (whole |fucking |entire )?bowl\b(?! to the water)/.test(t) || has(t, ['overflow(ing)?'])) f.fill = 5;
    else if (/fill(ed|s|ing)? (up )?(the |most (of )?the |the whole |the entire )?(water|bowl to the water)/.test(t) || /(whole|full) water area/.test(t)) f.fill = 4;
    else if (/half (of )?the (water|bowl)|1\/2 bowl/.test(t)) f.fill = 3;
    else if (/(third|quarter|1\/4|1\/3) (of )?(the )?(water|bowl)/.test(t)) f.fill = 2;
    else if (has(t, ['single nugget', 'small nugget', 'just the pointed part'])) f.fill = 1;

    // pieces: "3 pieces", "two logs", "2 large nuggets"
    const pm = t.match(/\b(one|a single|single|two|three|four|five|six|couple of|couple|[1-6]) (?:(?:big|large|largish|good[- ]sized?|medium[- ]sized?|small|skinny|fat|soft serve|biggie|soft)\s+)*(pieces|chunks|logs|nuggets|turds|log|turd|nugget|chunk)\b/);
    if (pm) f.pieces = NUMW[pm[1].replace(/^a /, '').replace(/ of$/, '')] || null;
    if (f.pieces == null) delete f.pieces;

    // where
    if (has(t, ['at work', 'work poop', 'to poop at work', 'two poops at work'])) f.place = 'work';
    else if (has(t, ['disneyland', 'dca', 'blizzcon', 'frontierland', 'at the parks?', 'hotel'])) f.place = 'away';
    else if (has(t, ['at home', 'home poop', 'made it home'])) f.place = 'home';

    // bonus details
    if (has(t, ['farts?', 'farting', 'gas'])) extras.push('gas');
    if (has(t, ['clean wipe', 'wipe was clean'])) extras.push('clean');
    if (has(t, ['left in the chute', 'more in the chute', 'more in queue', 'more coming', 'some more', 'extra is left', 'bonus', 'still got more'])) extras.push('more');
    if (has(t, ['tears'])) extras.push('tears');
    if (has(t, ['stress poop', 'stressful'])) extras.push('stress');
    if (has(t, ['volcano', 'butt-?splosion', 'explosion'])) extras.push('volcano');
    if (has(t, ['booze', 'alcohol', 'drank', 'drink', 'beers?', 'gluhwein'])) extras.push('booze');
    if (has(t, ['double poop', 'second poop', 'back to back', 'part 2', 'another poop'])) extras.push('double');
    if (extras.length) f.extras = extras;

    // weights
    const nums = s => (s ? +s : null);
    const before = t.match(/before (?:this |the )?poop (?:it )?(?:was|i was|at)?\s*(1\d\d(?:\.\d+)?|2\d\d(?:\.\d+)?)/);
    const after = t.match(/(?:post[- ]poop|after (?:the |this )?poop)[a-z\s]*?(1\d\d(?:\.\d+)?|2\d\d(?:\.\d+)?)/);
    const arrow = t.match(/(1\d\d(?:\.\d+)?|2\d\d(?:\.\d+)?)\s*(?:lbs?)?\s*(?:->|→|=>)\s*(1\d\d(?:\.\d+)?|2\d\d(?:\.\d+)?)/);
    if (before && after) { f.before = nums(before[1]); f.after = nums(after[1]); }
    else if (arrow) { f.before = nums(arrow[1]); f.after = nums(arrow[2]); }
    else {
      const body = t.match(/(?:weigh(?:ed|t)? in at|down to|near|weigh(?:t|ed|ing)?|scale said)\D{0,8}(1\d\d(?:\.\d+)?|2\d\d(?:\.\d+)?)/);
      if (body) f.before = nums(body[1]);
    }
    // poop's own weight: "about 1lb", "0.7lbs", "1/3 lb", "half pound", "0.5lb"
    if (f.after == null) {
      const dm = t.match(new RegExp(AMOUNT + '\\s*(?:lbs?|pounds?)\\b'));
      if (dm && amt(dm[1]) > 0 && amt(dm[1]) < 5) f.drop = Math.round(amt(dm[1]) * 100) / 100;
      else if (has(t, ['negligible weight'])) f.drop = 0;
    }

    // tirzepatide shot logged today
    if (/shot (night|day) (tonight|today)|took my shot|did my shot|shot (tonight|today)/.test(t) && !/shot day tomorrow|no shot/.test(t)) f.shot = true;

    // time of day mentioned inline ("pooping late at 4:00p", "3:24 AM")
    const tm = t.match(/\b(\d{1,2}):(\d{2})\s*([ap])\.?m?\b/);
    if (tm) { const h = (+tm[1] % 12) + (tm[3] === 'p' ? 12 : 0); f._time = pad(h) + ':' + tm[2]; }
    return f;
  }

  function looksLikePoop(text) {
    return /\b(volcano|butt|splosion|poop|pooped|pooping|poo|poops|bm|bowel|shit|dump|deuce|stool|log|logs|nuggets?|number two|#2|turd|toilet|bathroom|bowl)\b/i.test(text);
  }

  function parse(raw) {
    const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let cur = null;
    let year = new Date().getFullYear();
    let lastMonth = null;

    const flush = () => {
      if (!cur) return;
      const text = cur.lines.join('\n').trim();
      const fields = guessFields(text);
      const time = cur.time || fields._time || '12:00';
      delete fields._time;
      const poop = looksLikePoop(text) || ['size', 'color', 'bristol', 'smell', 'effort', 'fill', 'pieces', 'extras', 'drop', 'after'].some(k => fields[k] != null);
      let when = `${cur.y}-${pad(cur.mo)}-${pad(cur.d)}T${time}`;
      if (!cur.explicitYear && new Date(when) > new Date()) when = `${cur.y - 1}${when.slice(4)}`;
      const e = {
        id: 'imp-' + when.replace(/\D/g, '') + '-' + out.length,
        kind: poop ? 'poop' : 'day',
        when, notes: text, raw: text, imported: true,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      if (poop) Object.assign(e, fields);
      else { if (fields.before != null) e.before = fields.before; if (fields.shot) e.shot = true; }
      if (cur.undated) e.dateGuessed = true;
      out.push(e);
      cur = null;
    };

    for (const line of lines) {
      // "??? I forget." style lines: a separate entry whose date wasn't written down
      if (/^\s*\?{2,}/.test(line) && cur) {
        const prev = cur; flush();
        cur = { y: prev.y, mo: prev.mo, d: prev.d, time: '23:00', explicitYear: prev.explicitYear, undated: true, lines: [line.replace(/^\s*\?+\s*/, '')] };
        continue;
      }
      const dm = matchDate(line, year);
      if (dm) {
        flush();
        // A month-only log with no years: roll the year back when months go backwards
        // (logs are usually oldest first, so going Dec -> Jan means a new year).
        if (lastMonth && dm.mo < lastMonth - 6 && !/\d{4}|\/\d{2}\b/.test(line)) { year++; dm.y = year; }
        lastMonth = dm.mo; year = dm.y;
        const tm = dm.rest.slice(0, 12).match(TIME_RE) || null;
        let time = null;
        if (tm) {
          let h, mi;
          if (tm[3]) { h = +tm[1] % 12 + (tm[3].toLowerCase() === 'p' ? 12 : 0); mi = +(tm[2] || 0); }
          else { h = +tm[4]; mi = +tm[5]; }
          if (h < 24 && mi < 60) time = `${pad(h)}:${pad(mi)}`;
        }
        cur = { y: dm.y, mo: dm.mo, d: dm.d, time, explicitYear: dm.explicitYear, lines: [dm.rest.replace(/^[\s:,\-–—]+/, '')] };
      } else if (cur) cur.lines.push(line);
    }
    flush();
    return out.filter(e => e.notes || e.before != null);
  }

  window.PoopImporter = { parse, guessFields };
})();
