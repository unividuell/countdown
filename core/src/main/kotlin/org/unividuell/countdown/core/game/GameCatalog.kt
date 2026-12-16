package org.unividuell.countdown.core.game

import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import tools.jackson.databind.node.NullNode

/**
 * One game, with its generic parameter captured, so the rest of the module can hold
 * `GameTypeHandle<*>` and still call through without a cast.
 *
 * This is the only place the `P` of a [GameType] and the `String` in the `params` column meet. It is
 * a class rather than a few helper functions precisely so that meeting has exactly one location — no
 * `UNCHECKED_CAST` anywhere else, because there is no cast at all: `P` is bound at construction.
 */
class GameTypeHandle<P : Any>(
    private val type: GameType<P>,
    private val mapper: ObjectMapper,
) {
    val id: String get() = type.id
    val displayName: String get() = type.displayName

    /** Whether this game can draw for the round described by [context]. */
    fun isAvailable(context: RoundContext): Boolean = type.isAvailable(context)

    /** Draw a round and turn it into the tree the `params` column stores. */
    fun draw(random: GameRandom, context: RoundContext): JsonNode =
        mapper.valueToTree(type.draw(random = random, context = context))

    /** What the player sees, from a stored `params` blob. */
    fun present(params: JsonNode): GamePayload = type.present(paramsOf(params))

    /** What may be shown before the reveal, from a stored `params` blob. */
    fun scene(params: JsonNode): GameScene? = type.scene(paramsOf(params))

    /** The game's verdict on a guess. Throws on an invalid guess; nothing is written before this. */
    fun judge(params: JsonNode, guess: JsonNode, context: GuessContext): Judgement =
        type.judge(params = paramsOf(params), guess = guess, context = context)

    /** What may be shown after the viewer's own guess, or `null` for a game that reveals nothing. */
    fun solution(params: JsonNode): GameSolution? = type.solution(paramsOf(params))

    /** Whether this round needs a deliberate reveal, from a stored `params` blob. */
    fun requiresReveal(params: JsonNode): Boolean = type.requiresReveal(paramsOf(params))

    /** Whether reveal-to-guess is this round's score, from a stored `params` blob. */
    fun scoresOnDuration(params: JsonNode): Boolean = type.scoresOnDuration(paramsOf(params))

    /** Whether this round's tips are open to peer review, from a stored `params` blob. */
    fun allowsPeerReview(params: JsonNode): Boolean = type.allowsPeerReview(paramsOf(params))

    /** How many stages a round of this game has, from a stored `params` blob. */
    fun stages(params: JsonNode): Int = type.stages(paramsOf(params))

    /** Whether the reached stage is this round's score, from a stored `params` blob. */
    fun stagesScore(params: JsonNode): Boolean = type.stagesScore(paramsOf(params))

    /**
     * The game's answer to one step. JSON `null` is no input: `"input": null` arrives as a
     * `NullNode`, and so does a stored step without one.
     */
    fun step(params: JsonNode, stage: Int, input: JsonNode?, earlier: List<JsonNode>): GameStepAnswer? =
        type.step(
            params = paramsOf(params), stage = stage, input = input?.takeUnless { it.isNull },
            context = StepContext(earlier = earlier.map { it.takeUnless(JsonNode::isNull) }),
        )

    /**
     * What a step stores, from a stored `params` blob. `NullNode` is no input going in, and no stored
     * input coming out — like [step].
     */
    fun storedStep(
        params: JsonNode, stage: Int, input: JsonNode?, earlier: List<JsonNode>, random: StepRandom,
    ): JsonNode =
        type.storedStep(
            params = paramsOf(params), stage = stage, input = input?.takeUnless { it.isNull },
            context = StepContext(earlier = earlier.map { it.takeUnless(JsonNode::isNull) }),
            random = random,
        ) ?: NullNode.instance

    /** Compute (expensively) the round's assets, from a stored `params` blob. Names are unique per round. */
    fun produceAssets(params: JsonNode): List<RoundAsset> =
        type.produceAssets(paramsOf(params)).also { assets ->
            require(assets.map { it.name }.toSet().size == assets.size) {
                "'${type.id}' produced duplicate asset names: ${assets.map { it.name }}"
            }
        }

    /** What a stored play is worth as a personal best, or `null`. */
    fun recordOf(params: JsonNode, play: FinishedPlay): Double? = type.recordOf(params = paramsOf(params), play = play)

    val higherRecordIsBetter: Boolean get() = type.higherRecordIsBetter

    /** The one place the `params` column and this game's `P` meet. */
    private fun paramsOf(params: JsonNode): P = mapper.treeToValue(params, type.paramsType)
}

/**
 * Every game the framework can announce. Bean presence *is* the release: `guesshue` fails the boot
 * under `production`/`staging` when its dataset is missing anyway (see game-content.md), so a game
 * that cannot run does not reach this list.
 */
@Component
class GameCatalog(games: List<GameType<*>>, mapper: ObjectMapper) {

    private val handles: Map<String, GameTypeHandle<*>> =
        games.associate { it.id to handleFor(type = it, mapper = mapper) }

    init {
        require(handles.size == games.size) {
            "duplicate game type id among ${games.map { it.id }}"
        }
    }

    /**
     * Sorted, and that is load-bearing rather than tidiness: the selection draws from this list, so
     * bean order — which Spring does not promise — must not decide which game a round gets.
     */
    fun ids(): List<String> = handles.keys.sorted()

    /** [ids] without the games that cannot draw for this round — still sorted, for the same reason. */
    fun availableIds(context: RoundContext): List<String> =
        ids().filter { id -> handles.getValue(id).isAvailable(context) }

    fun handle(id: String): GameTypeHandle<*>? = handles[id]

    /** A game dropped from the catalogue keeps its rounds; its id is the only name left. */
    fun displayNameOf(id: String): String = handles[id]?.displayName ?: id

    private companion object {
        /** Captures `P` at construction; without this indirection the map would need a cast. */
        private fun <P : Any> handleFor(type: GameType<P>, mapper: ObjectMapper) =
            GameTypeHandle(type = type, mapper = mapper)
    }
}
