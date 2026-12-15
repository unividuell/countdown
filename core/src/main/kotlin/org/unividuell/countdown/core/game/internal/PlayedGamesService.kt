package org.unividuell.countdown.core.game.internal

import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.game.GameCatalog
import org.unividuell.countdown.core.game.PlayedGame
import org.unividuell.countdown.core.game.PlayedGamesQuery

@Service
@Transactional(readOnly = true)
class PlayedGamesService(
    private val rounds: RoundGameRepository,
    private val catalog: GameCatalog,
) : PlayedGamesQuery {

    override fun playedGames(edition: CommunityEdition, upToRound: Int): List<PlayedGame> =
        rounds.countByGameType(
            editionId = requireNotNull(edition.id),
            notOlderThan = edition.gamesFromRound,
            // Never past the window's upper edge, even if the caller's round lies beyond it.
            notNewerThan = minOf(upToRound, edition.gamesUntilRound),
        ).map {
            // A game dropped from the catalogue keeps its rows; its id is the only name left.
            PlayedGame(
                id = it.gameType,
                displayName = catalog.handle(it.gameType)?.displayName ?: it.gameType,
                rounds = it.rounds,
            )
        }
}
