package org.unividuell.countdown.core.community

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.internal.*
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@Transactional
class CommunityAccessTest(
    @Autowired val access: CommunityAccess,
    @Autowired val communityService: CommunityService,
    @Autowired val membership: MembershipService,
    @Autowired val users: UserRepository,
) {
    private fun user(login: String) = users.save(User(subject = System.nanoTime().toString(), githubLogin = login))

    @Test
    fun `non-member gets access denied (404 semantics)`() {
        communityService.create(user("admin").id!!, "Team")
        shouldThrow<CommunityAccessDeniedException> { access.requireActiveMember(user("stranger").id!!, false, "team") }
    }

    @Test
    fun `active non-admin can read but not admin`() {
        val cid = communityService.create(user("admin").id!!, "Team").id!!
        val pid = user("p").id!!; membership.accept(membership.generateInvite(cid).token, pid)
        access.requireActiveMember(pid, false, "team").slug shouldBe "team"
        shouldThrow<NotAdminException> { access.requireAdmin(pid, false, "team") }
    }

    @Test
    fun `a removed member is a stranger again`() {
        val cid = communityService.create(creatorUserId = user("admin").id!!, rawName = "Team").id!!
        val pid = user("p").id!!
        membership.accept(token = membership.generateInvite(cid).token, userId = pid)
        membership.remove(communityId = cid, userId = pid)
        shouldThrow<CommunityAccessDeniedException> {
            access.requireActiveMember(userId = pid, isSuperAdmin = false, slug = "team")
        }
    }

    @Test
    fun `super-admin overrides membership and admin`() {
        communityService.create(user("admin").id!!, "Team")
        access.requireAdmin(user("super").id!!, true, "team").slug shouldBe "team"
    }
}
