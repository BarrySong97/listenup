import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Card, CardBody, Button, Progress, Chip } from "@heroui/react";
import { Icon } from "@iconify/react";
import { type SubtitleItem } from "../youtube-utils";
import type { APITypes } from "plyr-react";

interface VoiceRecorderProps {
  className?: string;
  subtitles?: SubtitleItem[];
  currentTime?: number;
  playerRef?: React.RefObject<APITypes>;
  onSubtitleNavigate?: (startTime: number) => void;
}

export function VoiceRecorder({ 
  className = "", 
  subtitles = [], 
  currentTime = 0, 
  playerRef, 
  onSubtitleNavigate 
}: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioURL, setAudioURL] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [isRepeating, setIsRepeating] = useState(false);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const repeatIntervalRef = useRef<number | null>(null);
  
  // Track navigation to prevent flicker during transitions
  const [isNavigating, setIsNavigating] = useState(false);

  // Get current subtitle with stable calculation during navigation
  const { currentSubtitle, currentSubtitleIndex } = useMemo(() => {
    if (subtitles.length === 0) {
      return { currentSubtitle: null, currentSubtitleIndex: -1 };
    }
    
    const tolerance = isNavigating ? 0.2 : 0.05; // Larger tolerance during navigation
    
    // Find the closest subtitle by comparing distances
    let bestMatch = -1;
    let bestDistance = Infinity;
    
    for (let i = 0; i < subtitles.length; i++) {
      const subtitle = subtitles[i];
      const nextSubtitle = subtitles[i + 1];
      const endTime = nextSubtitle ? nextSubtitle.start : subtitle.start + subtitle.duration;
      
      // Check if current time is within this subtitle's range
      if (currentTime >= subtitle.start - tolerance && currentTime < endTime + tolerance) {
        const distance = Math.abs(currentTime - subtitle.start);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestMatch = i;
        }
      }
    }
    
    if (bestMatch >= 0) {
      return { 
        currentSubtitle: subtitles[bestMatch], 
        currentSubtitleIndex: bestMatch 
      };
    }
    
    return { currentSubtitle: null, currentSubtitleIndex: -1 };
  }, [currentTime, subtitles, isNavigating]);

  // Format time in MM:SS
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

  // Navigation functions
  const goToPreviousSubtitle = useCallback(() => {
    if (currentSubtitleIndex > 0 && subtitles.length > 0) {
      const previousSubtitle = subtitles[currentSubtitleIndex - 1];
      
      // Set navigation flag to prevent UI flicker
      setIsNavigating(true);
      
      // Stop repeat mode when navigating
      if (isRepeating) {
        if (repeatIntervalRef.current) {
          clearInterval(repeatIntervalRef.current);
          repeatIntervalRef.current = null;
        }
        setIsRepeating(false);
      }
      
      onSubtitleNavigate?.(previousSubtitle.start);
      
      // Clear navigation flag after a short delay
      setTimeout(() => setIsNavigating(false), 150);
    }
  }, [currentSubtitleIndex, subtitles, isRepeating, onSubtitleNavigate]);

  const goToNextSubtitle = useCallback(() => {
    if (currentSubtitleIndex < subtitles.length - 1 && subtitles.length > 0) {
      const nextSubtitle = subtitles[currentSubtitleIndex + 1];
      
      // Set navigation flag to prevent UI flicker
      setIsNavigating(true);
      
      // Stop repeat mode when navigating
      if (isRepeating) {
        if (repeatIntervalRef.current) {
          clearInterval(repeatIntervalRef.current);
          repeatIntervalRef.current = null;
        }
        setIsRepeating(false);
      }
      
      onSubtitleNavigate?.(nextSubtitle.start);
      
      // Clear navigation flag after a short delay
      setTimeout(() => setIsNavigating(false), 150);
    }
  }, [currentSubtitleIndex, subtitles, isRepeating, onSubtitleNavigate]);

  const togglePlayPause = () => {
    const player = playerRef?.current?.plyr;
    if (player) {
      try {
        if (isVideoPaused) {
          if (typeof player.play === 'function') {
            player.play();
          }
        } else {
          if (typeof player.pause === 'function') {
            player.pause();
          }
        }
        setIsVideoPaused(!isVideoPaused);
      } catch (error) {
        console.warn('Failed to toggle play/pause:', error);
      }
    }
  };

  const toggleRepeat = () => {
    if (!currentSubtitle || !playerRef?.current?.plyr) return;

    if (isRepeating) {
      // Stop repeating
      if (repeatIntervalRef.current) {
        clearInterval(repeatIntervalRef.current);
        repeatIntervalRef.current = null;
      }
      setIsRepeating(false);
    } else {
      // Start repeating
      setIsRepeating(true);
      
      // Function to play current subtitle segment
      const playCurrentSubtitle = () => {
        const player = playerRef?.current?.plyr;
        if (player && currentSubtitle) {
          try {
            if (typeof player.currentTime !== 'undefined') {
              player.currentTime = currentSubtitle.start;
            }
            if (typeof player.play === 'function') {
              player.play();
            }
          } catch (error) {
            console.warn('Failed to play current subtitle:', error);
          }
        }
      };

      // Play immediately
      playCurrentSubtitle();

      // Set up repeat interval
      const subtitleDuration = currentSubtitle.duration * 1000; // Convert to milliseconds
      repeatIntervalRef.current = window.setInterval(() => {
        playCurrentSubtitle();
      }, subtitleDuration + 100); // Add small buffer to avoid overlap
    }
  };

  // Listen to video play/pause events
  useEffect(() => {
    const player = playerRef?.current?.plyr;
    if (player && typeof player.on === 'function') {
      const handlePlay = () => setIsVideoPaused(false);
      const handlePause = () => {
        setIsVideoPaused(true);
        // Stop repeating when video is paused
        if (isRepeating) {
          if (repeatIntervalRef.current) {
            clearInterval(repeatIntervalRef.current);
            repeatIntervalRef.current = null;
          }
          setIsRepeating(false);
        }
      };
      
      try {
        player.on('play', handlePlay);
        player.on('pause', handlePause);
        
        // Set initial state
        if (typeof player.paused !== 'undefined') {
          setIsVideoPaused(player.paused);
        }
        
        return () => {
          if (typeof player.off === 'function') {
            player.off('play', handlePlay);
            player.off('pause', handlePause);
          }
        };
      } catch (error) {
        console.warn('Failed to set up player event listeners:', error);
      }
    }
  }, [playerRef, isRepeating]);

  // Stop repeat when current subtitle changes (but don't flicker the UI)
  useEffect(() => {
    if (isRepeating && repeatIntervalRef.current) {
      // Clear the interval but keep the visual state briefly to prevent flicker
      clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
      
      // Delay the visual state change slightly to prevent flicker during navigation
      const timeoutId = setTimeout(() => {
        setIsRepeating(false);
      }, 100);
      
      return () => clearTimeout(timeoutId);
    }
  }, [currentSubtitleIndex, isRepeating]);

  // Cleanup function
  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (repeatIntervalRef.current) {
      clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const startRecording = async () => {
    try {
      // Request microphone permission
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Create MediaRecorder instance
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });
      
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      // Handle data available event
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      // Handle stop event
      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioURL(url);
        
        // Clean up stream
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }
      };

      // Start recording
      mediaRecorder.start();
      setIsRecording(true);
      setIsPaused(false);
      setRecordingTime(0);

      // Start timer
      timerRef.current = window.setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (error) {
      console.error('Error accessing microphone:', error);
      alert('Could not access microphone. Please ensure microphone permissions are granted.');
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
      timerRef.current = window.setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const playRecording = () => {
    if (audioURL) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      
      const audio = new Audio(audioURL);
      audioRef.current = audio;
      
      audio.ontimeupdate = () => {
        if (audio.duration) {
          setPlaybackProgress((audio.currentTime / audio.duration) * 100);
        }
      };
      
      audio.onended = () => {
        setIsPlaying(false);
        setPlaybackProgress(0);
      };
      
      audio.play();
      setIsPlaying(true);
    }
  };

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      setPlaybackProgress(0);
    }
  };

  const deleteRecording = () => {
    if (audioURL) {
      URL.revokeObjectURL(audioURL);
      setAudioURL(null);
    }
    setRecordingTime(0);
    setPlaybackProgress(0);
    audioChunksRef.current = [];
  };

  return (
    <Card className={className}>
      <CardBody className="space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-semibold">Voice Recorder</h3>
          {recordingTime > 0 && (
            <Chip color={isRecording ? "danger" : "default"} variant="flat">
              {formatTime(recordingTime)}
            </Chip>
          )}
        </div>

        {/* Current Subtitle Display */}
        <div className="bg-gray-50 rounded-lg p-4 min-h-[60px] flex items-center justify-center">
          {currentSubtitle ? (
            <div className="text-center">
              <p className="text-sm text-gray-600 mb-1">
                {formatTime(currentSubtitle.start)}
              </p>
              <p className="text-base font-medium text-gray-900">
                {currentSubtitle.text}
              </p>
            </div>
          ) : (
            <p className="text-gray-400 text-sm">
              {subtitles.length > 0 ? "No current subtitle" : "Load subtitles to see text here"}
            </p>
          )}
        </div>

        {/* Navigation Controls */}
        <div className="flex gap-3 justify-center items-center">
          <Button
            size="sm"
            variant="flat"
            color="primary"
            isDisabled={subtitles.length === 0 || (currentSubtitleIndex <= 0 && currentSubtitleIndex !== -1)}
            onPress={goToPreviousSubtitle}
            isIconOnly
          >
            <Icon icon="mdi:skip-previous" width="20" height="20" />
          </Button>

          <Button
            size="sm"
            variant="flat"
            color="primary"
            isDisabled={!playerRef?.current}
            onPress={togglePlayPause}
            isIconOnly
          >
            <Icon 
              icon={isVideoPaused ? "mdi:play" : "mdi:pause"} 
              width="20" 
              height="20" 
            />
          </Button>

          <Button
            size="sm"
            variant="flat"
            color={isRepeating ? "success" : "primary"}
            isDisabled={subtitles.length === 0 || !playerRef?.current}
            onPress={toggleRepeat}
            isIconOnly
          >
            <Icon icon="mdi:repeat" width="20" height="20" />
          </Button>

          <Button
            size="sm"
            variant="flat"
            color="primary"
            isDisabled={subtitles.length === 0 || (currentSubtitleIndex >= subtitles.length - 1 && currentSubtitleIndex !== -1)}
            onPress={goToNextSubtitle}
            isIconOnly
          >
            <Icon icon="mdi:skip-next" width="20" height="20" />
          </Button>
        </div>

        {/* Recording Controls - Moved to bottom */}
        <div className="flex gap-2 justify-center">
          {!isRecording && !audioURL && (
            <Button
              color="danger"
              variant="flat"
              onPress={startRecording}
              startContent={<Icon icon="mdi:microphone" width="20" height="20" />}
            >
              Start Recording
            </Button>
          )}

          {isRecording && !isPaused && (
            <>
              <Button
                color="warning"
                variant="flat"
                onPress={pauseRecording}
                startContent={<Icon icon="mdi:pause" width="20" height="20" />}
              >
                Pause
              </Button>
              <Button
                color="danger"
                variant="flat"
                onPress={stopRecording}
                startContent={<Icon icon="mdi:stop" width="20" height="20" />}
              >
                Stop
              </Button>
            </>
          )}

          {isRecording && isPaused && (
            <>
              <Button
                color="success"
                variant="flat"
                onPress={resumeRecording}
                startContent={<Icon icon="mdi:play" width="20" height="20" />}
              >
                Resume
              </Button>
              <Button
                color="danger"
                variant="flat"
                onPress={stopRecording}
                startContent={<Icon icon="mdi:stop" width="20" height="20" />}
              >
                Stop
              </Button>
            </>
          )}
        </div>

        {/* Playback Controls */}
        {audioURL && !isRecording && (
          <>
            <div className="space-y-2">
              {isPlaying && (
                <Progress
                  value={playbackProgress}
                  className="w-full"
                  color="primary"
                  size="sm"
                />
              )}
              
              <div className="flex gap-2 justify-center">
                {!isPlaying ? (
                  <Button
                    color="primary"
                    variant="flat"
                    onPress={playRecording}
                    startContent={<Icon icon="mdi:play" width="20" height="20" />}
                  >
                    Play Recording
                  </Button>
                ) : (
                  <Button
                    color="primary"
                    variant="flat"
                    onPress={stopPlayback}
                    startContent={<Icon icon="mdi:stop" width="20" height="20" />}
                  >
                    Stop Playback
                  </Button>
                )}
                
                <Button
                  color="danger"
                  variant="flat"
                  onPress={deleteRecording}
                  startContent={<Icon icon="mdi:delete" width="20" height="20" />}
                >
                  Delete
                </Button>
                
                <Button
                  color="success"
                  variant="flat"
                  onPress={startRecording}
                  startContent={<Icon icon="mdi:microphone" width="20" height="20" />}
                >
                  New Recording
                </Button>
              </div>
            </div>
          </>
        )}

        {/* Visual Feedback */}
        {isRecording && (
          <div className="flex justify-center items-center space-x-1">
            <div className="w-1 h-4 bg-red-500 animate-pulse rounded-full" />
            <div className="w-1 h-6 bg-red-500 animate-pulse rounded-full animation-delay-200" />
            <div className="w-1 h-4 bg-red-500 animate-pulse rounded-full animation-delay-400" />
            <div className="w-1 h-8 bg-red-500 animate-pulse rounded-full animation-delay-600" />
            <div className="w-1 h-4 bg-red-500 animate-pulse rounded-full animation-delay-800" />
          </div>
        )}
      </CardBody>
    </Card>
  );
}