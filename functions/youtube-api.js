export async function getYouTubeLikedVideosForDay(accessToken, localDate, timezoneOffset) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  const response = await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=LL&maxResults=50', {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    console.error(`Failed to fetch YouTube liked videos: ${text}`);
    return [];
  }

  const data = await response.json();
  const items = data.items || [];

  // Filter for the target day
  const filtered = items.filter(item => {
    const likedAt = item.snippet?.publishedAt;
    if (!likedAt) return false;
    const likedTimeMs = new Date(likedAt).getTime();
    const localTimeMs = likedTimeMs - (timezoneOffset * 60 * 1000);
    const effectiveLocalTimeMs = localTimeMs - (3 * 60 * 60 * 1000);
    const localISO = new Date(effectiveLocalTimeMs).toISOString();
    const likedLocalDate = localISO.split('T')[0];
    return likedLocalDate === localDate;
  });

  // Sort chronologically (ascending by liked/added time)
  filtered.sort((a, b) => new Date(a.snippet.publishedAt) - new Date(b.snippet.publishedAt));

  return filtered;
}
