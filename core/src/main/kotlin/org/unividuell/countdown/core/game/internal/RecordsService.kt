package org.unividuell.countdown.core.game.internal

import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.game.GameCatalog
import org.unividuell.countdown.core.game.GameRecords
import org.unividuell.countdown.core.game.RecordsQuery

@Service
@Transactional(readOnly = true)
class RecordsService(
    private val rounds: RoundGameRepository,
    private val judgedPlays: JudgedPlays,
    private val catalog: GameCatalog,
) : RecordsQuery {

    override fun records(edition: CommunityEdition, upToRound: Int): List<GameRecords> {
        val playsByRound = judgedPlays.of(edition = edition, upToRound = upToRound).groupBy { it.roundGameId }

        return roundsOf(edition).groupBy { it.gameType }.mapNotNull { (gameType, rounds) ->
            val handle = catalog.handle(gameType) ?: return@mapNotNull null

            val bests = rounds.flatMap { round ->
                val timed = handle.scoresOnDuration(round.params)

                playsByRound[round.id].orEmpty().mapNotNull { play ->
                    personalBestOf(gameType = gameType, play = play, timed = timed)?.let { play.userId to it }
                }
            }
            // One direction per game, so any of its bests tells it.
            val higherIsBetter = bests.firstOrNull()?.second?.higherIsBetter ?: return@mapNotNull null

            GameRecords(
                id = gameType,
                displayName = handle.displayName,
                higherIsBetter = higherIsBetter,
                records = bests.groupBy(keySelector = { it.first }, valueTransform = { it.second.value })
                    .mapValues { (_, own) -> if (higherIsBetter) own.max() else own.min() },
            )
        }
    }

    /** Every round of the edition; which of them count is decided by [JudgedPlays]' window. */
    private fun roundsOf(edition: CommunityEdition) = rounds.findByEditionId(requireNotNull(edition.id))
}
