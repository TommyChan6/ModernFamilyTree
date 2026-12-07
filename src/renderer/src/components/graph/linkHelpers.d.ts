// Types for linkHelpers.js — link curves and per-link styling helpers.
/* eslint-disable @typescript-eslint/no-explicit-any */
export function nodeColor(gender: string | null | undefined, gs: any, t?: number | null): string
export function linkPath(d: any, lineCurvature: number): string
export function linkCurvePoints(
  d: any,
  lineCurvature: number,
  segments?: number,
  out?: number[] | null
): number[]
export function isPaternal(d: any, persons: any): boolean
export function isMaternal(d: any, persons: any): boolean
export const ENDED_STATUSES: Set<string>
export function getLinkStroke(d: any, emph: any, gs: any, persons: any, def?: any): string
export function getLinkWidth(d: any, emph: any, gs: any, persons: any): number
export function getLinkEmphOpacity(d: any, emph: any, gs: any, persons: any): number
export function getLinkMarker(d: any, emph: any, persons: any, def?: any): string | null
export function getDashArray(d: any, def?: any): string | null
