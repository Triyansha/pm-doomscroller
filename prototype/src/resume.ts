// Cross-device resume. On open the feed resumes at once from this device's cached position (the UI
// never waits on the network). When the first server state arrives, it may carry a newer position
// from another device: jump there, but only if the reader has not started moving yet.

export type Pos = { story: string; slide: number };

export function shouldApplyRemotePosition({ userMoved, resumed, remote }: { userMoved: boolean; resumed: Pos | null; remote: Pos | null }): boolean {
  if (userMoved || !remote) return false;
  return resumed?.story !== remote.story || resumed.slide !== remote.slide;
}
