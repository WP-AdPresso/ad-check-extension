/* Ad Check for Publishers: popup. Runs the analyzer in the active tab and shows the result. */

const UTM = 'utm_source=ad-check-extension&utm_medium=extension&utm_campaign=ad-check';
const GUIDE = {
  ads: 'https://wpadpresso.com/google-display-ad-sizes/',
  density: 'https://wpadpresso.com/ad-density/',
  adsTxt: 'https://wpadpresso.com/ads-txt/',
  labels: 'https://wpadpresso.com/docs/ad-labels/',
  affiliate: 'https://wpadpresso.com/text-link-ads/',
  disclosure: 'https://wpadpresso.com/affiliate-disclosure/',
  install: 'https://wpadpresso.com/',
};
const link = (key, content) => `${GUIDE[key]}?${UTM}&utm_content=${content}`;

// Builds DOM from markup in which every page-derived value has passed through esc().
function setContent(el, html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  el.replaceChildren(...doc.body.childNodes);
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STATUS_TEXT = { ok: 'OK', warn: 'Check', bad: 'Fix', na: 'n/a' };

function card(status, title, body, fixKey, fixText) {
  const fix = fixKey ? `<a class="fix" href="${esc(link(fixKey, fixKey))}" target="_blank" rel="noopener">${esc(fixText)} →</a>` : '';
  return `<section class="check ${status}"><h2><span class="dot"></span>${esc(title)}<span class="status">${STATUS_TEXT[status]}</span></h2>${body}${fix}</section>`;
}

function list(obj) {
  return Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} (${v})`).join(', ');
}

function render(r) {
  document.getElementById('host').textContent = r.host;
  const out = [];
  const a = r.ads, d = r.density, t = r.adsTxt, f = r.affiliate;

  // 1. Ads
  if (a.count === 0) {
    out.push(card('na', 'Ads on this page', '<p>No ads found. Ads that load later, after scrolling or after consent, may not be visible yet.</p>'));
  } else {
    let body = `<p><strong>${a.count} ad${a.count > 1 ? 's' : ''}</strong>: ${list(a.networks)}</p><p>Sizes: ${list(a.sizes)}</p>`;
    if (a.plugins.length) body += `<p>Placed with: ${esc(a.plugins.join(', '))}</p>`;
    out.push(card('ok', 'Ads on this page', body, 'ads', 'Common ad sizes'));
  }

  // 2. Density
  if (a.count > 0) {
    let status = 'ok';
    if (d.mobile && d.percent > 30) status = 'bad';
    else if (d.percent > 30 || d.foldPercent > 50) status = 'warn';
    let body = `<p><strong>${d.percent} %</strong> of the page height is ads (measured at ${d.viewportWidth}px width).</p>`;
    body += `<p>First screen: ${d.aboveFold} ad${d.aboveFold === 1 ? '' : 's'}, ${d.foldPercent} % of the visible area.</p>`;
    body += d.mobile
      ? '<p>The Better Ads Standards allow at most 30 % on mobile.</p>'
      : '<p>The 30 % limit applies to mobile pages. To check it, open the phone view in DevTools and run the check again.</p>';
    out.push(card(status, 'Ad density', body, 'density', 'About ad density'));
  }

  // 3. ads.txt
  {
    let status, body;
    const needs = t.pubIds.length > 0;
    if (!t.found) {
      status = needs ? 'bad' : 'na';
      body = t.hasHtml
        ? '<p>/ads.txt returns a web page instead of a text file.</p>'
        : t.status === 'error'
          ? '<p>ads.txt could not be loaded. It may redirect to another domain, which this check cannot follow.</p>'
          : `<p>No ads.txt found${t.status ? ` (status ${esc(t.status)})` : ''}.</p>`;
      if (needs) body += `<p>This page uses AdSense publisher ID <code>${esc(t.pubIds.join(', '))}</code>. Without ads.txt, Google may serve fewer ads.</p>`;
    } else if (t.missing.length) {
      status = 'bad';
      body = `<p>ads.txt has ${t.lines} entries, but this publisher ID is missing:</p><ul>${t.missing.map((id) => `<li><code>google.com, ${esc(id)}, DIRECT, f08c47fec0942fa0</code></li>`).join('')}</ul>`;
    } else if (t.errors.length) {
      status = 'warn';
      body = `<p>${t.lines} entries, ${t.errors.length === 5 ? '5 or more lines' : t.errors.length + ' line' + (t.errors.length > 1 ? 's' : '')} with errors, e.g. line ${t.errors[0].line}: <code>${esc(t.errors[0].text)}</code></p>`;
    } else if (t.lines === 0) {
      status = 'na';
      body = '<p>Found, but it contains no seller entries (only comments or variables).</p>';
    } else {
      status = 'ok';
      body = `<p>Found with ${t.lines} entries.${needs ? ' The AdSense publisher ID of this page is listed.' : ''}</p>`;
    }
    out.push(card(status, 'ads.txt', body, status === 'ok' || status === 'na' ? null : 'adsTxt', 'How to set up ads.txt'));
  }

  // 4. Labels
  if (a.count > 0) {
    const missing = a.count - a.labeled;
    const status = missing === 0 ? 'ok' : (a.labeled === 0 ? 'bad' : 'warn');
    const body = missing === 0
      ? '<p>Every ad has a label such as “Advertisement”.</p>'
      : `<p><strong>${missing} of ${a.count}</strong> ads have no visible label such as “Advertisement” or “Anzeige”. Use “Highlight” to see which ones.</p>`;
    out.push(card(status, 'Ad labels', body, missing ? 'labels' : null, 'How to add ad labels'));
  }

  // 5. Affiliate links
  if (f.count === 0) {
    out.push(card('na', 'Affiliate links', '<p>No affiliate links found from Amazon, Awin, CJ, ShareASale, Impact, Digistore24 and other networks.</p>'));
  } else {
    const untagged = f.count - f.tagged;
    let status = 'ok';
    if (untagged > 0 && !f.disclosure) status = 'bad';
    else if (untagged > 0 || !f.disclosure) status = 'warn';
    let body = `<p><strong>${f.count} affiliate link${f.count > 1 ? 's' : ''}</strong>${f.masked ? ` (${f.masked} masked, e.g. /go/)` : ''}. ${f.tagged} with rel="sponsored" or "nofollow".</p>`;
    if (untagged > 0) body += `<p>Without rel="sponsored":</p><ul>${f.untagged.map((l) => `<li><code>${esc(l.text || l.href)}</code></li>`).join('')}</ul>`;
    body += f.disclosure ? '<p>A disclosure text was found on the page.</p>' : '<p><strong>No disclosure text found</strong>, e.g. “This post contains affiliate links.”</p>';
    const fixKey = untagged > 0 ? 'affiliate' : (!f.disclosure ? 'disclosure' : null);
    out.push(card(status, 'Affiliate links', body, fixKey, untagged > 0 ? 'Link attributes for paid links' : 'Affiliate disclosure examples'));
  }

  // AdPresso hint: only on WordPress sites with a problem the free plugin solves.
  const labelProblem = a.count > 0 && a.labeled < a.count;
  const adsTxtProblem = t.pubIds.length > 0 && (!t.found || t.missing.length > 0);
  if (r.wordpress && (labelProblem || adsTxtProblem)) {
    const what = [labelProblem && 'adds ad labels', adsTxtProblem && 'writes the AdSense line to ads.txt'].filter(Boolean).join(' and ');
    out.push(`<div class="hint"><p>This site runs WordPress. The free AdPresso plugin ${esc(what)} automatically.</p><a href="${esc(link('install', 'hint'))}" target="_blank" rel="noopener">Learn more about AdPresso →</a></div>`);
  }

  setContent(document.getElementById('main'), out.join(''));
  document.getElementById('actions').hidden = false;
  setHighlightLabel(r.highlighted);
}

function setHighlightLabel(on) {
  document.getElementById('highlight').textContent = on ? 'Remove highlighting' : 'Highlight ads and affiliate links';
}

function showError(msg) {
  setContent(document.getElementById('main'), `<p class="error">${esc(msg)}</p>`);
}

let tabId = null, highlighted = false;

async function run() {
  setContent(document.getElementById('main'), '<p class="loading">Checking this page…</p>');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https?:/.test(tab.url || '')) { showError('This page cannot be checked. Open a website and try again.'); return; }
    tabId = tab.id;
    await chrome.scripting.executeScript({ target: { tabId }, files: ['analyzer.js'] });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func: () => window.__adcheck.analyze() });
    highlighted = !!result.highlighted;
    render(result);
  } catch (e) {
    showError('This page cannot be checked: ' + (e && e.message ? e.message : e));
  }
}

document.getElementById('rerun').addEventListener('click', run);
document.getElementById('highlight').addEventListener('click', async () => {
  if (tabId === null) return;
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func: (on) => window.__adcheck.setHighlight(on), args: [!highlighted] });
  highlighted = !!result;
  setHighlightLabel(highlighted);
});

if (window.__ADCHECK_MOCK) render(window.__ADCHECK_MOCK);
else run();
