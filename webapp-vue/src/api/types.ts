import type { AssetKey } from '@/api/assets'

/** How this user is drawn — resolved by the server, identical to what the roster shows. */
export interface AvatarView {
  shortName: string
  bgColorHex: string
}

export interface MeResponse {
  id: string
  username: string
  githubLogin: string
  githubName: string | null
  email: string | null
  /** The colour the user picked; null means they picked none. Not what to paint with. */
  bgColorHex: string | null
  /** The raw chosen name; null means none was chosen. `username` is what to show. */
  displayName: string | null
  avatar: AvatarView
  isSuperAdmin: boolean
  /** Effective permission: the stored clearance, or super-admin. */
  mayCreateCommunities: boolean
  createdAt: string | null
}

export interface UpdateProfileRequest {
  displayName: string | null
  bgColorHex: string | null
}

/** A person and how they are drawn — the server's answer, never recomputed here. */
export interface IdentityView {
  username: string
  avatar: AvatarView
}

export interface MemberProfileResponse {
  /** The raw override; null on either field means the global profile applies to it. */
  displayName: string | null
  bgColorHex: string | null
  identity: IdentityView
}

export interface EditionResponse {
  /** Stable across edits — the seed for presentational picks such as the closing poster. */
  id: string
  label: string | null
  targetAt: string
  targetTimezone: string
  /** Admins only, so phase two is no spoiler. null = no phase two, or the viewer is no admin. */
  phaseTwoStartRound: number | null
  gamesFromRound: number
  gamesUntilRound: number
  frozen: boolean
}
export interface EditionRequest {
  label: string | null
  targetAt: string
  targetTimezone: string
  phaseTwoStartRound: number | null
  gamesFromRound: number
}
export interface CommunityResponse {
  id: string
  name: string
  slug: string
  /** The running edition; null while the community has no date yet. */
  edition: EditionResponse | null
  viewerIsAdmin: boolean
  /** How the viewer appears here; null when they have no membership row in this community. */
  viewerIdentity: IdentityView | null
  /** This community owns the engraved trophy. */
  hasTrophy: boolean
}
/** A member's tag for the trophy; units and limits: `trophy/field.ts`, `trophy/strokes.ts`. */
export interface TagDrawing {
  version: 1
  /** Centre lines as `x, y, x, y, …`. */
  strokes: number[][]
  /** Bridges in the stencil as `x1, y1, x2, y2`. */
  webs: number[][]
}
export interface CommunitySummary {
  id: string
  name: string
  slug: string
}
export interface MemberResponse {
  userId: string
  /** As they appear in this community, like the roster. */
  identity: IdentityView
  githubLogin: string
  githubName: string | null
  /** `github`, or `test` for a test account, which has no profile page to link to. */
  provider: string
  status: 'ACTIVE' | 'REMOVED'
  isAdmin: boolean
  joinedAt: string | null
}

/**
 * The running round's points. `provisional` is the server's answer to „can this still change“ — it
 * follows from the round's frozen award rule, so the client neither derives nor second-guesses it.
 */
export interface LivePoints {
  /** `0` means „played the round and came away empty“, which is a result and gets shown. */
  points: number
  provisional: boolean
}
export interface RosterPoints {
  stable: number
  /** Absent when the viewer may not see live points, or when the member has not played the round. */
  live?: LivePoints
}
export interface RosterMemberResponse {
  userId: string
  shortName: string
  fullName: string
  bgColorHex: string
  points: RosterPoints
  /** Consecutive played rounds; the badge shows from 3. */
  streak: number
}
export interface InviteResponse {
  url: string
  expiresAt: string
}
export interface AcceptResponse {
  name: string
  slug: string
}
export interface InvitePeekResponse {
  name: string
}

/**
 * Shared by `CountdownResponse` and `RoundResponse`, whose server-side DTOs
 * (`countdown.internal.RoundDto` and `game.internal.RoundDto`) are deliberately two separate
 * Kotlin types — each module's wire format may drift from the other's without a shared type
 * forcing them together. The client has one consumer, and the shapes are identical today; if
 * that ever stops being true, TypeScript will say so at the call site that first disagrees.
 */
export interface Round {
  /** Rises with time; `0` is the last day before the start. */
  number: number
  start: string
  end: string
}
export interface CountdownResponse {
  serverNow: string
  targetAt: string | null
  targetTimezone: string
  round: Round | null
  nextRound: Round | null
}

export interface SuperAdminMember {
  userId: string
  username: string
  githubLogin: string
  status: 'ACTIVE' | 'REMOVED'
  isAdmin: boolean
  joinedAt: string | null
}
export interface SuperAdminCommunity {
  id: string
  name: string
  slug: string
  targetAt: string | null
  targetTimezone: string
  createdAt: string | null
  members: SuperAdminMember[]
}
/**
 * `flagged` is the is_super_admin column, `allowlisted` is membership in
 * SUPER_ADMINS. They drift because the flag is re-derived on every login.
 */
export interface SuperAdminUser {
  githubLogin: string
  username: string | null
  userId: string | null
  flagged: boolean
  allowlisted: boolean
  createdAt: string | null
}

/**
 * `communityCreationAllowed` is the raw column, not the effective permission — a super-admin may
 * create communities regardless, which `isSuperAdmin` reports separately.
 */
export interface SuperAdminUserListEntry {
  userId: string
  username: string
  githubLogin: string
  isSuperAdmin: boolean
  communityCreationAllowed: boolean
  createdAt: string | null
}
export interface SuperAdminUserDetail {
  userId: string
  username: string
  githubLogin: string
  githubName: string | null
  displayName: string | null
  email: string | null
  bgColorHex: string | null
  isSuperAdmin: boolean
  communityCreationAllowed: boolean
  createdAt: string | null
  updatedAt: string | null
}

export type NoGameReason = 'NOT_SCHEDULED' | 'BEFORE_WINDOW' | 'AFTER_WINDOW' | 'NO_GAME_TYPE'
export type AwardRule = 'ALL_QUALIFYING' | 'CLOSEST_ONLY'

/** One ballot with two sides — mirrors the server's `Vote`. */
export type Vote = 'CONFIRM' | 'FLAG'

/**
 * One cast ballot, with the name attached. Nothing about the review is secret, counts or casters:
 * anonymity is what makes voting careless, and being asked why you flagged somebody is the point.
 */
export interface VoteView {
  userId: string
  username: string
  value: Vote
}

export interface GameDto {
  id: string
  displayName: string
  /** True when this round wants a deliberate reveal — then it may be revealed exactly once. */
  requiresReveal: boolean
  /** Whether reveal-to-guess is the score — what starts the band's stopwatch. */
  scoresOnDuration: boolean
}

/**
 * One step of a staged play, as the viewer sees it: what they sent, and what the game answered.
 * Both `unknown` — the shapes belong to the game. `input` is `null` for a step without one.
 */
export interface StepView {
  input: unknown
  answer: unknown
}

/**
 * Another player's row. No timestamps on purpose: when somebody else revealed and when they guessed
 * is theirs, and the server does not send it — see `OtherPlayDto` on the Kotlin side. The duration
 * does travel, for a timed game: see `durationMs` below.
 */
export interface OtherPlayDto {
  userId: string
  username: string
  avatar: AvatarView
  /** Final stage of a finished play — an "other" row is only ever listed once its player is done. */
  stage: number
  guess: unknown
  /** The game's own shape. `null` for a game that judges without saying anything. */
  outcome: unknown
  /** `null` until the round is scored; `0` means „played and came away empty“. */
  points: number | null
  /**
   * How long this player took, reveal to guess. `null` unless the round's game asks for a
   * deliberate reveal — see `OtherPlayDto` on the Kotlin side for why the duration travels while
   * the timestamps do not.
   */
  durationMs: number | null
  /** Every vote cast on this tip, by name. Empty for a game without peer review. */
  votes: VoteView[]
  /**
   * The server's answer to „does this tip currently score nothing“, override included. Never
   * re-derived here: the rule lives on the server, and a second copy is a copy that can drift.
   */
  struck: boolean
  /** The game master's verdict, shown openly — it would otherwise be the one hidden move. */
  adminOverride: boolean | null
  /** The inputs of this player's steps, one per stage. Their answers stay with their player. */
  steps: unknown[]
}

/**
 * The viewer's own row: the same, plus the two stamps that are theirs to know — and their steps
 * with the answers, not just the inputs.
 */
export interface MyPlayDto extends Omit<OtherPlayDto, 'steps'> {
  revealedAt: string
  guessedAt: string | null
  steps: StepView[]
}

export interface RoundResponse {
  /** `null` when there is no grid at all — no run, or no target date. */
  round: Round | null
  game: GameDto | null
  noGameReason: NoGameReason | null
  /**
   * The next older announced round of this run, or `null` for „ganz am Anfang“. On every round
   * answer, the action responses included — the client replaces its whole round object with each of
   * them.
   */
  previousRoundNumber: number | null
  /**
   * What may be with the client before the reveal: the scene the game is set up on under the
   * cover. On every answer to an announced round, before the reveal and after it. `null` for a
   * game whose scene is its code alone. The shape belongs to the game.
   */
  scene: unknown
  /** Only once the viewer has revealed. The shape belongs to the game. */
  payload: unknown
  /** Only once the viewer has guessed. */
  solution: unknown
  me: MyPlayDto | null
  /** Empty until the viewer has guessed — withheld by the server, not filtered here. */
  others: OtherPlayDto[]
  /** `null` exactly when there is no game. Under `CLOSEST_ONLY` a score is provisional. */
  awardRule: AwardRule | null
  awardPoints: number | null
  /** Whether *this viewer* may set an override. Viewer-scoped, like `me` — never a round property. */
  canOverride: boolean
  /** Names the round's assets in their URL, so a new run never meets an old cache entry. `null` without a game row. */
  roundGameId: string | null
  /** The assets this viewer may open right now, by name. A missing name is one that stays closed. */
  assetKeys: Record<string, AssetKey>
}

/** How often a community wants a game. A game without a stored weight is `NORMAL`. */
export type GameWeight = 'OFF' | 'RARE' | 'NORMAL' | 'OFTEN'

/** One game as the community settings list it. */
export interface GameEntry {
  id: string
  displayName: string
  weight: GameWeight
}

/** How many rounds of the running edition used a game. */
export interface GameShare {
  id: string
  displayName: string
  rounds: number
}

/**
 * Finished rounds, oldest first, and each member's points at the same index (`userId` → points).
 * `game` is the display name.
 */
export interface PointsHistory {
  rounds: { number: number; awardRule: AwardRule; game: string }[]
  /** Whoever never scored is absent. */
  points: Record<string, number[]>
}

/** One game and each member's personal best in the game's own unit (`userId` → value). */
export interface GameRecords {
  id: string
  displayName: string
  higherIsBetter: boolean
  /** Whoever has none is absent. */
  records: Record<string, number>
}
