package org.unividuell.countdown.core.community

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.internal.CommunityAccessDeniedException
import org.unividuell.countdown.core.community.internal.CommunityMemberRepository
import org.unividuell.countdown.core.community.internal.CommunityService
import org.unividuell.countdown.core.community.internal.TagDrawing
import org.unividuell.countdown.core.community.internal.TrophyTagRepository
import org.unividuell.countdown.core.community.internal.TrophyTagService
import org.unividuell.countdown.core.iam.User
import org.unividuell.countdown.core.iam.internal.UserRepository
import java.util.UUID

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@Transactional
class TrophyTagIntegrationTest(
    @Autowired val tags: TrophyTagService,
    @Autowired val rows: TrophyTagRepository,
    @Autowired val communities: CommunityService,
    @Autowired val members: CommunityMemberRepository,
    @Autowired val users: UserRepository,
) {
    private val first = TagDrawing(version = 1, strokes = listOf(listOf(0, 0, 100, 50)), webs = listOf(listOf(0, 0, 0, 90)))
    private val second = TagDrawing(version = 1, strokes = listOf(listOf(7, 7)), webs = emptyList())

    private fun aUser(name: String): UUID = requireNotNull(
        users.save(User(subject = System.nanoTime().toString(), githubLogin = name, displayName = name)).id,
    )

    private fun aCommunity(): UUID =
        requireNotNull(communities.create(creatorUserId = aUser("owner"), rawName = "Trophy ${System.nanoTime()}").id)

    private fun join(communityId: UUID, name: String): UUID = aUser(name).also {
        members.save(CommunityMember(communityId = communityId, userId = it, status = MemberStatus.ACTIVE))
    }

    @Test
    fun `a stored tag comes back, a second one replaces it`() {
        val community = aCommunity()
        val fry = join(communityId = community, name = "Fry")

        tags.put(communityId = community, userId = fry, drawing = first)
        tags.get(communityId = community, userId = fry) shouldBe first

        tags.put(communityId = community, userId = fry, drawing = second)
        tags.get(communityId = community, userId = fry) shouldBe second
        rows.count() shouldBe 1
    }

    @Test
    fun `a tag belongs to one member`() {
        val community = aCommunity()
        val fry = join(communityId = community, name = "Fry")
        val leela = join(communityId = community, name = "Leela")

        tags.put(communityId = community, userId = fry, drawing = first)

        tags.get(communityId = community, userId = leela).shouldBeNull()
    }

    @Test
    fun `delete removes the tag, also when there is none`() {
        val community = aCommunity()
        val fry = join(communityId = community, name = "Fry")
        tags.put(communityId = community, userId = fry, drawing = first)

        tags.delete(communityId = community, userId = fry)
        tags.delete(communityId = community, userId = fry)

        tags.get(communityId = community, userId = fry).shouldBeNull()
    }

    @Test
    fun `a removed member is refused, their tag survives`() {
        val community = aCommunity()
        val fry = join(communityId = community, name = "Fry")
        tags.put(communityId = community, userId = fry, drawing = first)
        val row = requireNotNull(members.findByCommunityIdAndUserId(communityId = community, userId = fry))
        members.save(row.copy(status = MemberStatus.REMOVED))

        shouldThrow<CommunityAccessDeniedException> { tags.get(communityId = community, userId = fry) }
        rows.count() shouldBe 1
    }

    @Test
    fun `without a membership row every call is refused`() {
        val community = aCommunity()
        val bender = aUser("Bender")

        shouldThrow<CommunityAccessDeniedException> { tags.get(communityId = community, userId = bender) }
        shouldThrow<CommunityAccessDeniedException> { tags.put(communityId = community, userId = bender, drawing = first) }
        shouldThrow<CommunityAccessDeniedException> { tags.delete(communityId = community, userId = bender) }
    }

    @Test
    fun `leaving the community takes the tag along`() {
        val community = aCommunity()
        val fry = join(communityId = community, name = "Fry")
        tags.put(communityId = community, userId = fry, drawing = first)

        members.delete(requireNotNull(members.findByCommunityIdAndUserId(communityId = community, userId = fry)))

        rows.count() shouldBe 0
    }
}
