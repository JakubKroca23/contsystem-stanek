"use client";

import { useLiveRoom, type UseLiveRoomOptions } from "@/hooks/useLiveRoom";

export function useLiveScene(options: UseLiveRoomOptions) {
  const room = useLiveRoom(options);
  return { ...room, schedulePush: room.scheduleCommit };
}
