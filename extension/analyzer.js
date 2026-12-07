/*
 * Ad Check for Publishers: page analyzer.
 * Injected into the active tab only after the user clicks the extension icon (activeTab).
 * Reads the page, fetches /ads.txt from the same origin, sends nothing anywhere.
 */
(() => {
  if (window.__adcheck) return;

  // ---------- Ad detection ----------

  // Containers that hold one ad. Order matters only for the network label.
  const AD_SELECTORS = [
    ['AdSense', 'ins.adsbygoogle'],
    ['Google Ad Manager', 'div[id^="div-gpt-ad"]'],
    ['Google Ad Manager', 'iframe[id^="google_ads_iframe"]'],
    ['Amazon', 'iframe[src*="amazon-adsystem.com"]'],
    ['Amazon', 'div[id^="amzn-assoc-ad"]'],
    ['Ezoic', 'div[id^="ezoic-pub-ad-placeholder"]'],
    ['Media.net', 'div[id^="_mN_"], iframe[src*="media.net"]'],
    ['Taboola', 'div[id^="taboola-"]'],
    ['Outbrain', 'div.OUTBRAIN'],
    ['Infolinks', 'iframe[src*="infolinks"]'],
    ['Mediavine', 'div[class*="adunit"][data-wrapper]'],
    ['Raptive', 'div[class*="adthrive-ad"]'],
    ['Google Ads iframe', 'iframe[src*="googlesyndication.com"], iframe[src*="doubleclick.net"]'],
    // Wrappers written by WordPress ad plugins
    ['AdPresso', '.wpap-wrap'],
    ['Advanced Ads', '[class*="advads-"][id], [class^="advads-"]'],
    ['Ad Inserter', 'div.code-block[class*="code-block-"]'],
    ['WP Quads', 'div.quads-location'],
    ['AdRotate', 'div[class*="a-single"], div[class*="g-single"]'],
  ];

  const LABEL_RE = /^(advertisement|advertisements|advertising|anzeige|anzeigen|werbung|sponsored|sponsor|gesponsert|ad|ads|publicit[eé]|publicidad|pubblicit[aà]|annonce|reklame|advertentie|reclame|ads by google)\b/i;

  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 20 || r.height < 20) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05;
  }

  function findAds() {
    const found = [];
    for (const [network, sel] of AD_SELECTORS) {
      let nodes;
      try { nodes = document.querySelectorAll(sel); } catch (e) { continue; }
      nodes.forEach((el) => found.push({ el, network }));
    }
    // Keep the outermost container per ad, drop nested duplicates.
    const els = found.map((f) => f.el);
    const result = [];
    found.forEach((f) => {
      if (result.some((r) => r.el === f.el)) return;
      const containedInOther = els.some((o) => o !== f.el && o.contains(f.el));
      if (containedInOther) {
        // Prefer the network of a specific inner ad over a generic plugin wrapper.
        return;
      }
      // Network: a specific network inside a plugin wrapper wins.
      let network = f.network;
      const inner = found.find((o) => o.el !== f.el && f.el.contains(o.el));
      const plugin = ['AdPresso', 'Advanced Ads', 'Ad Inserter', 'WP Quads', 'AdRotate'].includes(f.network) ? f.network : null;
      if (inner) network = inner.network;
      result.push({ el: f.el, sizeEl: inner ? inner.el : f.el, network, plugin });
    });
    return result.filter((a) => visible(a.el))
      .sort((x, y) => (x.el.compareDocumentPosition(y.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  }

  function hasLabel(el) {
    // Text inside the container (short text only) or the element right above it.
    const candidates = [];
    const own = (el.innerText || '').trim();
    if (own && own.length <= 60) candidates.push(own.split('\n')[0]);
    const firstText = el.querySelector('*:not(script):not(style):not(iframe):not(ins)');
    if (firstText && firstText.innerText) candidates.push(firstText.innerText.trim().split('\n')[0]);
    let prev = el.previousElementSibling;
    if (prev && prev.innerText) candidates.push(prev.innerText.trim().split('\n').pop());
    const parent = el.parentElement;
    if (parent && parent.children.length <= 3 && parent.innerText) candidates.push(parent.innerText.trim().split('\n')[0]);
    // ::before labels (common in plugins)
    const before = getComputedStyle(el, '::before').content;
    if (before && before !== 'none') candidates.push(before.replace(/["']/g, ''));
    return candidates.some((t) => LABEL_RE.test(t.trim()));
  }

  // ---------- Affiliate links ----------

  const AFF_HOSTS = [
    /(^|\.)amzn\.to$/, /(^|\.)amzn\.eu$/, /(^|\.)awin1\.com$/, /(^|\.)prf\.hn$/, /(^|\.)shareasale\.com$/,
    /(^|\.)linksynergy\.com$/, /(^|\.)skimresources\.com$/, /(^|\.)tkqlhce\.com$/, /(^|\.)anrdoezrs\.net$/,
    /(^|\.)jdoqocy\.com$/, /(^|\.)dpbolvw\.net$/, /(^|\.)kqzyfj\.com$/, /(^|\.)sjv\.io$/, /(^|\.)pxf\.io$/,
    /(^|\.)tradedoubler\.com$/, /(^|\.)digistore24\.com$/, /(^|\.)clickbank\.net$/, /(^|\.)partnerize\.com$/,
    /(^|\.)financeads\.net$/, /(^|\.)belboon\.com$/, /(^|\.)adcell\.de$/, /(^|\.)webgains\.com$/,
    /(^|\.)rover\.ebay\.com$/, /(^|\.)go\.redirectingat\.com$/, /(^|\.)shopstyle\.it$/, /(^|\.)rstyle\.me$/,
  ];
  const AFF_PARAMS = [/[?&]tag=[^&]+-2\d/, /[?&](aff|affid|aff_id|affiliate|ref|refid|partner|aid)=/i];
  const MASKED_PATH = /\/(go|recommends|refer|out|visit)\/[^/.?#]+\/?$/i;

  function classifyLink(a) {
    let u;
    try { u = new URL(a.href, location.href); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.toLowerCase();
    if (AFF_HOSTS.some((re) => re.test(host))) return 'network';
    if (/(^|\.)amazon\.[a-z.]+$/.test(host) && /[?&]tag=/.test(u.search)) return 'network';
    if (host !== location.hostname && AFF_PARAMS.some((re) => re.test(u.search))) return 'network';
    if (host === location.hostname && MASKED_PATH.test(u.pathname)) return 'masked';
    return null;
  }

  const DISCLOSURE_RE = /(affiliate|commission|as an amazon associate|qualifying purchases|we may earn|we earn a|provision|partnerlink|werbelink|affiliate-link|enthält werbung|\(werbung\)|\(anzeige\))/i;

  function findAffiliates() {
    const links = [];
    document.querySelectorAll('a[href]').forEach((a) => {
      const kind = classifyLink(a);
      if (!kind) return;
      const rel = (a.getAttribute('rel') || '').toLowerCase().split(/\s+/);
      links.push({ el: a, kind, sponsored: rel.includes('sponsored'), nofollow: rel.includes('nofollow'), href: a.href, text: (a.innerText || '').trim().slice(0, 60) });
    });
    return links;
  }

  // ---------- ads.txt ----------

  function pubIdsOnPage() {
    const ids = new Set();
    const html = document.documentElement.outerHTML;
    (html.match(/ca-pub-\d{10,20}/g) || []).forEach((m) => ids.add(m.replace('ca-', '')));
    return [...ids];
  }

  async function checkAdsTxt(pubIds) {
    const res = { url: location.origin + '/ads.txt', status: null, found: false, lines: 0, errors: [], missing: [], hasHtml: false };
    try {
      const r = await fetch(res.url, { credentials: 'omit', cache: 'no-store', redirect: 'follow' });
      res.status = r.status;
      if (!r.ok) return res;
      const text = await r.text();
      if (/<html|<!doctype/i.test(text.slice(0, 500))) { res.hasHtml = true; return res; }
      res.found = true;
      const entries = [];
      text.split(/\r?\n/).forEach((raw, i) => {
        const line = raw.replace(/#.*/, '').trim();
        if (!line) return;
        if (/^[a-z_-]+\s*=/i.test(line)) return; // variables like contact=, OWNERDOMAIN=
        const parts = line.split(',').map((p) => p.trim());
        res.lines++;
        if (parts.length < 3 || !/^(DIRECT|RESELLER)$/i.test(parts[2]) || !/\./.test(parts[0])) {
          if (res.errors.length < 5) res.errors.push({ line: i + 1, text: raw.slice(0, 80) });
          return;
        }
        entries.push({ domain: parts[0].toLowerCase(), id: parts[1].toLowerCase() });
      });
      res.missing = pubIds.filter((id) => !entries.some((e) => e.domain === 'google.com' && e.id === id.toLowerCase()));
    } catch (e) {
      res.status = 'error';
    }
    return res;
  }

  // ---------- Density ----------

  function density(ads) {
    const docH = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
    const vw = window.innerWidth, vh = window.innerHeight;
    // Union of vertical ad ranges (approach of the Better Ads Standards for mobile).
    const ranges = ads.map((a) => {
      const r = a.el.getBoundingClientRect();
      return [r.top + scrollY, r.bottom + scrollY];
    }).sort((x, y) => x[0] - y[0]);
    let covered = 0, cur = null;
    ranges.forEach(([s, e]) => {
      if (!cur || s > cur[1]) { if (cur) covered += cur[1] - cur[0]; cur = [s, e]; }
      else cur[1] = Math.max(cur[1], e);
    });
    if (cur) covered += cur[1] - cur[0];
    const aboveFold = ads.filter((a) => a.el.getBoundingClientRect().top + scrollY < vh);
    const foldArea = aboveFold.reduce((sum, a) => {
      const r = a.el.getBoundingClientRect();
      const top = Math.max(r.top + scrollY, 0), bottom = Math.min(r.bottom + scrollY, vh);
      return sum + Math.max(0, bottom - top) * Math.min(r.width, vw);
    }, 0);
    return {
      percent: docH ? Math.round((covered / docH) * 1000) / 10 : 0,
      mobile: vw <= 768,
      viewportWidth: vw,
      aboveFold: aboveFold.length,
      foldPercent: Math.round((foldArea / (vw * vh)) * 1000) / 10,
    };
  }

  // ---------- Page context ----------

  function isWordPress() {
    const gen = document.querySelector('meta[name="generator"]');
    if (gen && /wordpress/i.test(gen.content)) return true;
    return !!document.querySelector('link[href*="/wp-content/"], script[src*="/wp-content/"], link[href*="/wp-includes/"], script[src*="/wp-includes/"]');
  }

  // ---------- Highlighting ----------

  let highlighted = false;
  let lastAds = [], lastAff = [];
  const STYLE_ID = 'adcheck-highlight-style';

  function setHighlight(on) {
    document.querySelectorAll('[data-adcheck]').forEach((el) => { el.removeAttribute('data-adcheck'); });
    document.querySelectorAll('.adcheck-tag').forEach((el) => el.remove());
    const old = document.getElementById(STYLE_ID);
    if (old) old.remove();
    highlighted = on;
    if (!on) return false;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      [data-adcheck="ad"]{outline:3px dashed #d98200 !important;outline-offset:2px !important}
      [data-adcheck="ad-nolabel"]{outline:3px dashed #c0392b !important;outline-offset:2px !important}
      [data-adcheck="aff-ok"]{outline:2px solid #2f7d4f !important;outline-offset:1px !important}
      [data-adcheck="aff-bad"]{outline:2px solid #c0392b !important;outline-offset:1px !important;background:rgba(192,57,43,.08) !important}
      .adcheck-tag{position:absolute;z-index:2147483647;font:600 11px/1.4 system-ui,sans-serif;color:#fff;background:#005066;padding:1px 6px;border-radius:3px;pointer-events:none;white-space:nowrap}`;
    document.documentElement.appendChild(st);
    lastAds.forEach((a, i) => {
      a.el.setAttribute('data-adcheck', a.labeled ? 'ad' : 'ad-nolabel');
      const r = a.el.getBoundingClientRect();
      const sr = a.sizeEl.getBoundingClientRect();
      const tag = document.createElement('div');
      tag.className = 'adcheck-tag';
      tag.textContent = `Ad ${i + 1} · ${a.network} · ${Math.round(sr.width)}×${Math.round(sr.height)}${a.labeled ? '' : ' · no label'}`;
      tag.style.left = (r.left + scrollX) + 'px';
      tag.style.top = Math.max(0, r.top + scrollY - 18) + 'px';
      document.body.appendChild(tag);
    });
    lastAff.forEach((l) => l.el.setAttribute('data-adcheck', (l.sponsored || l.nofollow) ? 'aff-ok' : 'aff-bad'));
    return true;
  }

  // ---------- Main ----------

  async function analyze() {
    const ads = findAds().map((a) => ({ ...a, labeled: hasLabel(a.el) }));
    const aff = findAffiliates();
    lastAds = ads; lastAff = aff;
    const pubIds = pubIdsOnPage();
    const adsTxt = await checkAdsTxt(pubIds);
    const dens = density(ads);
    const bodyText = document.body ? document.body.innerText : '';
    const networks = {};
    ads.forEach((a) => { networks[a.network] = (networks[a.network] || 0) + 1; });
    const sizes = {};
    ads.forEach((a) => { const r = a.sizeEl.getBoundingClientRect(); const k = `${Math.round(r.width)}×${Math.round(r.height)}`; sizes[k] = (sizes[k] || 0) + 1; });
    return {
      url: location.href,
      host: location.hostname,
      wordpress: isWordPress(),
      ads: { count: ads.length, networks, sizes, labeled: ads.filter((a) => a.labeled).length, plugins: [...new Set(ads.map((a) => a.plugin).filter(Boolean))] },
      density: dens,
      adsTxt: { ...adsTxt, pubIds },
      affiliate: {
        count: aff.length,
        network: aff.filter((l) => l.kind === 'network').length,
        masked: aff.filter((l) => l.kind === 'masked').length,
        tagged: aff.filter((l) => l.sponsored || l.nofollow).length,
        sponsored: aff.filter((l) => l.sponsored).length,
        untagged: aff.filter((l) => !l.sponsored && !l.nofollow).slice(0, 5).map((l) => ({ href: l.href, text: l.text })),
        disclosure: DISCLOSURE_RE.test(bodyText),
      },
      highlighted,
    };
  }

  window.__adcheck = { analyze, setHighlight };
})();
