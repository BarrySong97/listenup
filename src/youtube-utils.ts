export interface SubtitleItem {
  start: number;
  duration: number;
  text: string;
}

export function extractVideoIdFromUrl(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /^([a-zA-Z0-9_-]{11})$/ // Direct video ID
  ];
  
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return match[1];
    }
  }
  
  return null;
}

export async function getYouTubeSubtitles(
  videoId: string
): Promise<SubtitleItem[]> {
  try {
    // Try multiple CORS proxy services
    const corsProxies = [
      'https://api.allorigins.win/get?url=',
      'https://cors-anywhere.herokuapp.com/',
      'https://api.codetabs.com/v1/proxy?quest='
    ];
    
    const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;
    let html = '';
    
    for (const corsProxy of corsProxies) {
      try {
        const proxyUrl = corsProxy.includes('quest=') || corsProxy.includes('herokuapp') 
          ? `${corsProxy}${youtubeUrl}`
          : `${corsProxy}${encodeURIComponent(youtubeUrl)}`;
        
        console.log('Trying CORS proxy:', proxyUrl);
        const response = await fetch(proxyUrl);
        console.log('Response status:', response.status);
        
        if (corsProxy.includes('allorigins')) {
          const data = await response.json();
          console.log('AllOrigins response:', data);
          html = data.contents;
        } else {
          html = await response.text();
        }
        
        if (html && html.length > 0) {
          console.log('Successfully got HTML, length:', html.length);
          break;
        }
      } catch (error) {
        console.error(`Failed with ${corsProxy}:`, error);
        continue;
      }
    }
    
    if (!html) {
      throw new Error('All CORS proxies failed');
    }

    // Extract captions data from the page
    const captionsRegex = /"captions":({.*?"captions".*?})/;
    const match = html.match(captionsRegex);

    if (!match) {
      throw new Error("No captions found");
    }

    const captionsData = JSON.parse(match[1]);
    const captionTracks =
      captionsData.playerCaptionsTracklistRenderer?.captionTracks;

    if (!captionTracks || captionTracks.length === 0) {
      throw new Error("No caption tracks available");
    }

    // Get the first available caption track (usually auto-generated)
    const captionTrack = captionTracks[0];
    const captionUrl = captionTrack.baseUrl;

    // Fetch the caption XML via CORS proxy
    let captionXml = '';
    
    for (const corsProxy of corsProxies) {
      try {
        const captionProxyUrl = corsProxy.includes('quest=') || corsProxy.includes('herokuapp')
          ? `${corsProxy}${captionUrl}`
          : `${corsProxy}${encodeURIComponent(captionUrl)}`;
        
        console.log('Fetching captions via:', captionProxyUrl);
        const captionResponse = await fetch(captionProxyUrl);
        
        if (corsProxy.includes('allorigins')) {
          const captionData = await captionResponse.json();
          captionXml = captionData.contents;
        } else {
          captionXml = await captionResponse.text();
        }
        
        if (captionXml && captionXml.length > 0) {
          console.log('Successfully got captions XML, length:', captionXml.length);
          break;
        }
      } catch (error) {
        console.error(`Failed to fetch captions with ${corsProxy}:`, error);
        continue;
      }
    }
    
    if (!captionXml) {
      throw new Error('Failed to fetch captions from all proxies');
    }

    // Parse XML to extract subtitle items
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(captionXml, "text/xml");
    const textElements = xmlDoc.querySelectorAll("text");

    const subtitles: SubtitleItem[] = [];
    textElements.forEach((element) => {
      const start = parseFloat(element.getAttribute("start") || "0");
      const duration = parseFloat(element.getAttribute("dur") || "0");
      const text = element.textContent || "";

      subtitles.push({
        start,
        duration,
        text: text
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"'),
      });
    });

    return subtitles;
  } catch (error) {
    console.error("Error fetching YouTube subtitles:", error);
    return [];
  }
}

export function formatSubtitlesForPlyr(subtitles: SubtitleItem[]): string {
  let vttContent = "WEBVTT\n\n";

  subtitles.forEach((subtitle, index) => {
    const startTime = formatTime(subtitle.start);
    const endTime = formatTime(subtitle.start + subtitle.duration);

    vttContent += `${index + 1}\n`;
    vttContent += `${startTime} --> ${endTime}\n`;
    vttContent += `${subtitle.text}\n\n`;
  });

  return vttContent;
}

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);

  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${milliseconds
    .toString()
    .padStart(3, "0")}`;
}
