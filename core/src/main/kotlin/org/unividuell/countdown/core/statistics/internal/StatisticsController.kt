package org.unividuell.countdown.core.statistics.internal

import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.unividuell.countdown.core.iam.AuthenticatedUser
import org.unividuell.countdown.core.iam.isSuperAdmin

@RestController
@RequestMapping("/api/communities")
class StatisticsController(private val service: StatisticsService) {
    @GetMapping("/{slug}/statistics/games")
    fun games(@AuthenticationPrincipal me: AuthenticatedUser, @PathVariable slug: String): List<GameShareResponse> =
        service.gameShares(slug, me.id, me.isSuperAdmin)

    @GetMapping("/{slug}/statistics/wins")
    fun wins(@AuthenticationPrincipal me: AuthenticatedUser, @PathVariable slug: String): List<GameWinsResponse> =
        service.gameWins(slug = slug, userId = me.id, isSuperAdmin = me.isSuperAdmin)

    @GetMapping("/{slug}/statistics/points")
    fun points(@AuthenticationPrincipal me: AuthenticatedUser, @PathVariable slug: String): PointsHistoryResponse =
        service.pointsHistory(slug = slug, userId = me.id, isSuperAdmin = me.isSuperAdmin)

    @GetMapping("/{slug}/statistics/records")
    fun records(@AuthenticationPrincipal me: AuthenticatedUser, @PathVariable slug: String): List<GameRecordsResponse> =
        service.records(slug = slug, userId = me.id, isSuperAdmin = me.isSuperAdmin)
}
