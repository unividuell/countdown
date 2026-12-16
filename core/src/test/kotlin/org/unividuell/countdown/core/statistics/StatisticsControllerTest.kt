package org.unividuell.countdown.core.statistics

import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.unividuell.countdown.core.TEST_USER_ID
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.game.AwardRule
import org.unividuell.countdown.core.principalFor
import org.unividuell.countdown.core.statistics.internal.GameRecordsResponse
import org.unividuell.countdown.core.statistics.internal.GameShareResponse
import org.unividuell.countdown.core.statistics.internal.GameWinsResponse
import org.unividuell.countdown.core.statistics.internal.PointsHistoryResponse
import org.unividuell.countdown.core.statistics.internal.ScoredRoundResponse
import org.unividuell.countdown.core.statistics.internal.StatisticsAccessDeniedException
import org.unividuell.countdown.core.statistics.internal.StatisticsService

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@AutoConfigureMockMvc
class StatisticsControllerTest(@Autowired val mockMvc: MockMvc) {
    @MockkBean lateinit var service: StatisticsService

    private val uid = TEST_USER_ID

    @Test
    fun `GET statistics games returns the shares`() {
        every { service.gameShares("team", uid, false) } returns
            listOf(GameShareResponse(id = "guess-hue", displayName = "Farbgespür", rounds = 3))

        mockMvc.get("/api/communities/team/statistics/games") { with(principalFor()) }.andExpect {
            status { isOk() }
            jsonPath("$[0].id") { value("guess-hue") }
            jsonPath("$[0].displayName") { value("Farbgespür") }
            jsonPath("$[0].rounds") { value(3) }
        }
    }

    @Test
    fun `GET statistics games 404s a non-member`() {
        every { service.gameShares("secret", uid, false) } throws StatisticsAccessDeniedException()

        mockMvc.get("/api/communities/secret/statistics/games") { with(principalFor()) }
            .andExpect { status { isNotFound() } }
    }

    @Test
    fun `GET statistics wins returns the wins per member`() {
        every { service.gameWins("team", uid, false) } returns listOf(
            GameWinsResponse(id = "guess-hue", displayName = "Farbgespür", rounds = 3, wins = mapOf(uid to 2)),
        )

        mockMvc.get("/api/communities/team/statistics/wins") { with(principalFor()) }.andExpect {
            status { isOk() }
            jsonPath("$[0].id") { value("guess-hue") }
            jsonPath("$[0].rounds") { value(3) }
            jsonPath("$[0].wins['$uid']") { value(2) }
        }
    }

    @Test
    fun `GET statistics points returns the rounds and a list per member`() {
        every { service.pointsHistory("team", uid, false) } returns PointsHistoryResponse(
            rounds = listOf(ScoredRoundResponse(number = -3, awardRule = AwardRule.CLOSEST_ONLY, game = "Farbgespür")),
            points = mapOf(uid to listOf(5)),
        )

        mockMvc.get("/api/communities/team/statistics/points") { with(principalFor()) }.andExpect {
            status { isOk() }
            jsonPath("$.rounds[0].number") { value(-3) }
            jsonPath("$.rounds[0].awardRule") { value("CLOSEST_ONLY") }
            jsonPath("$.rounds[0].game") { value("Farbgespür") }
            jsonPath("$.points['$uid'][0]") { value(5) }
        }
    }

    @Test
    fun `GET statistics records returns the personal bests`() {
        every { service.records("team", uid, false) } returns listOf(
            GameRecordsResponse(
                id = "stack-floor", displayName = "Hochstapler", higherIsBetter = true, records = mapOf(uid to 49.0),
            ),
        )

        mockMvc.get("/api/communities/team/statistics/records") { with(principalFor()) }.andExpect {
            status { isOk() }
            jsonPath("$[0].id") { value("stack-floor") }
            jsonPath("$[0].displayName") { value("Hochstapler") }
            jsonPath("$[0].higherIsBetter") { value(true) }
            jsonPath("$[0].records['$uid']") { value(49.0) }
        }
    }
}
