import { CORNER_X, DOOR_X } from "@/lib/layout";

/** Zadní stěna (vstup HALA 7). Levý okraj = roh budovy — dál doleva nic. */
export const WALL_Z = -3.4;
export const WALL_LEFT = CORNER_X;
/** Pravý okraj výřezu za dveřmi. */
export const WALL_RIGHT = 22;
export const WALL_W = WALL_RIGHT - WALL_LEFT;
export const WALL_CENTER = (WALL_LEFT + WALL_RIGHT) / 2;
/** Výška ocelové konstrukce / panely — 9,2 m. */
export const HALL_H = 9.2;
/** Sloupy jen na stěně se dveřmi (od rohu doprava). */
export const BACK_COLUMNS = [CORNER_X, 6.2, DOOR_X + 3.6, 18.5] as const;
/** Hloubka rohové stěny od zadní stěny (+Z) — výřez o kousek delší. */
export const SIDE_WALL_LEN = 17.5;
/** Střed stěny: začátek u WALL_Z, konec dál do haly. */
export const SIDE_WALL_Z = WALL_Z + SIDE_WALL_LEN / 2;
