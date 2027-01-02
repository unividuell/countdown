package org.unividuell.countdown.core.community

import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.justRun
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.test.web.servlet.*
import org.unividuell.auth.test.withCsrfToken
import org.unividuell.countdown.core.TEST_USER_ID
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.internal.*
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.principalFor
import java.time.Instant
import java.util.UUID

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@AutoConfigureMockMvc
class MemberControllerTest(@Autowired val mockMvc: MockMvc) {
    @MockkBean lateinit var membership: MembershipService
    @MockkBean lateinit var access: CommunityAccess
    @MockkBean lateinit var memberList: MemberListService
    @MockkBean lateinit var roster: RosterService

    private val uid = TEST_USER_ID
    private fun community(slug: String) = Community(id = UUID.randomUUID(), name = "Team", slug = slug, createdBy = uid)

    @Test
    fun `admin generates an invite link`() {
        val c = community("team")
        every { access.requireAdmin(uid, false, "team") } returns c
        every { membership.generateInvite(c.id!!) } returns InviteInfo("tok123", Instant.parse("2030-01-01T00:00:00Z"))
        mockMvc.post("/api/communities/team/invite") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isOk() }; jsonPath("$.url") { value(org.hamcrest.Matchers.containsString("/join/tok123")) } }
    }

    @Test
    fun `accept of expired token returns 410`() {
        every { membership.accept("tok", uid) } throws InviteExpiredException()
        mockMvc.post("/api/communities/join/tok") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isGone() } }
    }

    @Test
    fun `accept returns the community to go to`() {
        every { membership.accept("tok", uid) } returns community("team")
        mockMvc.post("/api/communities/join/tok") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isOk() }; jsonPath("$.status") { doesNotExist() }; jsonPath("$.name") { value("Team") }; jsonPath("$.slug") { value("team") } }
    }

    @Test
    fun `accept by a removed member returns 403 and names the community`() {
        every { membership.accept(token = "tok", userId = uid) } throws RemovedFromCommunityException("Team")
        mockMvc.post("/api/communities/join/tok") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isForbidden() }; jsonPath("$.communityName") { value("Team") } }
    }

    @Test
    fun `GET members names the account behind each member, without the e-mail`() {
        val c = community("team")
        val alice = User(
            id = UUID.randomUUID(), subject = "2", githubLogin = "alice", displayName = "Ally", email = "a@example.org",
        )
        every { access.requireAdmin(userId = uid, isSuperAdmin = false, slug = "team") } returns c
        every { memberList.of(c.id!!) } returns listOf(
            MemberResponse(
                userId = alice.id!!,
                identity = MemberIdentityResolver.resolve(user = alice, displayName = null, bgColorHex = null),
                githubLogin = alice.githubLogin, githubName = null, provider = alice.provider,
                status = "ACTIVE", isAdmin = false, joinedAt = Instant.parse("2027-01-02T00:00:00Z"),
            ),
        )
        mockMvc.get("/api/communities/team/members") { with(principalFor()) }
            .andExpect {
                status { isOk() }
                jsonPath("$[0].identity.username") { value("Ally") }
                jsonPath("$[0].githubLogin") { value("alice") }
                jsonPath("$[0].email") { doesNotExist() }
            }
    }

    @Test
    fun `GET members is forbidden for a non-admin`() {
        every { access.requireAdmin(uid, false, "team") } throws NotAdminException()
        mockMvc.get("/api/communities/team/members") { with(principalFor()) }.andExpect {
            status { isForbidden() }
        }
    }

    @Test
    fun `readmit returns 204`() {
        val memberId = UUID.randomUUID()
        val c = community("team")
        every { access.requireAdmin(uid, false, "team") } returns c
        justRun { membership.readmit(communityId = c.id!!, userId = memberId) }
        mockMvc.post("/api/communities/team/members/$memberId/readmit") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isNoContent() } }
    }

    @Test
    fun `promote returns 204`() {
        val memberId = UUID.randomUUID()
        val c = community("team")
        every { access.requireAdmin(uid, false, "team") } returns c
        justRun { membership.promote(c.id!!, memberId) }
        mockMvc.post("/api/communities/team/members/$memberId/promote") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isNoContent() } }
    }

    @Test
    fun `demote returns 204`() {
        val memberId = UUID.randomUUID()
        val c = community("team")
        every { access.requireAdmin(uid, false, "team") } returns c
        justRun { membership.demote(c.id!!, memberId) }
        mockMvc.post("/api/communities/team/members/$memberId/demote") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isNoContent() } }
    }

    @Test
    fun `last-admin demote returns 409`() {
        val memberId = UUID.randomUUID()
        val c = community("team")
        every { access.requireAdmin(uid, false, "team") } returns c
        every { membership.demote(c.id!!, memberId) } throws LastAdminException()
        mockMvc.post("/api/communities/team/members/$memberId/demote") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isConflict() } }
    }

    @Test
    fun `remove (admin removing other) returns 204`() {
        val memberId = UUID.randomUUID()
        val c = community("team")
        every { access.requireAdmin(uid, false, "team") } returns c
        justRun { membership.remove(c.id!!, memberId) }
        mockMvc.delete("/api/communities/team/members/$memberId") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isNoContent() } }
    }

    @Test
    fun `self-leave (active member removing themselves) returns 204`() {
        val c = community("team")
        every { access.requireActiveMember(uid, false, "team") } returns c
        justRun { membership.leave(c.id!!, uid) }
        mockMvc.delete("/api/communities/team/members/$uid") { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isNoContent() } }
    }

    @Test
    fun `GET invite returns the current link for an admin`() {
        val c = community("team").copy(inviteToken = "tok9", inviteTokenExpiresAt = Instant.parse("2030-01-01T00:00:00Z"))
        every { access.requireAdmin(uid, false, "team") } returns c
        mockMvc.get("/api/communities/team/invite") { with(principalFor()) }.andExpect {
            status { isOk() }
            jsonPath("$.url") { value(org.hamcrest.Matchers.containsString("/join/tok9")) }
        }
    }

    @Test
    fun `GET invite returns 204 when there is no active link`() {
        every { access.requireAdmin(uid, false, "team") } returns community("team") // no token
        mockMvc.get("/api/communities/team/invite") { with(principalFor()) }.andExpect {
            status { isNoContent() }
        }
    }

    @Test
    fun `an anonymous visitor reads the invited community name and nothing else`() {
        every { membership.peek("A7K2MP") } returns community("team")
        mockMvc.get("/api/communities/join/A7K2MP")
            .andExpect {
                status { isOk() }
                jsonPath("$.name") { value("Team") }
                jsonPath("$.slug") { doesNotExist() }
                jsonPath("$.id") { doesNotExist() }
            }
    }

    @Test
    fun `peek of an expired code returns 410 without a session`() {
        every { membership.peek("A7K2MP") } throws InviteExpiredException()
        mockMvc.get("/api/communities/join/A7K2MP").andExpect { status { isGone() } }
    }

    @Test
    fun `peek of an unknown code returns 404 without a session`() {
        every { membership.peek("ZZZZZZ") } throws InviteNotFoundException()
        mockMvc.get("/api/communities/join/ZZZZZZ").andExpect { status { isNotFound() } }
    }

    @Test
    fun `accepting an invite still requires a session`() {
        // No stub for membership.accept; the request must not reach the controller.
        // Pass CSRF so authorization rules apply; without a principal, they reject with 401.
        mockMvc.post("/api/communities/join/A7K2MP") { with(withCsrfToken()) }
            .andExpect { status { isUnauthorized() } }
    }
}
