package org.unividuell.countdown.core.statistics.internal

import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.community.CommunityQuery
import org.unividuell.countdown.core.community.MembershipQuery
import org.unividuell.countdown.core.countdown.CountdownEngine
import org.unividuell.countdown.core.game.PlayedGamesQuery
import org.unividuell.countdown.core.game.PointsHistoryQuery
import org.unividuell.countdown.core.game.RecordsQuery
import java.time.Clock
import java.time.ZoneId
import java.util.UUID

@Service
@Transactional(readOnly = true)
class StatisticsService(
    private val communityQuery: CommunityQuery,
    private val membershipQuery: MembershipQuery,
    private val playedGamesQuery: PlayedGamesQuery,
    private val pointsHistoryQuery: PointsHistoryQuery,
    private val recordsQuery: RecordsQuery,
    private val engine: CountdownEngine,
    private val clock: Clock,
) {

    /** Games of [slug]'s running edition up to the running round, gated to active members (super-admin allowed). */
    fun gameShares(slug: String, userId: UUID, isSuperAdmin: Boolean): List<GameShareResponse> {
        // No active edition: nothing has been played, so the list is empty.
        val edition = editionOf(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin) ?: return emptyList()

        // The running round counts, the next one (materialised ahead of time) does not.
        return playedGamesQuery.playedGames(edition = edition, upToRound = runningRoundOf(edition))
            .map { it.toDto() }
    }

    /**
     * Rounds won per game and member, same gate as [gameShares]. Finished rounds only: the running
     * one would tell who already scored before the viewer has played it.
     */
    fun gameWins(slug: String, userId: UUID, isSuperAdmin: Boolean): List<GameWinsResponse> {
        val edition = editionOf(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin) ?: return emptyList()

        return playedGamesQuery.gameWins(edition = edition, upToRound = runningRoundOf(edition) - 1)
            .map { it.toDto() }
    }

    /** Points round by round, same gate as [gameShares], finished rounds only as in [gameWins]. */
    fun pointsHistory(slug: String, userId: UUID, isSuperAdmin: Boolean): PointsHistoryResponse {
        val edition = editionOf(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin)
            ?: return PointsHistoryResponse(rounds = emptyList(), points = emptyMap())

        return pointsHistoryQuery.pointsHistory(edition = edition, upToRound = runningRoundOf(edition) - 1)
            .toDto()
    }

    /** Personal bests per game, same gate as [gameShares], finished rounds only as in [gameWins]. */
    fun records(slug: String, userId: UUID, isSuperAdmin: Boolean): List<GameRecordsResponse> {
        val edition = editionOf(slug = slug, userId = userId, isSuperAdmin = isSuperAdmin) ?: return emptyList()

        return recordsQuery.records(edition = edition, upToRound = runningRoundOf(edition) - 1).map { it.toDto() }
    }

    /** The running edition, `null` without one. Unknown community and missing membership look alike. */
    private fun editionOf(slug: String, userId: UUID, isSuperAdmin: Boolean): CommunityEdition? {
        val c = communityQuery.findBySlug(slug) ?: throw StatisticsAccessDeniedException()
        val communityId = requireNotNull(c.id)
        if (!isSuperAdmin && !membershipQuery.isActiveMember(communityId = communityId, userId = userId)) {
            throw StatisticsAccessDeniedException()
        }
        return communityQuery.activeEditionOf(communityId)
    }

    private fun runningRoundOf(edition: CommunityEdition): Int = engine.roundAt(
        now = clock.instant(),
        targetAt = edition.targetAt,
        zone = ZoneId.of(edition.targetTimezone),
    ).number
}
