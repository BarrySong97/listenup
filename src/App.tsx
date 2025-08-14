import "./App.css";
import { useEffect, useRef, useState } from "react";
import YouTubePlayer from "./components/YouTubePlayer";
import { SubtitleList } from "./components/SubtitleList";
import { VoiceRecorder } from "./components/VoiceRecorder";
import { type SubtitleItem } from "./youtube-utils";
import type { APITypes } from "plyr-react";

function App() {
  const [subtitles, setSubtitles] = useState<SubtitleItem[]>([]);
  const [currentTime, setCurrentTime] = useState(0);

  // Default YouTube URL - you can change this
  const youtubeUrl = "https://www.youtube.com/watch?v=y3yAVZk3tyA";
  const ref = useRef<APITypes | null>(null);
  
  useEffect(() => {
    // Use requestAnimationFrame for smoother updates
    let animationFrameId: number;
    let lastUpdateTime = 0;
    let isManuallyNavigating = false;
    
    const updateCurrentTime = () => {
      const now = Date.now();
      // Only update every 100ms (10 times per second) instead of 100 times per second
      if (now - lastUpdateTime >= 100) {
        const playerCurrentTime = ref.current?.plyr.currentTime;
        if (playerCurrentTime !== undefined) {
          // During manual navigation, don't override the state immediately
          if (!isManuallyNavigating) {
            // Only update if there's a significant difference to prevent micro-fluctuations
            if (Math.abs(playerCurrentTime - currentTime) > 0.1) {
              setCurrentTime(playerCurrentTime);
            }
          } else {
            // During navigation, wait for the player to stabilize
            if (Math.abs(playerCurrentTime - currentTime) < 0.1) {
              isManuallyNavigating = false;
            }
          }
        }
        lastUpdateTime = now;
      }
      animationFrameId = requestAnimationFrame(updateCurrentTime);
    };
    
    // Listen for seeking events to know when navigation is happening
    const player = ref.current?.plyr;
    if (player && typeof player.on === 'function') {
      const handleSeeking = () => {
        isManuallyNavigating = true;
      };
      
      const handleSeeked = () => {
        // Update to exact player time after seek completes
        const playerTime = player.currentTime;
        if (playerTime !== undefined) {
          setCurrentTime(playerTime);
        }
        
        // Keep navigation flag for a short time
        setTimeout(() => {
          isManuallyNavigating = false;
        }, 100);
      };
      
      try {
        player.on('seeking', handleSeeking);
        player.on('seeked', handleSeeked);
        
        animationFrameId = requestAnimationFrame(updateCurrentTime);
        
        return () => {
          cancelAnimationFrame(animationFrameId);
          if (typeof player.off === 'function') {
            player.off('seeking', handleSeeking);
            player.off('seeked', handleSeeked);
          }
        };
      } catch (error) {
        console.warn('Failed to set up player event listeners:', error);
        animationFrameId = requestAnimationFrame(updateCurrentTime);
        return () => {
          cancelAnimationFrame(animationFrameId);
        };
      }
    } else {
      animationFrameId = requestAnimationFrame(updateCurrentTime);
      return () => {
        cancelAnimationFrame(animationFrameId);
      };
    }
  }, [currentTime]);

  const handleSubtitlesLoad = (loadedSubtitles: SubtitleItem[]) => {
    setSubtitles(loadedSubtitles);
  };

  const handleSubtitleClick = (startTime: number) => {
    // Set the player's current time when subtitle is clicked
    const player = ref.current?.plyr;
    if (player) {
      try {
        if (typeof player.currentTime !== 'undefined') {
          player.currentTime = startTime;
        }
      } catch (error) {
        console.warn('Failed to set player time:', error);
      }
    }
    setCurrentTime(startTime);
  };

  const handleSubtitleNavigate = (startTime: number) => {
    // Navigate to specific subtitle time
    // Immediately update both state and player to stay in sync
    const player = ref.current?.plyr;
    if (player) {
      try {
        if (typeof player.currentTime !== 'undefined') {
          player.currentTime = startTime;
          // Force immediate state update to match player time
          setCurrentTime(startTime);
        }
      } catch (error) {
        console.warn('Failed to navigate to subtitle time:', error);
        // Still update state even if player fails
        setCurrentTime(startTime);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8 text-center">
          YouTube Player with Subtitles
        </h1>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* YouTube Player and Voice Recorder */}
          <div className="lg:col-span-2 space-y-4">
            <YouTubePlayer
              url={youtubeUrl}
              className="w-full aspect-video"
              ref={ref as React.Ref<APITypes>}
            />
            
            {/* Voice Recorder */}
            <VoiceRecorder 
              className="w-full"
              subtitles={subtitles}
              currentTime={currentTime}
              playerRef={ref}
              onSubtitleNavigate={handleSubtitleNavigate}
            />
          </div>

          {/* Subtitle List with Upload */}
          <div className="lg:col-span-1">
            <SubtitleList
              subtitles={subtitles}
              currentTime={currentTime}
              onSubtitleClick={handleSubtitleClick}
              onSubtitlesLoad={handleSubtitlesLoad}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
