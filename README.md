# Ad Check for Publishers by AdPresso

A free browser extension that checks the ad setup of any web page in one click: ads and ad networks, ad density, ads.txt, ad labels and affiliate links.

[Add to Chrome](https://chromewebstore.google.com/detail/ad-check-for-publishers-a/idacmoafgcbikfendmmokiofhodfblam) · [Add to Firefox](https://addons.mozilla.org/firefox/addon/ad-check-for-publishers/) · [Product page](https://wpadpresso.com/tools/ad-check/) · [Privacy policy](https://wpadpresso.com/tools/ad-check-privacy/)

Works in Chrome, Edge, Brave, Opera and Firefox on desktop.

![Ad Check popup with the result for a page](docs/screenshot-overview.png)

## What it checks

- **Ads on the page:** how many, which ad network serves them, their sizes and the WordPress ad plugin that placed them
- **Ad density:** the share of the page height covered by ads, with a warning above the 30 % mobile limit of the Better Ads Standards, plus the ads on the first screen
- **ads.txt:** whether the file exists, whether it has syntax errors and whether the AdSense publisher ID used on the page is listed
- **Ad labels:** whether every ad has a visible label such as "Advertisement" or "Anzeige"
- **Affiliate links:** affiliate links including masked links like `/go/`, their `rel="sponsored"` or `nofollow` attributes, and whether the page has a disclosure text

**Highlight mode** outlines every ad and affiliate link on the page. Ads without a label and affiliate links without `rel="sponsored"` are marked in red.

![Highlight mode on a page](docs/screenshot-highlight.png)

## Privacy

The check runs entirely in your browser. There is no server, no account, no analytics and no tracking.

- `activeTab` gives the extension access to the current tab only after you click its icon.
- `scripting` runs the check in that tab.
- The only request the extension makes itself is loading `/ads.txt` from the site you are checking, directly from your browser.

This repository is public so you can verify that.

## How it works

| File | Purpose |
|---|---|
| `extension/manifest.json` | Manifest V3, permissions `activeTab` and `scripting` |
| `extension/analyzer.js` | Runs in the checked page: finds ads, measures density, loads ads.txt, checks labels and affiliate links, draws the highlight |
| `extension/popup.html`, `popup.js`, `popup.css` | The result window |
| `build.py` | Builds the store packages for Chrome and Firefox into `dist/` |

There is no build step for the code itself: the JavaScript in `extension/` is exactly what ships.

## Load it from source

**Chrome, Edge, Brave, Opera:** open `chrome://extensions`, switch on developer mode, click "Load unpacked" and select the `extension` folder.

**Firefox:** run `python3 build.py`, open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on" and select `dist/ad-check-firefox-<version>.zip`.

## Known limits

- Many sites load ads only after consent. Accept the consent banner and turn off your ad blocker before you run the check.
- Ad density is measured at the current window width. For mobile, open the device toolbar in the developer tools and run the check again.
- ads.txt can only be read if the site serves it on the same domain.

## Feedback

Found a site where the check is wrong? Open an issue with the URL and what you expected, or write to info@wpadpresso.com.

## About

Made by [AdPresso](https://wpadpresso.com/tools/ad-check/), the WordPress ad plugin.

## License

Copyright © 2026 Stephan Depta Softwareentwicklung. Free software, licensed under the [GNU General Public License v2.0 or later](LICENSE).

The names "AdPresso" and "Ad Check for Publishers" and the logo are not covered by the license. If you publish a modified version, give it a different name and icon.
