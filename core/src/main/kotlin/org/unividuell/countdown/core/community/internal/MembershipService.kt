package org.unividuell.countdown.core.community.internal

import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.community.Community
import org.unividuell.countdown.core.community.CommunityMember
import org.unividuell.countdown.core.community.InviteQuery
import org.unividuell.countdown.core.community.MemberStatus
import java.security.SecureRandom
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

data class InviteInfo(val token: String, val expiresAt: Instant)

@Service
open class MembershipService(
    private val communities: CommunityRepository,
    private val members: CommunityMemberRepository,
) : InviteQuery {
    private val random = SecureRandom()
    private val inviteTtl = java.time.Duration.ofDays(7)

    @Transactional
    open fun generateInvite(communityId: UUID): InviteInfo {
        val community = communities.findById(communityId).orElseThrow()
        val token = freshCode()
        val expiresAt = Instant.now().plus(inviteTtl)
        communities.save(community.copy(inviteToken = token, inviteTokenExpiresAt = expiresAt, updatedAt = Instant.now()))
        return InviteInfo(token = token, expiresAt = expiresAt)
    }

    @Transactional
    open fun revokeInvite(communityId: UUID) {
        val community = communities.findById(communityId).orElseThrow()
        communities.save(community.copy(inviteToken = null, inviteTokenExpiresAt = null, updatedAt = Instant.now()))
    }

    /** Joins at once; joining twice is fine. Only an admin can undo a removal, no link does. */
    @Transactional
    open fun accept(token: String, userId: UUID): Community {
        val community = peek(token)
        val communityId = requireNotNull(community.id)

        val existing = members.findByCommunityIdAndUserId(communityId = communityId, userId = userId)
        when (existing?.status) {
            MemberStatus.ACTIVE -> Unit
            MemberStatus.REMOVED -> throw RemovedFromCommunityException(community.name)
            null -> members.save(
                CommunityMember(communityId = communityId, userId = userId, status = MemberStatus.ACTIVE),
            )
        }
        return community
    }

    /** The lookup that says *why* it failed — the join page shows 404 and 410 differently. */
    @Transactional(readOnly = true)
    open fun peek(code: String): Community {
        val community = findByCode(code) ?: throw InviteNotFoundException()
        if (!isLive(community.inviteTokenExpiresAt)) throw InviteExpiredException()
        return community
    }

    @Transactional(readOnly = true)
    override fun communityOfValidInvite(code: String): Community? {
        val community = findByCode(code) ?: return null
        return community.takeIf { isLive(it.inviteTokenExpiresAt) }
    }

    /**
     * Only codes of the current length get the reading repair; tokens handed out before this
     * change are 43 Base64 characters and must keep matching exactly as they were stored.
     */
    private fun findByCode(code: String): Community? =
        if (code.length == InviteCodes.LENGTH) communities.findByInviteToken(InviteCodes.normalize(code))
        else communities.findByInviteToken(code)

    /** Null, or in the past, is dead; exactly `now` is still live — inherited from the original check. */
    private fun isLive(expiresAt: Instant?): Boolean = expiresAt != null && !expiresAt.isBefore(Instant.now())

    /**
     * The column is UNIQUE. The pre-check rules out the case that actually happens — the drawn
     * code is already someone's invite — by finding a candidate nobody holds before saving it.
     *
     * It does not rule out a genuine race between two concurrent [generateInvite] calls that draw
     * the same free candidate at the same instant: the loser's `save` still hits the UNIQUE
     * constraint, and that still reaches the caller as a raw exception. Postgres allows no
     * same-transaction retry after a constraint violation — see the KDoc on
     * [org.unividuell.countdown.core.game.internal.RoundGameRepository.insertIfAbsent] for why.
     */
    private fun freshCode(): String {
        repeat(CODE_ATTEMPTS) {
            val candidate = InviteCodes.generate(random)
            if (communities.findByInviteToken(candidate) == null) return candidate
        }
        throw IllegalStateException("no free invite code after $CODE_ATTEMPTS attempts")
    }

    /** Lifts the block. Comes back as a plain member: [remove] took the admin flag. */
    @Transactional
    open fun readmit(communityId: UUID, userId: UUID) {
        val m = require(communityId = communityId, userId = userId)
        members.save(m.copy(status = MemberStatus.ACTIVE, updatedAt = Instant.now()))
    }

    @Transactional
    open fun promote(communityId: UUID, userId: UUID) {
        val m = requireActive(communityId = communityId, userId = userId)
        members.save(m.copy(isAdmin = true, updatedAt = Instant.now()))
    }

    @Transactional
    open fun demote(communityId: UUID, userId: UUID) {
        val m = requireActive(communityId = communityId, userId = userId)
        guardLastAdmin(communityId, m)
        members.save(m.copy(isAdmin = false, updatedAt = Instant.now()))
    }

    /** Blocks rather than deletes, or the same link would let them straight back in. */
    @Transactional
    open fun remove(communityId: UUID, userId: UUID) {
        val m = require(communityId = communityId, userId = userId)
        guardLastAdmin(communityId = communityId, target = m)
        members.save(m.copy(status = MemberStatus.REMOVED, isAdmin = false, updatedAt = Instant.now()))
    }

    /** Self-leave: deletes the row, so the link works again. Active only, or it would lift a block. */
    @Transactional
    open fun leave(communityId: UUID, userId: UUID) {
        val m = requireActive(communityId = communityId, userId = userId)
        guardLastAdmin(communityId = communityId, target = m)
        members.delete(m)
    }

    private fun requireActive(communityId: UUID, userId: UUID): CommunityMember =
        require(communityId = communityId, userId = userId).also {
            require(it.status == MemberStatus.ACTIVE) { "not an active member" }
        }

    private fun require(communityId: UUID, userId: UUID): CommunityMember =
        members.findByCommunityIdAndUserId(communityId, userId)
            ?: throw IllegalArgumentException("membership not found")

    private fun guardLastAdmin(communityId: UUID, target: CommunityMember) {
        if (target.status == MemberStatus.ACTIVE && target.isAdmin && members.countActiveAdmins(communityId) <= 1) {
            throw LastAdminException()
        }
    }

    companion object {
        private const val CODE_ATTEMPTS = 10
    }
}
