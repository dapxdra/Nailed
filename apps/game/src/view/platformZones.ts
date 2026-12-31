import { perfectHalfWidth, type Balance, type Platform } from '@nailed/core';

/** Zones of a platform with its left end at 0 and its top at 0, exactly as the rules see them. */
export interface PlatformZones {
  readonly width: number;
  readonly perfectLeft: number;
  readonly perfectRight: number;
  /** The wall can be nailed from the top to here. Below it is too hard. */
  readonly nailableBottom: number;
}

export function platformZones(platform: Platform, balance: Balance): PlatformZones {
  const width = platform.right - platform.left;
  const half = perfectHalfWidth(platform, balance);
  return {
    width,
    perfectLeft: width / 2 - half,
    perfectRight: width / 2 + half,
    nailableBottom: balance.nailDepth,
  };
}
