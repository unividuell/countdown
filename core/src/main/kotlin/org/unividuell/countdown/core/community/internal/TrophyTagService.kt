package org.unividuell.countdown.core.community.internal

import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.community.MemberStatus
import tools.jackson.databind.ObjectMapper
import java.util.UUID

/** The caller's own tag for the trophy. Refuses without an active membership, like [MemberProfileService]. */
@Service
class TrophyTagService(
    private val members: CommunityMemberRepository,
    private val tags: TrophyTagRepository,
    private val mapper: ObjectMapper,
) {

    @Transactional(readOnly = true)
    fun get(communityId: UUID, userId: UUID): TagDrawing? =
        tags.findByMemberId(memberId(communityId = communityId, userId = userId))
            ?.let { mapper.treeToValue(it.drawing, TagDrawing::class.java) }

    @Transactional
    fun put(communityId: UUID, userId: UUID, drawing: TagDrawing) {
        tags.store(
            memberId = memberId(communityId = communityId, userId = userId),
            drawing = mapper.writeValueAsString(drawing),
        )
    }

    @Transactional
    fun delete(communityId: UUID, userId: UUID) {
        tags.deleteByMemberId(memberId(communityId = communityId, userId = userId))
    }

    private fun memberId(communityId: UUID, userId: UUID): UUID =
        members.findByCommunityIdAndUserId(communityId = communityId, userId = userId)
            ?.takeIf { it.status == MemberStatus.ACTIVE }?.id
            ?: throw CommunityAccessDeniedException()
}
