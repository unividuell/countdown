package org.unividuell.countdown.core.game.internal

import org.springframework.stereotype.Component
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.game.FinishedPlay
import org.unividuell.countdown.core.game.VoteTally
import org.unividuell.countdown.core.game.effectiveQualifies
import java.util.UUID

/** One guess of the window with the verdict that holds today. */
data class JudgedPlay(val roundGameId: UUID, val userId: UUID, val play: FinishedPlay)

/**
 * The guesses of an edition's window as peer review and the game master left them. Read and judged
 * here once: points cannot stand in for it, a hit that came second has none either.
 */
@Component
class JudgedPlays(private val plays: RoundPlayRepository, private val votes: RoundPlayVoteRepository) {

    fun of(edition: CommunityEdition, upToRound: Int): List<JudgedPlay> {
        val editionId = requireNotNull(edition.id)
        val notNewerThan = minOf(upToRound, edition.gamesUntilRound)

        val tallies = votes.votesOfRounds(
            editionId = editionId, notOlderThan = edition.gamesFromRound, notNewerThan = notNewerThan,
        ).groupBy { it.roundPlayId }.mapValues { (_, cast) -> VoteTally.of(cast.map { it.value }) }

        return plays.guessedPlays(
            editionId = editionId, notOlderThan = edition.gamesFromRound, notNewerThan = notNewerThan,
        ).map {
            JudgedPlay(
                roundGameId = it.roundGameId,
                userId = it.userId,
                play = FinishedPlay(
                    qualifies = effectiveQualifies(
                        adminOverride = it.adminOverride,
                        qualifies = it.qualifies,
                        tally = tallies[it.id] ?: VoteTally.NONE,
                    ),
                    deviation = it.deviation,
                    stage = it.stage,
                    outcome = it.outcome,
                ),
            )
        }
    }
}
