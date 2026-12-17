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

            val values = rounds.flatMap { round ->
                playsByRound[round.id].orEmpty().mapNotNull { judged ->
                    handle.recordOf(params = round.params, play = judged.play)?.let { judged.userId to it }
                }
            }
            if (values.isEmpty()) return@mapNotNull null

            GameRecords(
                id = gameType,
                displayName = handle.displayName,
                higherIsBetter = handle.higherRecordIsBetter,
                records = values.groupBy(keySelector = { it.first }, valueTransform = { it.second })
                    .mapValues { (_, own) -> if (handle.higherRecordIsBetter) own.max() else own.min() },
            )
        }
    }

    /** Every round of the edition; which of them count is decided by [JudgedPlays]' window. */
    private fun roundsOf(edition: CommunityEdition) = rounds.findByEditionId(requireNotNull(edition.id))
}
