/**
 * Shared contract for the soccer player pools. The two era datasets (`current.ts`
 * exporting CURRENT_PLAYERS and `legends.ts` exporting LEGEND_PLAYERS) are typed
 * against these shapes; the pool builder turns them into ordinary playable packs.
 */
export type SoccerPoolId =
  | "clasico"
  | "manchester"
  | "milan"
  | "premier-league"
  | "la-liga"
  | "serie-a"
  | "bundesliga"
  | "ligue-1"
  | "germany";

export type SoccerPosition = "gk" | "cb" | "fb" | "mid" | "w" | "st";

export interface SoccerPlayer {
  name: string;
  club: string;
  position: SoccerPosition;
  rating: number;
  pools: readonly SoccerPoolId[];
  note?: string;
  imageKey?: string;
}
