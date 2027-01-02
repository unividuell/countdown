package org.unividuell.countdown.core.community.internal

import org.springframework.stereotype.Service
import org.unividuell.countdown.core.community.CommunityMember
import org.unividuell.countdown.core.community.MemberStatus
import org.unividuell.countdown.core.iam.UserQuery
import java.time.Instant
import java.util.UUID

/**
 * The admin's view of who is in, and who was removed. Newest first: nobody approves a join any
 * more, so a stranger has to catch the eye here.
 */
@Service
class MemberListService(
    private val members: CommunityMemberRepository,
    private val users: UserQuery,
) {
    fun of(communityId: UUID): List<MemberResponse> {
        val rows = members.findByCommunityId(communityId)
        val usersById = users.findAllById(rows.map { it.userId }).associateBy { it.id }

        return rows
            .sortedWith(
                compareByDescending<CommunityMember> { it.since() ?: Instant.EPOCH }.thenBy { it.userId },
            )
            .mapNotNull { member ->
                val user = usersById[member.userId] ?: return@mapNotNull null
                MemberResponse(
                    userId = member.userId,
                    identity = MemberIdentityResolver.resolve(
                        user = user,
                        displayName = member.displayName,
                        bgColorHex = member.bgColorHex,
                    ),
                    githubLogin = user.githubLogin,
                    githubName = user.githubName,
                    provider = user.provider,
                    status = member.status.name,
                    isAdmin = member.isAdmin,
                    joinedAt = member.createdAt,
                )
            }
    }

    /** Joined at, or removed at: nothing writes to a removed row, so its last change is the removal. */
    private fun CommunityMember.since(): Instant? =
        if (status == MemberStatus.REMOVED) updatedAt else createdAt
}
