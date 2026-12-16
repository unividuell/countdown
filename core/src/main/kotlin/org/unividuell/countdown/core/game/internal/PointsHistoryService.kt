package org.unividuell.countdown.core.game.internal

import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.game.PointsHistory
import org.unividuell.countdown.core.game.PointsHistoryQuery

@Service
@Transactional(readOnly = true)
class PointsHistoryService(
    private val rounds: RoundGameRepository,
    private val plays: RoundPlayRepository,
) : PointsHistoryQuery {

    override fun pointsHistory(edition: CommunityEdition, upToRound: Int): PointsHistory {
        val editionId = requireNotNull(edition.id)
        // Never past the window's upper edge, even if the caller's round lies beyond it.
        val notNewerThan = minOf(upToRound, edition.gamesUntilRound)

        // A smaller round number is earlier in time.
        val scored = rounds.scoredRounds(
            editionId = editionId,
            notOlderThan = edition.gamesFromRound,
            notNewerThan = notNewerThan,
        ).sortedBy { it.number }

        val points = plays.scoredPlays(
            editionId = editionId,
            notOlderThan = edition.gamesFromRound,
            notNewerThan = notNewerThan,
        ).groupBy { it.userId }.mapValues { (_, plays) ->
            val byRound = plays.associate { it.roundNumber to it.points }
            scored.map { byRound[it.number] ?: 0 }
        }

        return PointsHistory(rounds = scored, points = points)
    }
}
