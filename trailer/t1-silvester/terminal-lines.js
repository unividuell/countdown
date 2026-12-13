// The terminal shot: Firebase out, the own stack booting. Log lines are cut from a real local boot
// (docker compose + Spring), trimmed to fit the frame; no hosts, paths or dataset details. It ends
// mid-boot on purpose: the point is the boot, not "Started".
// `at` = seconds into the shot. Logs land on half beats (0.2727 s) from the second bar on.
;(() => {
  const HALF = 0.5453 / 2
  const logs = [
    ' ✔ Container countdown-postgres-1  Started',
    ' ✔ Container countdown-postgres-1  Healthy',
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
    ...logs.map((text, i) => ({ at: 2.181 + i * HALF, text, kind: 'log' })),
  ]
})()
