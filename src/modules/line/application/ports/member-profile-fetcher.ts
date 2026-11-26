interface MemberProfile {
  userId: string;
  lineId: string;
  displayName: string;
}

export interface MemberProfileFetcher {
  fetch(userId: string): Promise<MemberProfile>;
}
