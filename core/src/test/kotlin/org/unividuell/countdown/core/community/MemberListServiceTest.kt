package org.unividuell.countdown.core.community

import io.kotest.matchers.shouldBe
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.junit.jupiter.api.Test
import org.unividuell.countdown.core.community.internal.CommunityMemberRepository
import org.unividuell.countdown.core.community.internal.MemberListService
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.UserQuery
import java.time.Instant
import java.util.UUID

class MemberListServiceTest {
    private val cid = UUID.randomUUID()
    private val amy = UUID.randomUUID()
    private val bob = UUID.randomUUID()
    private val eve = UUID.randomUUID()

    private val members = mockk<CommunityMemberRepository>()
    private val users = mockk<UserQuery>()
    private val service = MemberListService(members = members, users = users)

    private fun member(
        userId: UUID,
        joined: String,
        status: MemberStatus = MemberStatus.ACTIVE,
        displayName: String? = null,
    ) = CommunityMember(
        communityId = cid, userId = userId, status = status, displayName = displayName,
        createdAt = Instant.parse(joined),
    )

    @Test
    fun `lists the newest first, with the account behind the name`() {
        every { members.findByCommunityId(cid) } returns listOf(
            member(userId = amy, joined = "2026-12-14T00:00:00Z", displayName = "Zwerg"),
            member(userId = bob, joined = "2027-01-02T00:00:00Z"),
            member(userId = eve, joined = "2026-12-20T00:00:00Z", status = MemberStatus.REMOVED)
                .copy(updatedAt = Instant.parse("2026-12-20T00:00:00Z")),
        )
        every { users.findAllById(any()) } returns listOf(
            User(id = amy, subject = "1", githubLogin = "amy-gh", githubName = "Amy Muster"),
            User(id = bob, subject = "2", githubLogin = "bob42"),
            User(id = eve, subject = "3", githubLogin = "eve-x"),
        )

        val result = service.of(cid)

        result.map { it.githubLogin } shouldBe listOf("bob42", "eve-x", "amy-gh")
        result[2].identity.username shouldBe "Zwerg"
        result[2].githubName shouldBe "Amy Muster"
        result[1].status shouldBe "REMOVED"
        result[0].joinedAt shouldBe Instant.parse("2027-01-02T00:00:00Z")
        result[0].provider shouldBe "github"
        verify(exactly = 1) { users.findAllById(any()) }
    }

    @Test
    fun `lists the removed by when they were removed, not by when they joined`() {
        every { members.findByCommunityId(cid) } returns listOf(
            member(userId = amy, joined = "2026-12-20T00:00:00Z", status = MemberStatus.REMOVED)
                .copy(updatedAt = Instant.parse("2026-12-21T00:00:00Z")),
            member(userId = bob, joined = "2026-12-14T00:00:00Z", status = MemberStatus.REMOVED)
                .copy(updatedAt = Instant.parse("2027-01-02T00:00:00Z")),
        )
        every { users.findAllById(any()) } returns listOf(
            User(id = amy, subject = "1", githubLogin = "amy-gh"),
            User(id = bob, subject = "2", githubLogin = "bob42"),
        )

        service.of(cid).map { it.userId } shouldBe listOf(bob, amy)
    }

    @Test
    fun `leaves out a membership whose account is gone`() {
        every { members.findByCommunityId(cid) } returns listOf(
            member(userId = amy, joined = "2026-12-14T00:00:00Z"),
            member(userId = bob, joined = "2027-01-02T00:00:00Z"),
        )
        every { users.findAllById(any()) } returns listOf(User(id = amy, subject = "1", githubLogin = "amy-gh"))

        service.of(cid).map { it.userId } shouldBe listOf(amy)
    }
}
