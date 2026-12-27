// The terminal shot: Firebase out, the own stack booting. Log lines are cut from a real restart of
// the staging stack (docker compose logs, all services), trimmed to fit the frame; no hosts, paths,
// datasets or game content.
// `at` = seconds into the shot.
;(() => {
  const QUARTER = 0.5453 / 4
  const started = ['countdown-postgres', 'countdown-core-1', 'countdown-web', 'countdown-db-backup-1', 'countdown-db-monitor-role-1']
  // Long enough to still run under the next shot's holes: the scroll never stops in sight.
  const logs = [
    'postgres | LOG:  starting PostgreSQL 18.7',
    'postgres | LOG:  listening on IPv4 address "0.0.0.0", port 5432',
    'postgres | LOG:  listening on IPv6 address "::", port 5432',
    'web      | {"level":"info","msg":"using config from file"}',
    'web      | {"level":"info","msg":"server running"}',
    'postgres | LOG:  database system is ready to accept connections',
    'backup   | postgres:5432 - accepting connections',
    'monitor  | monitor role ready',
    'core     | Calculated JVM Memory Configuration: -Xmx1466077K',
    'core     | Starting CoreApplicationKt using Java 25.0.5',
    'core     | The following 1 profile is active: "production"',
    'core     | Bootstrapping Spring Data JDBC repositories in DEFAULT mode.',
    'core     | Found 12 JDBC repository interfaces.',
    'core     | Tomcat initialized with port 8080 (http)',
    'core     | Starting service [Tomcat]',
    'core     | Starting Servlet engine: [Apache Tomcat/11.0.27]',
    'core     | Root WebApplicationContext: initialization completed in 3056 ms',
    'core     | HikariPool-1 - Starting...',
    'core     | HikariPool-1 - Added connection org.postgresql.jdbc.PgConnection@3934129e',
    'core     | HikariPool-1 - Start completed.',
    'core     | Successfully validated 2 migrations (execution time 00:00.013s)',
    'core     | Current version of schema "public": 2',
    'core     | Successfully validated 4 migrations (execution time 00:00.003s)',
    'core     | Current version of schema "public": 3',
    'core     | Successfully validated 8 migrations (execution time 00:00.004s)',
    'core     | Current version of schema "public": 7',
    'core     | Schema "public" is up to date. No migration necessary.',
    "core     | Exposing 1 endpoint beneath base path '/actuator'",
    "core     | Tomcat started on port 8080 (http) with context path '/'",
    'core     | Started CoreApplicationKt in 13.269 seconds (process running for 13.467)',
    "core     | Initializing Spring DispatcherServlet 'dispatcherServlet'",
    "core     | Initializing Servlet 'dispatcherServlet'",
    'core     | Completed initialization in 2 ms',
    'web      | {"level":"info","msg":"handled request","status":200}',
    'web      | {"level":"info","msg":"handled request","status":200}',
    'postgres | LOG:  checkpoint starting: time',
    'web      | {"level":"info","msg":"handled request","status":200}',
    'postgres | LOG:  checkpoint complete: wrote 3 buffers (0.0%)',
    'web      | {"level":"info","msg":"handled request","status":304}',
    'web      | {"level":"info","msg":"handled request","status":200}',
    'web      | {"level":"info","msg":"handled request","status":200}',
    'web      | {"level":"info","msg":"handled request","status":200}',
  ]
  // figlet's standard font, as `figlet RIP` prints it.
  const rip = [
    ' ____  ___ ____  ',
    '|  _ \\|_ _|  _ \\ ',
    '| |_) || || |_) |',
    '|  _ < | ||  __/ ',
    '|_| \\_\\___|_|    ',
  ]
  // The shot starts on hit 5, three bars before the drop: Firebase works a moment and goes, RIP, then
  // the prompt waits with a blinking cursor. On the drop `ssh meine-kiste` types in; on the own box
  // the stack comes up (apt's bar right under the command) and its logs follow in the same command.
  const DROP = 3 * 2.1812
  const UP = DROP + 1.9
  window.TERMINAL_LINES = [
    { at: 0.2, text: 'firebase hosting:sites:delete huettehuette', kind: 'cmd' },
    { at: 1.75, kind: 'busy', until: 2.9, period: 1.1, width: 24, done: '✔ Site huettehuette deleted. Bye bye' },
    { at: 3.1, text: 'rm firebase.json', kind: 'cmd' },
    { at: 3.85, text: 'figlet RIP', kind: 'cmd' },
    ...rip.map((text) => ({ at: 4.3, text, kind: 'log' })),
    { at: 4.5, typeAt: DROP, cps: 40, text: 'ssh meine-kiste', kind: 'cmd' },
    { at: DROP + 0.55, text: 'Welcome', kind: 'log' },
    { at: DROP + 0.85, cps: 48, text: 'docker compose up -d && docker compose logs -f', kind: 'cmd' },
    { at: UP, kind: 'progress', until: UP + 1.6 },
    ...started.map((name, i) => ({ at: UP + 0.25 + i * 0.3, text: ` ✔ Container ${name.padEnd(27)} Started`, kind: 'log' })),
    ...logs.map((text, i) => ({ at: UP + 1.9 + i * QUARTER, text, kind: 'log' })),
  ]
})()
