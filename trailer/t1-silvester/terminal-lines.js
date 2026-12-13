// The terminal shot: Firebase out, the own stack booting. Log lines are cut from a real local boot
// (docker compose + Spring), trimmed to fit the frame; no hosts, paths or dataset details. It ends
// mid-boot on purpose: the point is the boot, not "Started".
// `at` = seconds into the shot. The services come up as progress bars, staggered by quarter beats
// from the second bar on (container names as in the real stack); then the logs stream, one per
// quarter beat.
;(() => {
  const QUARTER = 0.5453 / 4
  const services = [
    ['countdown-postgres', 1.9, 'Healthy'],
    ['countdown-db-backup-1', 1.2, 'Started'],
    ['countdown-core-1', 2.2, 'Started'],
    ['countdown-web', 1.6, 'Started'],
    ['countdown-db-monitor-role-1', 0.9, 'Started'],
  ]
  const logs = [
    'LOG:  starting PostgreSQL 18.6',
    'LOG:  listening on port 5432',
    'LOG:  database system is ready to accept connections',
    'INFO  Starting CoreApplicationKt using Java 25',
    'INFO  Bootstrapping Spring Data JDBC repositories',
    'INFO  Found 12 JDBC repository interfaces',
    'INFO  Tomcat initialized with port 8080 (http)',
    'INFO  Starting Servlet engine: [Apache Tomcat/11.0.27]',
    'INFO  HikariPool-1 - Start completed.',
    'INFO  Flyway: Successfully validated 8 migrations',
    'INFO  Flyway: Schema "public" is up to date',
    'INFO  Flyway: Successfully validated 4 migrations',
    'INFO  Flyway: Schema "public" is up to date',
    'INFO  Root WebApplicationContext: initialization completed',
    'INFO  Exposing 1 endpoint beneath base path /actuator',
  ]
  window.TERMINAL_LINES = [
    { at: 0.25, text: 'rm firebase.json', kind: 'cmd' },
    { at: 1.35, text: 'docker compose up -d', kind: 'cmd' },
    ...services.map(([text, dur, done], i) => ({ at: 2.181 + i * QUARTER, kind: 'bar', text, dur, done, pad: 27, width: 11 })),
    { at: 5.0, text: 'docker compose logs -f', kind: 'cmd' },
    ...logs.map((text, i) => ({ at: 5.9 + i * QUARTER, text, kind: 'log' })),
  ]
})()
