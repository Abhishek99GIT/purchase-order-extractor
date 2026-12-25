import type { PoFilters } from "./types";

/** Single source of query keys, so invalidation always hits the right cache entries. */
export const queryKeys = {
  pos: {
    all: ["pos"] as const,
    lists: () => [...queryKeys.pos.all, "list"] as const,
    list: (f: PoFilters & { page: number; pageSize: number }) => [...queryKeys.pos.lists(), f] as const,
    detail: (id: string) => [...queryKeys.pos.all, "detail", id] as const,
    years: () => [...queryKeys.pos.all, "years"] as const,
  },
  status: ["status"] as const,
  phoneLink: ["phone-link"] as const,
};
