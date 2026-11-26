export abstract class MemberProfileFetcher {
  abstract fetchDisplayName(groupId: string, userId: string): Promise<string>;
}
