export interface RequestOrigin {
  fromId: string;
  senderId?: string;
}

export function describeSender(origin: RequestOrigin): { via?: string } {
  return origin.senderId === undefined || origin.senderId === origin.fromId ? {} : { via: origin.senderId };
}
