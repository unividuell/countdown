# Beitritt ohne Bestätigung: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Einladungslink macht sofort zum Mitglied; Admins entfernen mit Sperre und lassen wieder zu.

**Architecture:** `MemberStatus` wird `ACTIVE | REMOVED`. Die Zeile eines Entfernten bleibt und ist die Sperre. Die Mitgliederliste baut ein eigener Service aus Mitgliedschaft und User; alles rund um offene Anfragen verschwindet aus Backend und Frontend.

**Tech Stack:** Spring Boot, Kotlin, Spring Data JDBC, mockk + kotest; Vue 3, TypeScript, Vitest, luxon.

**Spec:** `docs/superpowers/specs/2027-01-02-join-without-approval-design.md`

## Global Constraints

- Keine Migration. Keine E-Mail in der Antwort der Mitgliederliste.
- Code, Kommentare, Commits englisch; Oberflächentexte deutsch mit `„…“`.
- Kotlin: ab zwei Argumenten benannt (`.claude/guidelines/kotlin.md`).
- Mobile zuerst, 44px Tippfläche, kein `dark:`.
- Commit-Regeln aus `CLAUDE.md`; Trailer `Co-Authored-By: Claude <noreply@anthropic.com>`. Nicht pushen.
- Pfadkürzel: `CORE` = `core/src/main/kotlin/org/unividuell/countdown/core`, `CTEST` = `core/src/test/kotlin/org/unividuell/countdown/core`, `WEB` = `webapp-vue/src`.

## Review Focus

1. Entfernter Admin wird wieder zugelassen: kommt ohne Adminrecht zurück (Task 1).
2. Entfernter öffnet einen *neu* erzeugten Link: bleibt draußen (Task 1).
3. Entfernter Super-Admin ruft „austreten“ auf: Die Sperre darf dadurch nicht gelöscht werden (Task 1).
4. Ein 403 ohne Community-Namen (etwa CSRF) darf nicht „Du wurdest entfernt“ behaupten (Task 3).
5. Beitritt zur zweiten Community: Die Community-Liste im Speicher muss neu laden, sonst hält das Profil die Person für Mitglied nur einer Community (Task 3).

---

### Task 1: Mitgliedschaft im Backend

**Files:**
- Modify: `CORE/community/CommunityMember.kt`, `CORE/community/internal/{MembershipService,MemberController,MemberProfileService,TrophyTagService,CommunityController,CommunityDtos,CommunityExceptions,CommunityExceptionHandler,CommunityMemberRepository}.kt`
- Test: `CTEST/community/{MembershipServiceInviteTest,MembershipServiceAdminTest,MemberControllerTest,MemberProfileServiceTest,CommunityControllerTest,CommunityAccessTest,CommunityMemberRepositoryTest,EditionArchiverTest,RosterEndpointTest,SuperAdminOverviewServiceTest}.kt`

**Interfaces — Produces:**
- `enum class MemberStatus { ACTIVE, REMOVED }`
- `MembershipService.accept(token: String, userId: UUID): Community` (`AcceptResult` entfällt)
- `MembershipService.readmit(communityId: UUID, userId: UUID)` (`approve` entfällt)
- `class RemovedFromCommunityException(val communityName: String) : RuntimeException`
- `data class AcceptResponse(val name: String, val slug: String)`
- `POST /api/communities/{slug}/members/{userId}/readmit` → 204
- `CommunityResponse` ohne `pendingCount`

- [ ] **Step 1: Failing tests.** In `MembershipServiceInviteTest` den PENDING-Test ersetzen; übrige `JoinedPending`-Prüfungen werden `.slug shouldBe "team"`:

```kotlin
@Test
fun `accept admits at once, and again without a second row`() {
    val cid = communityService.create(creatorUserId = user("admin").id!!, rawName = "Team").id!!
    val token = service.generateInvite(cid).token
    val joinerId = user("joiner").id!!
    service.accept(token = token, userId = joinerId).id shouldBe cid
    service.accept(token = token, userId = joinerId).id shouldBe cid
    members.findByCommunityIdAndUserId(communityId = cid, userId = joinerId)!!.status shouldBe MemberStatus.ACTIVE
}

@Test
fun `a removed member stays out, with the old link and with a new one`() {
    val cid = communityService.create(creatorUserId = user("admin").id!!, rawName = "Team").id!!
    val token = service.generateInvite(cid).token
    val joinerId = user("joiner").id!!
    service.accept(token = token, userId = joinerId)
    service.remove(communityId = cid, userId = joinerId)
    shouldThrow<RemovedFromCommunityException> { service.accept(token = token, userId = joinerId) }
        .communityName shouldBe "Team"
    val fresh = service.generateInvite(cid).token
    shouldThrow<RemovedFromCommunityException> { service.accept(token = fresh, userId = joinerId) }
}

@Test
fun `whoever left may come back through the link`() {
    val cid = communityService.create(creatorUserId = user("admin").id!!, rawName = "Team").id!!
    val token = service.generateInvite(cid).token
    val joinerId = user("joiner").id!!
    service.accept(token = token, userId = joinerId)
    service.leave(communityId = cid, userId = joinerId)
    members.findByCommunityIdAndUserId(communityId = cid, userId = joinerId) shouldBe null
    service.accept(token = token, userId = joinerId).id shouldBe cid
}
```

In `MembershipServiceAdminTest` den `approve`-Test ersetzen und den `approve`-Aufruf im Promote-Test streichen:

```kotlin
@Test
fun `remove blocks and drops admin, readmit restores a plain member with their profile`() {
    val cid = communityService.create(creatorUserId = user("admin").id!!, rawName = "Team").id!!
    val pid = user("player").id!!
    service.accept(token = service.generateInvite(cid).token, userId = pid)
    service.promote(communityId = cid, userId = pid)
    val row = members.findByCommunityIdAndUserId(communityId = cid, userId = pid)!!
    members.save(row.copy(displayName = "Zwerg"))

    service.remove(communityId = cid, userId = pid)
    val removed = members.findByCommunityIdAndUserId(communityId = cid, userId = pid)!!
    removed.status shouldBe MemberStatus.REMOVED
    removed.isAdmin shouldBe false

    service.readmit(communityId = cid, userId = pid)
    val back = members.findByCommunityIdAndUserId(communityId = cid, userId = pid)!!
    back.status shouldBe MemberStatus.ACTIVE
    back.isAdmin shouldBe false
    back.displayName shouldBe "Zwerg"
}

@Test
fun `a removed member can neither be promoted nor leave the block behind`() {
    val cid = communityService.create(creatorUserId = user("admin").id!!, rawName = "Team").id!!
    val pid = user("player").id!!
    service.accept(token = service.generateInvite(cid).token, userId = pid)
    service.remove(communityId = cid, userId = pid)
    shouldThrow<IllegalArgumentException> { service.promote(communityId = cid, userId = pid) }
    shouldThrow<IllegalArgumentException> { service.leave(communityId = cid, userId = pid) }
    members.findByCommunityIdAndUserId(communityId = cid, userId = pid)!!.status shouldBe MemberStatus.REMOVED
}
```

In `MemberControllerTest`: `accept` liefert `community("team")`, geprüft werden `$.name`, `$.slug` und `$.status` mit `doesNotExist()`. Der `approve`-Test wird zu `readmit`. Neu:

```kotlin
@Test
fun `accept by a removed member returns 403 and names the community`() {
    every { membership.accept(token = "tok", userId = uid) } throws RemovedFromCommunityException("Team")
    mockMvc.post("/api/communities/join/tok") { with(principalFor()); with(withCsrfToken()) }
        .andExpect { status { isForbidden() }; jsonPath("$.communityName") { value("Team") } }
}
```

In `MemberProfileServiceTest`: `put` mit `row.copy(status = MemberStatus.REMOVED)` wirft `CommunityAccessDeniedException`.

Bestehende Tests nachziehen:
- `EditionArchiverTest`, `RosterEndpointTest`, `SuperAdminOverviewServiceTest`: `PENDING` → `REMOVED`.
- `CommunityControllerTest`: `pendingCount`-Prüfungen und `countByCommunityIdAndStatus`-Stubs raus, samt `memberRepo`, falls danach ungenutzt.
- `CommunityMemberRepositoryTest`: `counts pending members` löschen.
- `CommunityAccessTest`: `approve`-Aufruf raus; neuer Test: Entfernte bekommen `CommunityAccessDeniedException`.

- [ ] **Step 2: Fehlschlag prüfen.** `cd core && ./mvnw test -Dtest='Member*Test,Community*Test,EditionArchiverTest,RosterEndpointTest,SuperAdminOverviewServiceTest'` → Compile-Fehler (`REMOVED`, `readmit`).

- [ ] **Step 3: Implementieren.**
- `accept`: keine Zeile → `ACTIVE` speichern; `ACTIVE` → nur zurückgeben; `REMOVED` → werfen.
- `remove`: Schutz des letzten Admins wie bisher, dann `status = REMOVED, isAdmin = false` speichern.
- `leave`: eigener Rumpf statt Aufruf von `remove`; derselbe Schutz, dann Zeile löschen.
- `readmit`: `status = ACTIVE`.
- `promote`, `demote`, `leave` verlangen `ACTIVE`, sonst `IllegalArgumentException` (400).
- `MemberProfileService.requireRow` und `TrophyTagService.memberId` verlangen `ACTIVE`.
- Exception-Handler: 403-`ProblemDetail` mit `setProperty("communityName", e.communityName)`.
- `pendingCount` samt `countByCommunityIdAndStatus` und ungenutztem `memberRepo` im `CommunityController` entfernen.

- [ ] **Step 4: Grün prüfen.** Befehl aus Step 2 → PASS.

- [ ] **Step 5: Commit** „Admit at once and block removed members“.

### Task 2: Mitgliederliste im Backend

**Files:**
- Create: `CORE/community/internal/MemberListService.kt`
- Modify: `CORE/community/internal/{MemberController,CommunityDtos}.kt`
- Test: Create `CTEST/community/MemberListServiceTest.kt`; Modify `MemberControllerTest.kt`

**Interfaces — Produces:**

```kotlin
data class MemberResponse(
    val userId: UUID, val identity: MemberIdentity,
    val githubLogin: String, val githubName: String?, val provider: String,
    val status: String, val isAdmin: Boolean, val joinedAt: Instant?,
)

@Service
class MemberListService(private val members: CommunityMemberRepository, private val users: UserQuery) {
    fun of(communityId: UUID): List<MemberResponse>
}
```

- [ ] **Step 1: Failing test** in `MemberListServiceTest` (mockk, kein Spring). Drei Zeilen: Amy, aktiv, beigetreten 2026-12-14, `displayName = "Zwerg"`; Bob, aktiv, 2027-01-02; Eve, `REMOVED`, 2026-12-20. Prüfungen:

```kotlin
result.map { it.githubLogin } shouldBe listOf("bob42", "eve-x", "amy-gh") // newest first
result[2].identity.username shouldBe "Zwerg"
result[2].githubName shouldBe "Amy Muster"
result[1].status shouldBe "REMOVED"
result[0].joinedAt shouldBe Instant.parse("2027-01-02T00:00:00Z")
result[0].provider shouldBe "github"
verify(exactly = 1) { users.findAllById(any()) }
```

Zweiter Test: Eine Mitgliedschaft ohne User-Zeile fehlt in der Liste. Der Fremdschlüssel kaskadiert, der Fall ist nur ein Wettlauf; `RosterService` hält es genauso.

- [ ] **Step 2: Fehlschlag prüfen.** `./mvnw test -Dtest=MemberListServiceTest` → Compile-Fehler.

- [ ] **Step 3: Implementieren.** Ein Batch-Aufruf für die User, Identität über `MemberIdentityResolver.resolve`, Sortierung `createdAt` absteigend, dann `userId`. Der Controller prüft `requireAdmin` und reicht durch; `memberRepo` und `userQuery` entfallen dort. In `MemberControllerTest` ersetzt ein Test mit gemocktem `MemberListService` die beiden Listentests und prüft `$[0].identity.username`, `$[0].githubLogin` und `$[0].email` mit `doesNotExist()`.

- [ ] **Step 4: Grün prüfen.** `./mvnw test` (volle Suite) → PASS.

- [ ] **Step 5: Commit** „List members with GitHub name and join date“.

### Task 3: Beitrittsseite, Anfragen entfernen

**Files:**
- Delete: `WEB/pages/c/[slug]/requests.vue`, `WEB/pages/c/[slug]/__tests__/requests.spec.ts`
- Modify: `WEB/api/{types,communities}.ts`, `WEB/pages/join/[token].vue`, `WEB/nav/NavDrawer.vue`, `WEB/communities/{context,routeData,routes}.ts`, `WEB/pages/super-admin/communities.vue`, `webapp-vue/typed-router.d.ts` (wird generiert)
- Test: `token.spec.ts`, `NavDrawer.spec.ts`, `routes.spec.ts`, `super-admin/__tests__/communities.spec.ts` und jede Spec, die `grep -rl pendingCount webapp-vue/src` nennt

**Interfaces:**
- Consumes: `AcceptResponse`, 403 mit `communityName`, `…/readmit` aus Task 1.
- Produces: `AcceptResponse { name; slug }`; `readmitMember(slug: string, userId: string)` statt `approveMember`; `status: 'ACTIVE' | 'REMOVED'` in `MemberResponse` und `SuperAdminMember`.

- [ ] **Step 1: Failing tests.** In `token.spec.ts` `useCommunities` mocken (`refresh: refreshList`, liefert ein aufgelöstes Promise). Die Tests zu `JOINED_PENDING` und `ALREADY_ACTIVE` ersetzen:

```ts
it('joins and goes straight to the community', async () => {
  vi.spyOn(api, 'joinByToken').mockResolvedValue({ name: 'Team', slug: 'team' })
  mount(await page())
  await flushPromises()
  expect(refreshList).toHaveBeenCalled()
  expect(replace).toHaveBeenCalledWith('/c/team/')
})

it('tells a removed member who can let them back in', async () => {
  vi.spyOn(api, 'joinByToken').mockRejectedValue(
    new ApiError(403, 'forbidden', { communityName: 'Team' }),
  )
  const w = mount(await page())
  await flushPromises()
  expect(w.text()).toContain(
    'Du wurdest aus „Team“ entfernt. Nur ein Spielleiter kann dich wieder zulassen.',
  )
})

it('claims no removal on a 403 that names no community', async () => {
  vi.spyOn(api, 'joinByToken').mockRejectedValue(new ApiError(403, 'forbidden'))
  const w = mount(await page())
  await flushPromises()
  expect(w.text()).not.toContain('entfernt')
  expect(w.text()).toContain('Der Beitritt hat nicht geklappt. Bitte lade die Seite neu.')
})
```

Dazu ein Test: Schlägt `refreshList` fehl, wird trotzdem weitergeleitet.

`NavDrawer.spec.ts`: Die beiden Punkt-Tests und die beiden Zähler-Tests weichen einem Test, der die Admin-Links als `images, audio, members, settings` erwartet. Im Super-Admin-Test wird `PENDING`/„ausstehend“ zu `REMOVED`/„entfernt“. `slug-shell.spec.ts` und `routeData.spec.ts` nutzen `pendingCount` als Frische-Nachweis: dort auf `name` umstellen, Aussage erhalten. `routes.spec.ts`: `requests` → `members`. Sonst nur das Feld streichen. In `members.spec.ts` wird Bob `REMOVED`.

- [ ] **Step 2: Fehlschlag prüfen.** `cd webapp-vue && pnpm install && pnpm test` → die neuen Tests scheitern.

- [ ] **Step 3: Implementieren.** Auf der Beitrittsseite entfällt der Zustand `pending`; nach Erfolg `refresh()` anstoßen, Fehler loggen, nicht abwarten, dann `router.replace`. Im Drawer entfallen Link, Zähler, Punkt und der Zusatz in `toggleLabel`.

- [ ] **Step 4: Grün prüfen.** `pnpm test && pnpm typecheck && pnpm lint` → PASS, kein `warning` in der Ausgabe. `grep -rniE "pendingCount|approveMember|JOINED_PENDING|'requests'" src typed-router.d.ts` → leer.

- [ ] **Step 5: Commit** „Join through the link without waiting“.

### Task 4: Mitgliederseite

**Files:**
- Modify: `WEB/pages/c/[slug]/members.vue`, `WEB/api/types.ts`
- Test: `WEB/pages/c/[slug]/__tests__/members.spec.ts`

**Interfaces:**
- Consumes: JSON aus Task 2, `readmitMember` aus Task 3, `Avatar` (`shortName`, `bgColorHex`, `size="sm"`).
- Produces: `MemberResponse { userId; identity: IdentityView; githubLogin; githubName: string | null; provider: string; status; isAdmin; joinedAt: string | null }`

- [ ] **Step 1: Failing tests.** Daten: Amy (`github`, `amy-gh`, GitHub-Name „Amy Muster“, Admin, `2027-01-01T23:30:00Z`), Bob (`test`, `bob42`, GitHub-Name gleich dem angezeigten „Bob“), Eve (`REMOVED`). Testmarken: `member`, `removed-member`, `github-link`, `github-name`, `remove`, `readmit`.

```ts
const rows = w.findAll('[data-test=member]')
expect(rows).toHaveLength(2)
expect(rows[0]!.get('[data-test=github-link]').attributes('href')).toBe('https://github.com/amy-gh')
expect(rows[0]!.get('[data-test=github-name]').text()).toBe('Amy Muster')
expect(rows[0]!.text()).toContain('seit 2. Jan. 2027') // the community's zone, not UTC
expect(rows[1]!.find('[data-test=github-link]').exists()).toBe(false) // a test account
expect(rows[1]!.text()).toContain('bob42')
expect(rows[1]!.find('[data-test=github-name]').exists()).toBe(false)
expect(w.findAll('[data-test=removed-member]')).toHaveLength(1)
```

Weitere Tests:
- „Entfernen“ ruft `removeMember('team', …)`, „Wieder zulassen“ `readmitMember('team', 'u3')`; danach lädt die Liste neu.
- Ohne Entfernte fehlt die Überschrift „Entfernt“.
- Ein 409 zeigt „Die Community braucht mindestens einen Admin.“

- [ ] **Step 2: Fehlschlag prüfen.** `pnpm vitest run members.spec` → FAIL.

- [ ] **Step 3: Implementieren** nach der Skizze in der Spec. Reihenfolge wie vom Server. Datum: luxon, Zone `community.value.edition?.targetTimezone ?? 'Europe/Berlin'`, `setLocale('de')`, `d. MMM yyyy`. Link mit `target="_blank" rel="noopener"`. Knöpfe `min-h-11`, in eigener Zeile unter den Angaben; lange Namen brechen um (`min-w-0 break-words`).

- [ ] **Step 4: Grün prüfen.** `pnpm test && pnpm typecheck && pnpm lint` → PASS, keine Warnung.

- [ ] **Step 5: Commit** „Show who is behind each member“.

### Task 5: Richtlinien und Abnahme

**Files:** Modify `.claude/guidelines/multi-tenancy.md`, `.claude/guidelines/frontend-routing.md`

- [ ] **Step 1: Richtlinien.** In `multi-tenancy.md` unter „Backend conventions“:

```markdown
- **A membership row is not a membership.** `REMOVED` keeps the row: it is the block that stops the
  invite link, and it holds the profile for a return. Read `status`, never mere existence. Leaving
  deletes the row, so whoever left may come back.
```

In `frontend-routing.md` `pendingCount` aus der Aufzählung und `requests.vue` aus dem Beispiel streichen.

- [ ] **Step 2: Volle Läufe.** `cd core && ./mvnw clean test`; `cd webapp-vue && pnpm test && pnpm build && pnpm lint` → alles grün, keine Warnung.

- [ ] **Step 3: Durchspielen.** Lokale `PENDING`-Zeilen löschen (SQL in der Spec), Backend und Frontend aus diesem Worktree starten. Mit Testkonten bei 390px Breite: Link öffnen → drin; entfernen → Link zeigt den Hinweis; wieder zulassen → drin; austreten → Link geht wieder.

- [ ] **Step 4: Commit** „Record that a row is not a membership“. Das `DELETE` aus der Spec gehört später in die PR-Beschreibung, für Staging und Prod **vor** dem Ausrollen.
