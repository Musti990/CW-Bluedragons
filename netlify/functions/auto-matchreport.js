// Wird alle 15 Minuten von einem GitHub-Actions-Workflow aufgerufen (siehe
// .github/workflows/check-matches.yml). Prüft für jeden Club, ob ein neues Spiel
// (Liga oder Freundschaft/Cup) gespielt wurde, und postet dann automatisch die
// Spielbericht-Bilder in den Kanal "match-history" — nur Bilder, kein Text.
// Während einer /session übernimmt zusätzlich session-check.js (alle 2 Minuten);
// der gemeinsame Duplikat-Schutz verhindert doppelte Posts.

const {
  CLUBS,
  TARGET_CHANNEL_NAME,
  blobStore,
  getRecentMatches,
  matchIdOf,
  buildReportData,
  renderReportImages,
  findStatsRoleId,
  findChannelId,
  postImagesToDiscord,
  isPosted,
  markPosted,
} = require('./lib/match-core');

exports.handler = async (event) => {
  // Schutz: nur mit korrektem Geheimwert aufrufbar
  // Geheimwert per ?secret=… (alter Weg) oder per Kopfzeile vom Zeitplan des eigenen Servers
  const providedSecret = event.queryStringParameters?.secret || event.headers?.['x-worker-secret'];
  if (!process.env.CRON_SECRET || providedSecret !== process.env.CRON_SECRET) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Nicht autorisiert' }) };
  }

  const store = blobStore('proclubs-last-seen');
  const force = event.queryStringParameters?.force === '1'; // Test: Duplikat-Prüfung überspringen
  const results = [];

  // Nur Ligaspiele: ein EA-Spiel wird nur gepostet, wenn zur gleichen Zeit ein Spiel aus
  // VPG, ProLeague oder RPL angesetzt war (Testspiele, Freundschaftsspiele, Turniere fallen weg).
  const svc = await import('../proclubs/service.mjs');
  const WINDOW_MS = 3 * 60 * 60 * 1000; // nur Spiele der letzten 3 Stunden prüfen
  let fixtures = null;

  for (const club of CLUBS.filter((c) => c.clubId)) { // Clubs ohne EA-ID überspringen
    try {
      const recent = (await getRecentMatches(club.clubId, 5))
        .filter((m) => Date.now() - Number(m.timestamp) * 1000 <= WINDOW_MS)
        .reverse(); // ältestes zuerst
      if (!recent.length) {
        results.push({ club: club.label, status: 'kein neues Spiel' });
        continue;
      }

      for (const match of recent) {
        const matchId = matchIdOf(match, club.clubId);
        if (!force && (await isPosted(store, club.clubId, matchId))) continue;

        fixtures ??= await svc.leagueFixtures();
        const opponent = Object.entries(match.clubs || {}).find(([id]) => id !== String(club.clubId))?.[1]?.details?.name || '';
        const fixture = svc.matchFixture(fixtures, Number(match.timestamp) * 1000, opponent);
        if (!fixture) {
          results.push({ club: club.label, status: 'kein Ligaspiel (übersprungen)', matchId });
          continue;
        }

        const channelId = await findChannelId();
        if (!channelId) {
          results.push({ club: club.label, status: `Kanal "${TARGET_CHANNEL_NAME}" nicht gefunden` });
          break;
        }

        const label = svc.fixtureLabel(fixture);
        const reportData = await buildReportData(match, club, { matchType: label });
        const statsRoleId = await findStatsRoleId();
        await postImagesToDiscord(channelId, await renderReportImages(reportData), {
          roleId: statsRoleId,
          text: `📊 Neues Ligaspiel von **${club.label}** · ${label}`,
        });
        await markPosted(store, club.clubId, matchId);
        results.push({ club: club.label, status: 'gepostet', matchId, liga: label });
      }
    } catch (err) {
      results.push({ club: club.label, status: 'Fehler: ' + err.message });
    }
  }

  return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, results }) };
};
