// The terminal shot: Firebase out, the own stack booting. Log lines are cut from a real restart of
// the staging stack (docker compose logs, all services), trimmed to fit the frame; no hosts, paths,
// datasets or game content. A progress bar rides under the last line and is full at the end.
// `at` = seconds into the shot.
;(() => {
  const QUARTER = 0.5453 / 4
  const started = ['countdown-postgres', 'countdown-core-1', 'countdown-web', 'countdown-db-backup-1', 'countdown-db-monitor-role-1']
  const logs = [
    'postgres | LOG:  starting PostgreSQL 18.7',
    'postgres | LOG:  listening on IPv4 address "0.0.0.0", port 5432',
    'web      | {"level":"info","msg":"using config from file"}',
    'web      | {"level":"info","msg":"server running"}',
    'postgres | LOG:  database system is ready to accept connections',
    'backup   | postgres:5432 - accepting connections',
    'monitor  | monitor role ready',
    'core     | Calculated JVM Memory Configuration: -Xmx1466077K',
    'core     | Starting CoreApplicationKt using Java 25.0.5',
    'core     | Found 12 JDBC repository interfaces.',
    'core     | Tomcat initialized with port 8080 (http)',
    'core     | Starting Servlet engine: [Apache Tomcat/11.0.27]',
    'core     | HikariPool-1 - Start completed.',
    'core     | Successfully validated 8 migrations',
    'core     | Schema "public" is up to date.',
    'core     | Successfully validated 4 migrations',
    'core     | Schema "public" is up to date.',
    "core     | Exposing 1 endpoint beneath base path '/actuator'",
    'core     | Tomcat started on port 8080 (http)',
  ]
  // The shot starts on hit 6, two bars before the drop: Firebase goes, then the prompt waits with a
  // blinking cursor. On the drop `docker compose up -d` types in and the stack comes up.
  const DROP = 2 * 2.1812
  const HALF = 0.5453 / 2
  window.TERMINAL_LINES = [
    { at: 0.3, text: 'firebase hosting:sites:delete huettehuette', kind: 'cmd' },
    { at: 2.0, text: 'rm firebase.json', kind: 'cmd' },
    { at: 2.8, typeAt: DROP, cps: 45, text: 'docker compose up -d', kind: 'cmd' },
    ...started.map((name, i) => ({ at: DROP + 0.55 + i * QUARTER, text: ` ✔ Container ${name.padEnd(27)} Started`, kind: 'log' })),
    { at: DROP + 1.4, cps: 45, text: 'docker compose logs -f', kind: 'cmd' },
    { at: DROP + 2.0, kind: 'progress', until: DROP + 7.6, width: 30 },
    ...logs.map((text, i) => ({ at: DROP + 2.0 + i * HALF * 1.1, text, kind: 'log' })),
  ]
})()
