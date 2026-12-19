exports.handler = async () => {
  const appId = process.env.APPLICATION_ID;
  const guildId = process.env.GUILD_ID;
  const token = process.env.DISCORD_TOKEN;

  if (!appId || !token) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'APPLICATION_ID oder DISCORD_TOKEN fehlt als Umgebungsvariable in Netlify.' }),
    };
  }

  const commands = [
    {
      name: 'event',
      description: 'Erstellt ein RSVP-Event mit Zusage/Vielleicht/Absage-Buttons',
      options: [
        { name: 'titel', description: 'Titel des Events', type: 3, required: true },
        { name: 'datum', description: 'Datum TT.MM.JJJJ', type: 3, required: true },
        { name: 'uhrzeit', description: 'Uhrzeit HH:MM', type: 3, required: true },
        { name: 'limit', description: 'Maximale Anzahl Zusagen', type: 4, required: true },
        { name: 'info', description: 'Zusatzinfo', type: 3, required: false },
        { name: 'beschreibung', description: 'Ausführlichere Beschreibung des Events', type: 3, required: false },
        { name: 'bild', description: 'Bild für das Event', type: 11, required: false },
        { name: 'anonym', description: 'Anonyme Umfrage: nur Zahlen, keine Namen', type: 5, required: false },
        {
          name: 'mannschaft',
          description: 'Für welche Mannschaft?',
          type: 3,
          required: false,
          choices: [
            { name: '1. Mannschaft', value: '1 Mannschaft' },
            { name: '2. Mannschaft', value: '2 Mannschaft' },
            { name: 'Dragons Tester', value: 'Dragons Tester' },
          ],
        },
      ],
    },
    {
      name: 'position',
      description: 'Postet die Positionsauswahl (Position wird als Rolle vergeben)',
    },
    {
      name: 'rolle',
      description: 'Postet die Rollenwahl (Aushilfe, Late Night, ProClubs, FUT)',
    },
    {
      name: 'kader',
      description: 'Postet den Kader (Bild + Liste) mit Buttons zum Bearbeiten (nur Admins)',
      options: [
        {
          name: 'team',
          description: 'Welches Team?',
          type: 3,
          required: true,
          choices: [
            { name: 'Blue Dragons 1', value: '1' },
            { name: 'Late Night', value: '2' },
          ],
        },
      ],
    },
    {
      name: 'session',
      description: 'Startet eine Session: prüft alle 2 Minuten auf neue Spiele und postet die Statistiken',
      options: [
        {
          name: 'club',
          description: 'Clubnamen eintippen und aus der Liste wählen',
          type: 3,
          required: true,
          autocomplete: true,
        },
      ],
    },
    {
      name: 'sessionend',
      description: 'Beendet alle laufenden Sessions und postet die Bilanz (Spieler nach Ø-Rating)',
    },
    {
      name: 'aufstellung',
      description: 'Startet den Aufstellungs-Builder (Formation wählen, Spieler anklicken) – nur Admins',
      options: [
        {
          name: 'team',
          description: 'Welches Team?',
          type: 3,
          required: true,
          choices: [
            { name: 'Blue Dragons 1', value: '1' },
            { name: 'Late Night', value: '2' },
          ],
        },
        { name: 'titel', description: 'Titel (z.B. "Aufstellung Cup")', type: 3, required: false },
      ],
    },
  ];

  commands.push({
    name: 'regeln',
    description: 'Postet die Server-Regeln mit „Regeln akzeptieren“-Button – nur Admins',
    options: [{ name: 'aktion', description: 'Posten (Standard) oder Stand anzeigen', type: 3, required: false, choices: [{ name: 'Posten', value: 'posten' }, { name: 'Status', value: 'status' }] }],
  });

  commands.push({
    name: 'modlog-einrichten',
    description: 'Legt den Mod-Log-Kanal an (Bans, Kicks, Timeouts, Rollen, Namen …) – nur Admins',
  });

  commands.push({
    name: 'serverkontaktpersonen',
    description: 'Postet die offiziellen Server-Kontaktpersonen (bearbeitbar) – nur Admins',
  });

  commands.push({
    name: 'latenight-einrichten',
    description: 'Legt die Kategorie Late Night an (LNC-Call, Latenight-Chat, Latenight-Abstimmung) – nur Admins',
  });

  commands.push({
    name: 'test',
    description: 'Willkommen, Good Bye oder Beitritt (inkl. Auto-Rollen) an dir selbst testen – nur Admins',
    options: [{ name: 'typ', description: 'Was testen?', type: 3, required: true, choices: [
      { name: 'Willkommensnachricht', value: 'willkommen' },
      { name: 'Good-Bye-Nachricht', value: 'goodbye' },
      { name: 'Beitritt (Willkommen + Auto-Rollen)', value: 'beitritt' },
    ] }],
  });

  // ---------- Pro-Clubs-Spielplan (VPG + ProLeague) ----------
  const ligaOption = { name: 'liga', description: 'Datenquelle (Standard: Alle)', type: 3, required: false, choices: [
    { name: 'Alle', value: 'Alle' }, { name: 'VPG', value: 'VPG' }, { name: 'ProLeague', value: 'ProLeague' }, { name: 'RPL', value: 'RPL' },
  ] };
  const nameOption = { name: 'name', description: 'Vereinsname, auch teilweise (z. B. CW BlueDragons)', type: 3, required: true, min_length: 2, max_length: 100 };
  commands.push(
    { name: 'verein', description: 'Spielplan eines Vereins von VPG, ProLeague und RPL als Grafik', options: [nameOption, ligaOption] },
    { name: 'ergebnisse', description: 'Letzte Ergebnisse eines Vereins von VPG und ProLeague als Grafik', options: [nameOption, ligaOption] },
    { name: 'abo', description: 'Neue Ergebnisse (und auf Wunsch Spielplan-Änderungen) automatisch hier posten – nur Admins', options: [nameOption, ligaOption,
      { name: 'art', description: 'Was gepostet wird (Standard: Spielplan + Ergebnisse)', type: 3, required: false, choices: [
        { name: 'Spielplan + Ergebnisse', value: 'alles' }, { name: 'Nur Ergebnisse', value: 'ergebnisse' }] }] },
    { name: 'abos', description: 'Zeigt die Spielplan-Abos in diesem Kanal' },
    { name: 'abos-stop', description: 'Stoppt alle Spielplan-Abos in diesem Kanal – nur Admins' },
    { name: 'spielplan-taeglich', description: 'Jeden Tag um 17 Uhr den Spielplan für morgen posten – nur Admins', options: [
      { name: 'aktion', description: 'Was tun?', type: 3, required: true, choices: [
        { name: 'An (in diesem Kanal)', value: 'an' },
        { name: 'Aus', value: 'aus' },
        { name: 'Jetzt testen (nur für dich sichtbar)', value: 'jetzt' },
        { name: 'Status', value: 'status' },
      ] },
      { name: 'verein', description: 'Vereinsname (Standard: CW BlueDragons)', type: 3, required: false, max_length: 100 },
    ] },
  );

  commands.push({
    name: 'transfers',
    description: 'Postet das Transfer-Panel (Neuzugang / Abgang mit Grafik) – nur Admins',
  });

  commands.push({
    name: 'panel',
    description: 'Postet ein Bedien-Panel (Session, Aufstellung, Event, Transfers, Tester) – nur Admins',
    options: [{ name: 'typ', description: 'Welches Panel?', type: 3, required: true, choices: [
      { name: 'Session (Spielberichte starten/beenden)', value: 'session' },
      { name: 'Aufstellung', value: 'aufstellung' },
      { name: 'Event & anonyme Umfrage', value: 'event' },
      { name: 'Transfers', value: 'transfers' },
      { name: 'Tester-Bewerbung (roter Button)', value: 'tester' },
    ] }],
  });

  const url = guildId
    ? `https://discord.com/api/v10/applications/${appId}/guilds/${guildId}/commands`
    : `https://discord.com/api/v10/applications/${appId}/commands`;

  // Bereits registrierte Cup-Befehle (/ut-…) behalten, sonst würde der PUT sie löschen
  try {
    const existing = await fetch(url, { headers: { Authorization: `Bot ${token}` } }).then((r) => (r.ok ? r.json() : []));
    for (const c of existing) {
      if (String(c.name).startsWith('ut-') && !commands.some((x) => x.name === c.name)) {
        const { id, application_id, guild_id, version, ...keep } = c;
        commands.push(keep);
      }
    }
  } catch (e) { console.error('Cup-Befehle behalten:', e); }

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });

  const data = await res.json();

  return {
    statusCode: res.status,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data, null, 2),
  };
};
