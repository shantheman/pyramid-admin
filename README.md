# Pyramid Admin

Prepared November 24, 2026. Activation requires the reviewed reporting migration,
exact OAuth redirect, first cache import, hourly job and static publication.
Intended URL: https://shantheman.github.io/pyramid-admin/.

Five owner-only tabs: Top Metrics, Funnel, Ad Spend, P&L, Reviews. Public static code
contains only the existing TCG reporting project's public publishable key.
The owner-only `pyramid_admin_reporting()` RPC returns Pyramid's isolated cache;
no game server, Pyramid user database, mobile change or new paid project exists.
A separate PKCE storage key and local-only sign-out preserve other admin/game
sessions. Sign-out and failed requests clear private content; late responses
cannot restore it. Every tab has a mobile-visible title.
The URL fragment stores the active tab, date selection, filters and Ad Spend
sort. Reloading a bookmarked link restores those controls. Review text,
composers and sign-in credentials stay out of the URL.

Top Metrics keeps store downloads separate from anonymous PostHog reporting
devices. Daily activity is the first device-local-day event, not every session.
Test builds remain included and labelled. No accounts, battles, verified payer
rate or financial revenue is inferred from client telemetry. Financial figures
use vendor report dates rather than pretending all sources share Eastern days.

P&L uses one Patron IAP (`patron_of_the_gods`) plus AdMob earnings, less Pyramid
advertising. No game-server or AI expense rules are added. Actual store
proceeds are not charged fees twice; AdMob gets no IAP commission. Gross and
store deductions stay unavailable if the source provides only net or different
currencies. Play current-month provisional buyer charges are shown separately; P&L gross
and net use comparable Pacific-dated monthly earnings without mixing UTC sales. Apple Sales and Trends proceeds and AdMob earnings are estimates,
not final cash settlements. Missing sources/dates propagate to income N/A.

Ad Spend shows Meta creatives and Google campaigns for both platforms. Filters
select delivery dates, while budgets are current and shared budgets count once.
Exact campaign ownership keeps spend separate from TCG and Genesis. Creative
revenue and payers remain unavailable where attribution has no source. The Top
Metrics spending card can show an explicitly partial subtotal while P&L waits
for complete campaign-level spend. See the shared
[reporting runbook](../../chimera/docs/runbooks/pyramid-reporting.md).

Funnel follows the Genesis layout: a row per step with devices, share of those
that opened the game, share of the previous step and a bar. Devices are grouped
by the Eastern date of their first PostHog report (the Period controls choose
which arrival dates), and each step counts those that have reached it by now.
The hourly collector stores aggregate counts per arrival day and platform; no
device ID is cached. A reinstall is a new device.

Test devices follow the Genesis rule of a fixed cutoff: a device first seen
before the public launch is a test device and stays one. Top Metrics (device
cards and chart) and Funnel leave them out unless "Include test devices" is
ticked, and say how many there are. Until the launch time is set in the
collector's manifest (`launch_utc`, see the Chimera reporting runbook) every
device is a test device, so both tabs show no players by default.

Reviews use the same composer, reply-state and translation rules as TCG and
Genesis. Both stores are fetched into durable Pyramid-only review rows. The
owner can translate a review, write an English reply, prepare/edit a translation,
and explicitly confirm before a public post. Replies are never posted by the
hourly importer. Store credentials remain in the existing reporting backend;
all review actions recheck the existing confirmed Google-owner authorization.
Refresh checks both stores and keeps saved rows on provider errors. The existing
hourly reporting job also refreshes review rows. Old saved reviews are retained,
including Google reviews beyond its recent-review window.

Verification: `node --test tests/admin/reporting.test.mjs`; the shared reporting
collector tests and owner/RLS database tests live in the Chimera reporting repo.
Publication uses only the committed `admin/` directory; never the game's dirty
release tree or native build output.

Reviewer names and the existing Genesis-style reply composer are enabled by
`config.reviewRepliesEnabled` after the December 10 backend activation. Replies
require an explicit Post confirmation; scheduled imports only refresh reviews.
The existing owner gate and both stores' credentials remain unchanged.

Google Play recent IAP sales are shown separately on Top Metrics and P&L as
provisional item sales excluding tax, before Google fees, with the net purchase
count. P&L lists collected tax and total buyer charges separately for reconciliation.
These figures use the estimated sales report's UTC dates. The IAP net proceeds figure continues
to use developer earnings and explains which store reports/dates are pending.
Strict P&L never substitutes recent sales for reported net proceeds. The
operational profit chart has an explicitly marked estimate fallback, described below.

Top Metrics and P&L show Apple Sales and Trends as a separate App Store
purchase card, with buyer charges, estimated developer proceeds and report
coverage. Recorded owner purchases are visible there and excluded from
customer revenue. The card can show reported days while combined IAP proceeds
and income wait for complete coverage.

Top Metrics charts reuse Genesis's pinned Chart.js 4.4.6 library, line chart
renderer, and combined rewarded-ad bar/line design (also used by TCG). Count,
currency, and date axes are labeled; hover/touch shows exact values. The combined
chart stays on Top Metrics and uses AdMob impressions, labeled "Ads shown":
Pyramid has no complete count of finished watches. AdMob uses Pacific dates,
PostHog uses Eastern dates, and store charts keep their provider calendars.

Selected-period cards and charts update immediately from the saved snapshot.
Cards show marked subtotals and coverage when vendor reports lag; chart gaps
remain blank. Strict P&L accounting is unchanged. One unique reporting-device card follows the selected dates. The collector
returns aggregate activity-day patterns so returning devices count once across
the period; daily device totals are never summed as unique devices. Test-device
filtering affects device metrics, not vendor totals. Reviews use their own
filters and hide the inapplicable date selectors. Chart instances are destroyed
on rerender, navigation, sign-out, and failed loads.

Publish the committed admin tree with `bash tools/deploy-admin.sh --approved <SHA>`.
This is the existing Pyramid publication workflow with its exact frontend
allowlist extended for the reused chart renderer and vendored license.

Cards keep explanations behind accessible info buttons. One IAP sales card
combines Google tax-excluded sales and Apple customer charges before store fees,
with a short Apple/Google breakdown. Apple owner purchases stay excluded from
customer sales; applicable Apple taxes cannot be separated by this report. The
info panel explains provider calendars and report coverage. Missing stores/days
produce a marked reported subtotal, never an invented zero or net proceeds.

Checks: `node --test tests/admin/*.test.mjs` and
`node tests/admin/dashboard.browser.mjs` (local Chrome, fixture data only).

Top Metrics includes TCG's signed Profit per day chart: green above zero, red
below, with USD and provider-date axes. It calculates IAP developer proceeds +
AdMob earnings − campaign advertising; store fees count once. While Google
monthly proceeds are pending, the operational chart uses provisional item
sales excluding tax, less a 15% estimated fee (checked against a Pyramid Play
order on December 11, 2026). Dashed segments touch an estimated day, including
the transition from reported to estimated proceeds. Tooltips identify estimated
points and show each revenue/expense component. Covered zero-sales days are
also provisional until the monthly statement arrives. Reported monthly proceeds
automatically replace the proxy, including reported zeros and refunds, without
counting both sources. Strict P&L accounting remains unchanged.

The date selector controls the entire daily series. Google sales use UTC,
monthly earnings/Apple/AdMob use Pacific dates, and campaigns keep their network
calendar. Daily allocation can change when monthly proceeds replace the proxy.
AdMob and Apple vendor estimates can still revise. Missing sales, tax-exclusive
amounts, other revenue, advertising, or USD conversion leave gaps; no assumed
zero or invented exchange rate fills those holes. A compact caption explains
provisional days and partial coverage. An isolated point is identified by its
estimated tooltip even when a one-day selection has no line segment.
