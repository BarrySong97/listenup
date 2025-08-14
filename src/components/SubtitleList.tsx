import {
  Card,
  CardBody,
  CardHeader,
  Chip,
  Divider,
  Button,
} from "@heroui/react";
import { type SubtitleItem } from "../youtube-utils";
import { memo, useMemo, useCallback, useRef, useEffect } from "react";
import { SubtitleItem as SubtitleItemComponent } from "./SubtitleItem";
import { VList, VListHandle } from "virtua";
import * as XLSX from "xlsx";

interface SubtitleListProps {
  subtitles: SubtitleItem[];
  currentTime?: number;
  onSubtitleClick?: (startTime: number) => void;
  onSubtitlesLoad?: (subtitles: SubtitleItem[]) => void;
}

export const SubtitleList = memo(function SubtitleList({
  subtitles,
  currentTime = 0,
  onSubtitleClick,
  onSubtitlesLoad,
}: SubtitleListProps) {
  const vListRef = useRef<VListHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Memoize the click handler to avoid recreating on every render
  const handleSubtitleClick = useCallback(
    (startTime: number) => {
      onSubtitleClick?.(startTime);
    },
    [onSubtitleClick]
  );

  const parseExcel = (file: File): Promise<SubtitleItem[]> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (e) => {
        try {
          const data = e.target?.result;
          const workbook = XLSX.read(data, { type: "binary" });
          
          // Get the first worksheet
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];

          // Convert to JSON array
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          
          // Skip header row if present
          const startIndex =
            Array.isArray(jsonData[0]) &&
            jsonData[0].some(
              (cell: any) =>
                typeof cell === "string" &&
                (cell.toLowerCase().includes("start") ||
                  cell.toLowerCase().includes("time") ||
                  cell.toLowerCase().includes("text"))
            )
              ? 1
              : 0;

          const parsedSubtitles: SubtitleItem[] = [];

          for (let i = startIndex; i < jsonData.length; i++) {
            const row = jsonData[i] as any[];
            if (!row || row.length < 2) continue;

            const rawTime = row[0];
            let start = 0;
            
            if (typeof rawTime === 'string') {
              const timeStr = rawTime.trim();
              
              if (timeStr.endsWith('s')) {
                start = parseFloat(timeStr.replace('s', '')) || 0;
              } else if (timeStr.includes(':')) {
                const timeParts = timeStr.split(':');
                const validParts = timeParts
                  .filter(part => part.trim() !== '' && !isNaN(parseFloat(part.trim())))
                  .map(part => parseFloat(part.trim()));
                
                if (validParts.length === 3) {
                  start = validParts[0] * 3600 + validParts[1] * 60 + validParts[2];
                } else if (validParts.length === 2) {
                  start = validParts[0] * 60 + validParts[1];
                } else if (validParts.length === 1) {
                  start = validParts[0];
                }
              } else {
                start = parseFloat(timeStr) || 0;
              }
            } else if (typeof rawTime === 'number') {
              start = rawTime;
            }
            
            const text = String(row[1] || "");

            // Calculate duration from time difference to next subtitle
            let duration = 3;
            if (i + 1 < jsonData.length) {
              const nextRow = jsonData[i + 1] as any[];
              if (nextRow && nextRow.length > 0) {
                const nextStart = parseFloat(nextRow[0]) || 0;
                duration = Math.max(0.5, nextStart - start);
              }
            }

            if (text.trim()) {
              parsedSubtitles.push({
                start,
                duration,
                text: text.trim(),
              });
            }
          }

          resolve(parsedSubtitles);
        } catch (error) {
          console.error("Excel parsing error:", error);
          reject(error);
        }
      };

      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsBinaryString(file);
    });
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const subtitles = await parseExcel(file);

      if (subtitles.length > 0) {
        onSubtitlesLoad?.(subtitles);
      } else {
        alert("No valid subtitle data found in the Excel file.");
      }
    } catch (error) {
      console.error("Error reading Excel file:", error);
      alert("Error reading Excel file. Please make sure it is a valid Excel file.");
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  // Memoize the current subtitle index to avoid recalculating on every render
  const currentSubtitleIndex = useMemo(() => {
    const tolerance = 0.1;
    for (let i = 0; i < subtitles.length; i++) {
      const subtitle = subtitles[i];
      const nextSubtitle = subtitles[i + 1];
      const endTime = nextSubtitle
        ? nextSubtitle.start
        : subtitle.start + subtitle.duration;
      
      if (currentTime >= subtitle.start - tolerance && currentTime < endTime) {
        return i;
      }
    }
    return -1;
  }, [currentTime, subtitles]);

  // Auto-scroll to current subtitle when it changes
  useEffect(() => {
    if (currentSubtitleIndex >= 0 && vListRef.current) {
      // Scroll to the current subtitle with smooth animation
      vListRef.current.scrollToIndex(currentSubtitleIndex, {
        align: "center",
        smooth: true,
      });
    }
  }, [currentSubtitleIndex]);

  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <div className="flex justify-between items-center w-full">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold">Subtitles</h3>
            <Button
              size="sm"
              variant="flat"
              color="primary"
              onPress={handleUploadClick}
              startContent={
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
              }
            >
              Upload
            </Button>
          </div>
          <Chip size="sm" variant="flat" color="primary">
            {subtitles.length} items
          </Chip>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleFileUpload}
          className="hidden"
        />
      </CardHeader>
      <Divider />
      <CardBody className="p-0">
        {subtitles.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-gray-500">
            No subtitles available
          </div>
        ) : (
          <VList
            ref={vListRef}
            style={{ height: "600px" }}
            className="px-4"
          >
            {subtitles.map((subtitle, index) => (
              <div key={index} className="py-0.5">
                <SubtitleItemComponent
                  subtitle={subtitle}
                  isActive={index === currentSubtitleIndex}
                  onSubtitleClick={handleSubtitleClick}
                />
              </div>
            ))}
          </VList>
        )}
      </CardBody>
    </Card>
  );
});
