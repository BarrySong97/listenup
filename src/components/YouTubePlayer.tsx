import { forwardRef } from "react";
import Plyr, { type PlyrProps, type APITypes } from "plyr-react";
import "plyr-react/plyr.css";
import { extractVideoIdFromUrl } from "../youtube-utils";
import React from "react";

interface YouTubePlayerProps {
  url: string;
  className?: string;
}
const YouTubePlayer = forwardRef<APITypes, YouTubePlayerProps>(
  function YouTubePlayer(props, ref) {
    const { url, className } = props;
    const id = extractVideoIdFromUrl(url);

    if (!id) {
      return (
        <div
          className={`flex items-center justify-center bg-gray-100 rounded-lg ${className}`}
        >
          <p className="text-gray-500">Invalid YouTube URL</p>
        </div>
      );
    }

    const plyrProps: PlyrProps = {
      source: {
        type: "video",
        sources: [
          {
            src: id,
            provider: "youtube",
          },
        ],
      },
      options: {
        controls: [
          "play",
          "progress",
          "current-time",
          "mute",
          "volume",
          "settings",
          "fullscreen",
        ],
      },
    };

    return (
      <div className={className}>
        <Plyr {...plyrProps} ref={ref} />
      </div>
    );
  }
);

export default React.memo(YouTubePlayer);
