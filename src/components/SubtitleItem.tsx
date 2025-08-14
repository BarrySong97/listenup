import { memo } from "react";
import { type SubtitleItem as SubtitleItemType } from "../youtube-utils";

interface SubtitleItemProps {
  subtitle: SubtitleItemType;
  isActive: boolean;
  onSubtitleClick?: (startTime: number) => void;
}

export const SubtitleItem = memo(function SubtitleItem({
  subtitle,
  isActive,
  onSubtitleClick,
}: SubtitleItemProps) {
  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

  return (
    <div
      className={`p-3 rounded-lg cursor-pointer transition-all duration-200 hover:bg-gray-100 ${
        isActive ? "bg-primary-50  shadow-sm" : "hover:shadow-sm"
      }`}
      onClick={() => onSubtitleClick?.(subtitle.start)}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`text-sm font-mono ${
            isActive ? "text-primary-600" : "text-gray-500"
          }`}
        >
          {formatTime(subtitle.start)}
        </span>
        <div className="flex-1 min-w-0">
          <p
            className={`text-sm leading-relaxed ${
              isActive ? "text-primary-900 font-medium" : "text-gray-700"
            }`}
          >
            {subtitle.text}
          </p>
        </div>
      </div>
    </div>
  );
});