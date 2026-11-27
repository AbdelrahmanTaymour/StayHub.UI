import type { QueryParameters } from "@/lib/api/type-utils"
import type { ReviewResponseStatusFilter } from "@/lib/api/types/reviews"

type Query = QueryParameters<
  "/api/v1/reviews/by-apartment/{apartmentId}",
  "get"
>

export type PublicReviewRatingFilter = NonNullable<Query["rating"]>
export type PublicReviewSortOrder = NonNullable<Query["sortOrder"]>

export const PUBLIC_REVIEW_RATING_FILTERS = [
  "All",
  "FiveStars",
  "FourStars",
  "ThreeStarsOrLess",
] as const satisfies readonly PublicReviewRatingFilter[]
export const DEFAULT_PUBLIC_REVIEW_RATING: PublicReviewRatingFilter = "All"

export const PUBLIC_REVIEW_SORT_ORDERS = [
  "Recent",
  "Oldest",
  "RatingDesc",
  "RatingAsc",
] as const satisfies readonly PublicReviewSortOrder[]
export const DEFAULT_PUBLIC_REVIEW_SORT: PublicReviewSortOrder = "Recent"

export function getPublicReviewRating(
  value: string | undefined
): PublicReviewRatingFilter {
  return (
    PUBLIC_REVIEW_RATING_FILTERS.find((v) => v === value) ??
    DEFAULT_PUBLIC_REVIEW_RATING
  )
}
export function getPublicReviewSort(
  value: string | undefined
): PublicReviewSortOrder {
  return (
    PUBLIC_REVIEW_SORT_ORDERS.find((v) => v === value) ??
    DEFAULT_PUBLIC_REVIEW_SORT
  )
}

export const REVIEW_RESPONSE_TABS = [
  "All",
  "NeedsResponse",
  "Responded",
] as const satisfies readonly ReviewResponseStatusFilter[]
export const DEFAULT_REVIEW_RESPONSE_TAB: ReviewResponseStatusFilter = "All"

export function getReviewResponseTab(
  value: string | undefined
): ReviewResponseStatusFilter {
  return (
    REVIEW_RESPONSE_TABS.find((v) => v === value) ?? DEFAULT_REVIEW_RESPONSE_TAB
  )
}
