package org.unividuell.countdown.core.statistics.internal

import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.community.CommunityQuery
import org.unividuell.countdown.core.community.MembershipQuery
import org.unividuell.countdown.core.countdown.CountdownEngine
import org.unividuell.countdown.core.game.PlayedGamesQuery
import java.time.Clock
import java.time.ZoneId
import java.util.UUID

@Service
@Transactional(readOnly = true)
class StatisticsService(
    private val communityQuery: CommunityQuery,
    private val membershipQuery: MembershipQuery,
    private val playedGamesQuery: PlayedGamesQuery,
    private val engine: CountdownEngine,
    private val clock: Clock,
) {

    /** Games of [slug]'s running edition up to the running round, gated to active members (super-admin allowed). */
    fun gameShares(slug: String, userId: UUID, isSuperAdmin: Boolean): List<GameShareResponse> {
        val c = communityQuery.findBySlug(slug) ?: throw StatisticsAccessDeniedException()
        val communityId = requireNotNull(c.id)
        if (!isSuperAdmin && !membershipQuery.isActiveMember(communityId = communityId, userId = userId)) {
            throw StatisticsAccessDeniedException()
        }

        // No active edition: nothing has been played, so the list is empty.
        val edition = communityQuery.activeEditionOf(communityId) ?: return emptyList()

        // The running round counts, the next one (materialised ahead of time) does not.
        val running = engine.roundAt(
            now = clock.instant(),
            targetAt = edition.targetAt,
            zone = ZoneId.of(edition.targetTimezone),
        )
        return playedGamesQuery.playedGames(edition = edition, upToRound = running.number).map { it.toDto() }
    }
}
