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
class MembershipServiceAdminTest(
    @Autowired val service: MembershipService,
    @Autowired val communityService: CommunityService,
    @Autowired val members: CommunityMemberRepository,
    @Autowired val users: UserRepository,
) {
    private fun user(login: String) = users.save(User(subject = System.nanoTime().toString(), githubLogin = login))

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

    @Test
    fun `promote and demote toggle is_admin`() {
        val adminId = user("admin").id!!; val cid = communityService.create(adminId, "Team").id!!
        val pid = user("player").id!!; service.accept(service.generateInvite(cid).token, pid)
        service.promote(cid, pid)
        members.findByCommunityIdAndUserId(cid, pid)!!.isAdmin shouldBe true
        service.demote(cid, pid)
        members.findByCommunityIdAndUserId(cid, pid)!!.isAdmin shouldBe false
    }

    @Test
    fun `cannot demote, remove or leave the last admin`() {
        val adminId = user("admin").id!!; val cid = communityService.create(adminId, "Team").id!!
        shouldThrow<LastAdminException> { service.demote(cid, adminId) }
        shouldThrow<LastAdminException> { service.remove(cid, adminId) }
        shouldThrow<LastAdminException> { service.leave(cid, adminId) }
    }
}
